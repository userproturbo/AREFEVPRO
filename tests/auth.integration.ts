import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { AccountCreationError, createLocalAccount } from "../prisma/auth-users";
import { seedDemoData } from "../prisma/demo-data";
import { toArticleDocument } from "../src/content/article-document";
import { Prisma } from "../src/generated/prisma/client";
import { isLoopback } from "../src/server/auth/config";
import { createDatabase } from "../src/server/db";

if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL must point to a local test database.");
const url = new URL(process.env.TEST_DATABASE_URL);
if (!isLoopback(url.hostname)) throw new Error("Integration tests require a database on the local machine.");

const schema = `arefevpro_auth_${randomUUID().replaceAll("-", "")}`;
url.searchParams.set("schema", schema);
const database = createDatabase(url.toString());
const origin = "https://arefevpro.example.test";
const password = randomBytes(24).toString("hex");
const privateMarker = "fixture-owner-private-material";
const fixtures = {
  OWNER: { email: "owner-private@example.test", name: "Владелец проверки", path: "/admin", heading: "Панель управления" },
  EDITOR: { email: "editor@example.test", name: "Редактор проверки", path: "/editor", heading: "Кабинет редактора" },
  USER: { email: "reader@example.test", name: "Читатель проверки", path: "/account", heading: "Личный кабинет" },
} as const;
let app: ChildProcess | undefined;
let base: string;
let appOutput = "";

before(async () => {
  execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: "",
      AUTH_ORIGIN: "",
      AUTH_SECRET: "",
    },
    stdio: "inherit",
    timeout: 120_000,
  });
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "inherit",
  });
  await seedDemoData(database);

  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const address = reservation.address();
  assert.ok(address && typeof address !== "string");
  const released = once(reservation, "close");
  reservation.close();
  await released;
  base = `http://127.0.0.1:${address.port}`;
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(address.port)], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: url.toString(),
      AUTH_ORIGIN: origin,
      AUTH_SECRET: randomBytes(32).toString("hex"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [app.stdout, app.stderr]) {
    stream?.on("data", (chunk: Buffer) => { appOutput = (appOutput + chunk.toString()).slice(-4000); });
  }
  for (let attempt = 0; attempt < 120 && app.exitCode === null; attempt++) {
    try {
      const response = await fetch(`${base}/`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch { /* Wait for the HTTP listener and the first compilation. */ }
    await delay(250);
  }
  throw new Error(`Next.js did not start for the auth tests.\n${appOutput}`);
}, { timeout: 160_000 });

after(async () => {
  if (app && app.exitCode === null && app.signalCode === null) {
    const exited = once(app, "exit");
    app.kill();
    await exited;
  }
  try {
    await database.$executeRaw`DROP SCHEMA IF EXISTS ${Prisma.raw(`"${schema}"`)} CASCADE`;
  } finally {
    await database.$disconnect();
  }
});

function page(path: string, cookie = "", extraHeaders = {}) {
  return fetch(base + path, { headers: { cookie, ...extraHeaders }, redirect: "manual" });
}

function auth(action: string, options: { origin?: string; cookie?: string; body?: object } = {}) {
  const headers = new Headers();
  if (options.origin !== "") headers.set("origin", options.origin ?? origin);
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body) headers.set("content-type", "application/json");
  return fetch(`${base}/api/auth/${action}`, {
    method: "POST",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: "manual",
  });
}

function signIn(email: string, pass = password, extra: object = {}, cookie?: string) {
  return auth("sign-in", { body: { email, password: pass, ...extra }, cookie });
}

function sessionCookie(response: Response) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("__Secure-arefevpro.session_token="));
  assert.ok(cookie, "HTTPS must set the secure session cookie");
  assert.match(cookie, /; Secure(?:;|$)/i);
  assert.match(cookie, /; HttpOnly(?:;|$)/i);
  assert.match(cookie, /; SameSite=Lax(?:;|$)/i);
  assert.match(cookie, /; Max-Age=43200(?:;|$)/i);
  assert.doesNotMatch(cookie, /; Domain=/i);
  return cookie.split(";")[0];
}

test("local provisioning creates one OWNER under concurrency and preserves existing role and hash", async () => {
  const owner = { ...fixtures.OWNER, role: "OWNER", password } as const;
  const results = await Promise.allSettled([
    createLocalAccount(database, owner),
    createLocalAccount(database, { ...owner, email: "second-owner@example.test" }),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.ok(results.some((result) => result.status === "rejected" && result.reason instanceof AccountCreationError));
  let created = await database.user.findFirstOrThrow({ where: { role: "OWNER" }, include: { accounts: true } });
  assert.match(created.id, /^[\da-f-]{36}$/);
  assert.ok(created.accounts[0].password && created.accounts[0].password !== password);
  if (created.email !== owner.email) {
    await database.user.update({ where: { id: created.id }, data: { email: owner.email } });
    created = await database.user.findUniqueOrThrow({ where: { id: created.id }, include: { accounts: true } });
  }
  await assert.rejects(createLocalAccount(database, { ...owner, password: randomBytes(24).toString("hex") }), AccountCreationError);
  await assert.rejects(createLocalAccount(database, { ...owner, role: "USER" }), AccountCreationError);
  const unchanged = await database.user.findUniqueOrThrow({ where: { id: created.id }, include: { accounts: true } });
  assert.equal(unchanged.role, "OWNER");
  assert.equal(unchanged.accounts.length, 1);
  assert.ok(unchanged.accounts[0].password === created.accounts[0].password);

  for (const role of ["EDITOR", "USER"] as const) {
    await createLocalAccount(database, { ...fixtures[role], role, password });
  }
  const section = await database.section.findFirstOrThrow();
  await database.publication.create({
    data: {
      sectionId: section.id,
      slug: privateMarker,
      title: privateMarker,
      summary: privateMarker,
      content: toArticleDocument([{ title: privateMarker, blocks: [{ type: "paragraph", text: privateMarker }] }]),
      coverSrc: "/art/travel-cover.webp",
      coverAlt: "Тестовая обложка",
    },
  });
});

test("guests are redirected from all protected routes and cannot use private endpoints", async () => {
  for (const { path } of Object.values(fixtures)) {
    const response = await page(path);
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), "/");
    assert.doesNotMatch(await response.text(), new RegExp(fixtures.OWNER.email));
  }
  assert.equal((await page("/api/auth/get-session")).status, 405);
  assert.equal((await auth("sign-up", { body: { email: fixtures.USER.email, password } })).status, 404);
  assert.equal((await page(`/posts/${privateMarker}`)).status, 404);
});

test("wrong and unknown credentials have the same response, with no session", async () => {
  const bad = await signIn(fixtures.USER.email, "incorrect");
  const unknown = await signIn("absent@example.test", "incorrect");
  assert.equal(bad.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(bad.headers.get("set-cookie"), null);
  assert.deepEqual(await unknown.json(), await bad.json());
});

test("each role lands on its own page, and the admin data and sensitive fields stay private", async () => {
  for (const [role, fixture] of Object.entries(fixtures)) {
    const response = await signIn(fixture.email.toUpperCase(), password, {
      role: "OWNER",
      callbackURL: "https://outside.example.test/",
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await response.json(), { next: fixture.path });
    const cookie = sessionCookie(response);
    const ownPage = await page(fixture.path, cookie);
    assert.equal(ownPage.status, 200);
    assert.match(ownPage.headers.get("cache-control") ?? "", /no-store/);
    const html = await ownPage.text();
    assert.ok(html.includes(fixture.heading) && html.includes(fixture.email));
    const user = await database.user.findUniqueOrThrow({ where: { email: fixture.email }, include: { accounts: true, sessions: true } });
    for (const sensitive of [password, user.accounts[0].password!, ...user.sessions.map(({ token }) => token)]) {
      assert.ok(!html.includes(sensitive), "Personal page contains credentials or a session token");
    }

    const publicPage = await page("/", cookie);
    assert.match(publicPage.headers.get("cache-control") ?? "", /no-store/);
    assert.ok(!(await publicPage.text()).includes(fixture.email));
    if (role === "OWNER") {
      assert.match(html, /Разделы<\/dt><dd>4<\/dd>/);
      assert.match(html, /Публикации<\/dt><dd>4<\/dd>/);
      assert.match(html, /Черновики<\/dt><dd>1<\/dd>/);
    } else {
      const forged = await page("/admin?role=OWNER", `${cookie}; role=OWNER`, { "x-role": "OWNER" });
      assert.equal(forged.status, 307);
      assert.equal(forged.headers.get("location"), fixture.path);
      const denied = await forged.text();
      assert.ok(!denied.includes(fixtures.OWNER.email) && !denied.includes("Запланированные разделы"));
      assert.ok(!html.includes(privateMarker));
      assert.equal((await page(`/posts/${privateMarker}`, cookie)).status, 404);
    }
  }
});

test("sign-in rotates the session and both state-changing endpoints require the configured Origin", async () => {
  const crossSite = await auth("sign-in", {
    origin: "https://elsewhere.example.test",
    body: { email: fixtures.OWNER.email, password },
  });
  assert.equal(crossSite.status, 403);
  assert.equal(crossSite.headers.get("set-cookie"), null);
  const old = sessionCookie(await signIn(fixtures.OWNER.email));
  const fresh = sessionCookie(await signIn(fixtures.OWNER.email, password, {}, old));
  assert.ok(old !== fresh);
  assert.equal((await auth("sign-out", { cookie: fresh, origin: "" })).status, 403);
  assert.equal((await auth("sign-out", { cookie: fresh, origin: "https://elsewhere.example.test" })).status, 403);
  assert.equal((await page("/admin", fresh)).status, 200);
});

test("database expiry, revocation, role and account status apply on the next request", async () => {
  const user = await database.user.findUniqueOrThrow({ where: { email: fixtures.EDITOR.email } });
  const old = sessionCookie(await signIn(user.email));
  await database.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
  assert.equal((await page("/editor", old)).headers.get("location"), "/");
  const revoked = sessionCookie(await signIn(user.email));
  await database.session.deleteMany({ where: { userId: user.id } });
  assert.equal((await page("/editor", revoked)).headers.get("location"), "/");

  const active = sessionCookie(await signIn(user.email));
  await database.user.update({ where: { id: user.id }, data: { role: "USER" } });
  assert.equal((await page("/editor", active)).headers.get("location"), "/account");
  await database.user.update({ where: { id: user.id }, data: { status: "DISABLED" } });
  assert.equal((await page("/account", active)).headers.get("location"), "/");
  const disabled = await signIn(user.email);
  assert.equal(disabled.status, 401);
  assert.equal(disabled.headers.get("set-cookie"), null);
});

test("logout revokes the database session and expires the cookie", async () => {
  const cookie = sessionCookie(await signIn(fixtures.USER.email));
  const response = await auth("sign-out", { cookie });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.ok(response.headers.getSetCookie().some((value) =>
    value.startsWith("__Secure-arefevpro.session_token=") && /; Max-Age=0(?:;|$)/i.test(value)));
  assert.equal((await page("/account", cookie)).headers.get("location"), "/");
});

test("parallel attempts share the rate limit across email casing and forwarded headers", async () => {
  const email = "limited@example.test";
  const responses = await Promise.all(Array.from({ length: 8 }, (_, index) => fetch(`${base}/api/auth/sign-in`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-forwarded-for": `192.0.2.${index + 1}` },
    body: JSON.stringify({ email: index % 2 ? email : email.toUpperCase(), password: "incorrect" }),
  })));
  assert.equal(responses.filter(({ status }) => status === 401).length, 5);
  assert.equal(responses.filter(({ status }) => status === 429).length, 3);
  await database.loginAttempt.update({ where: { key: "global" }, data: { count: 60 } });
  assert.equal((await signIn("different@example.test", "incorrect")).status, 429);
  await database.loginAttempt.updateMany({ data: { expiresAt: new Date(0) } });
  assert.equal((await signIn(email, "incorrect")).status, 401);
});
