import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm, rename } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { mediaUploadBytes, mediaUrl, type MediaItem } from "../src/content/media";
import { blockRegistry } from "../src/content/editor/blocks";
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
let mediaStorage: string;

before(async () => {
  mediaStorage = await mkdtemp(join(tmpdir(), "arefevpro-media-integration-"));
  execFileSync(process.execPath, ["scripts/build.mjs"], {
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
      MEDIA_STORAGE_DIR: mediaStorage,
      MEDIA_QUOTA_BYTES: "2147483648",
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
    if (mediaStorage) await rm(mediaStorage, { recursive: true, force: true });
  }
});

function page(path: string, cookie = "", extraHeaders = {}) {
  return fetch(base + path, { headers: { cookie, ...extraHeaders }, redirect: "manual" });
}

async function flight(path: string, cookie = "") {
  const initialUrl = new URL(path, base);
  const headers = { cookie, RSC: "1" };
  const response = await fetch(initialUrl, { headers, redirect: "manual" });
  const location = response.headers.get("location");
  if (response.status !== 307 || !location) return response;
  const target = new URL(location, initialUrl);
  // Next.js can redirect to the cache-key variant before serving the Flight response.
  if (target.origin !== initialUrl.origin || target.pathname !== initialUrl.pathname || !target.searchParams.has("_rsc")) {
    return response;
  }
  return fetch(target, { headers, redirect: "manual" });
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

function cms(body: object, cookie = "", requestOrigin = origin) {
  return fetch(`${base}/api/admin/content`, {
    method: "POST",
    headers: { origin: requestOrigin, cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const sectionForm = {
  title: "Тематический раздел CMS", slug: "cms-section", description: "Описание раздела",
  icon: "chip", artwork: "/art/ai.svg", sortOrder: -100, visibility: "PUBLIC",
};

const document = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Раздел документа" }] },
    { type: "paragraph", content: [{ type: "text", text: "fixture-cms-body-" }, { type: "text", text: "marker" }] },
    { type: "bulletList", content: [{ type: "listItem", content: [
      { type: "paragraph", content: [{ type: "text", text: "Пункт списка" }] },
    ] }] },
  ],
};

async function successfulWrite(response: Response) {
  assert.equal(response.status, 200, response.ok ? undefined : await response.text());
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const result = await response.json();
  assert.match(result.id, /^[\da-f-]{36}$/);
  return result.id as string;
}

test("CMS refuses all reads and writes for guests, readers and editors", async () => {
  // Restore the editor account after the session revocation and role test.
  await database.user.update({ where: { email: fixtures.EDITOR.email }, data: { role: "EDITOR", status: "ACTIVE" } });
  const post = await database.publication.findUniqueOrThrow({ where: { slug: privateMarker } });
  const section = await database.section.findFirstOrThrow();
  for (const [cookie, redirect] of [
    ["", "/"],
    [sessionCookie(await signIn(fixtures.USER.email)), "/account"],
    [sessionCookie(await signIn(fixtures.EDITOR.email)), "/editor"],
  ]) {
    for (const path of [
      "/admin/sections", "/admin/sections/new", `/admin/sections/${section.id}`,
      "/admin/posts", "/admin/posts/new", `/admin/posts/${post.id}`, `/admin/posts/${post.id}/preview`,
    ]) {
      const response = await page(path, cookie);
      assert.equal(response.status, 307, path);
      assert.equal(response.headers.get("location"), redirect, path);
      assert.ok(!(await response.text()).includes(privateMarker), path);
    }
    const rsc = await flight(`/admin/posts/${post.id}/preview`, cookie);
    assert.ok(!(await rsc.text()).includes(privateMarker));

    for (const action of ["create-section", "update-section", "create-post", "update-post", "publish", "unpublish"]) {
      assert.equal((await cms({
        ...sectionForm, action, id: post.id, revision: 0, confirmed: true, sectionId: section.id,
      }, cookie)).status, 403, action);
    }
  }
  assert.equal((await page("/api/admin/content")).status, 405);
});

test("CMS creates, sorts and edits sections, preserves UUID and locks public addresses", async () => {
  const cookie = sessionCookie(await signIn(fixtures.OWNER.email));
  const create = { action: "create-section", ...sectionForm };
  assert.equal((await cms(create, cookie, "https://outside.example.test")).status, 403);
  assert.equal((await cms(create, cookie, "")).status, 403);
  assert.equal((await cms({ ...create, artwork: "/art/missing.svg" }, cookie)).status, 400);
  const responses = await Promise.all([cms(create, cookie), cms(create, cookie)]);
  const created = responses.find(({ status }) => status === 200);
  assert.ok(created);
  const id = await successfulWrite(created);
  assert.equal(responses.filter(({ status }) => status === 409).length, 1);
  const admin = await page("/admin/sections", cookie);
  const adminHtml = await admin.text();
  assert.match(adminHtml, /Тематический раздел CMS/);
  assert.match(adminHtml, /Скрытый/);
  assert.equal((await page("/sections/cms-section")).status, 404);

  const update = {
    ...sectionForm, action: "update-section", id, revision: 0,
    title: "Тематический раздел CMS · обновлён", slug: "cms-updated-section",
    description: "Новое описание", icon: "robot", artwork: "/art/robots.svg", sortOrder: -200,
  };
  await successfulWrite(await cms(update, cookie));
  assert.equal((await cms(update, cookie)).status, 409);
  const updated = await database.section.findUniqueOrThrow({ where: { id } });
  for (const field of ["title", "description", "icon", "artwork", "visibility", "sortOrder", "slug"] as const) {
    assert.equal(updated[field], update[field]);
  }
  const homepage = await (await page("/")).text();
  assert.ok(homepage.indexOf("/sections/cms-updated-section") < homepage.indexOf("/sections/travel"));
  assert.match(await (await page("/sections/cms-updated-section")).text(), /Новое описание/);
  assert.equal((await cms({ ...update, revision: 1, slug: "travel" }, cookie)).status, 409);
  await successfulWrite(await cms({ ...update, revision: 1, visibility: "HIDDEN" }, cookie));
  assert.equal((await page("/sections/cms-updated-section")).status, 404);
  assert.equal((await cms({ ...update, revision: 2, slug: "changed-again" }, cookie)).status, 409);
  await successfulWrite(await cms({ ...update, revision: 2 }, cookie));
});

test("CMS preserves documents, rejects invalid input and protects the publication lifecycle", async () => {
  const cookie = sessionCookie(await signIn(fixtures.OWNER.email));
  const section = await database.section.findUniqueOrThrow({ where: { slug: "cms-updated-section" } });
  const title = "Fixture CMS — 100% Rust";
  const updatedTitle = "Fixture CMS — обновлённая статья";
  const create = {
    action: "create-post", title, slug: "fixture-cms-post", summary: "Краткое описание записи",
    sectionId: section.id, coverSrc: "/art/robot-cover.webp", coverAlt: "Робот на верстаке",
    content: document, visibility: "PUBLIC", status: "PUBLISHED",
  };
  assert.equal((await cms({ ...create, content: { type: "doc", content: [{ type: "iframe" }] } }, cookie)).status, 400);
  assert.equal((await cms({ ...create, sectionId: randomUUID() }, cookie)).status, 400);
  const invalidText = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "\u0000" }] }] };
  assert.equal((await cms({ ...create, content: invalidText }, cookie)).status, 400);
  assert.equal((await cms({ ...create, content: { ...invalidText, content: [{ type: "paragraph", content: [
    { type: "text", text: "x".repeat(240_000) },
  ] }] } }, cookie)).status, 400);
  assert.equal((await cms({ ...create, content: "x".repeat(256_000) }, cookie)).status, 413);
  const id = await successfulWrite(await cms(create, cookie));
  assert.equal((await cms(create, cookie)).status, 409);
  const saved = await database.publication.findUniqueOrThrow({ where: { id } });
  assert.equal(saved.status, "DRAFT");
  assert.equal(saved.visibility, "PRIVATE");
  assert.equal(saved.publishedAt, null);
  assert.deepEqual(saved.content, document);

  const filtered = await page(`/admin/posts?q=%25&section=${section.id}&status=DRAFT&visibility=PRIVATE`, cookie);
  assert.match(await filtered.text(), /100% Rust/);
  const empty = await page(`/admin/posts?q=RUST&section=${section.id}&status=DRAFT&visibility=PUBLIC`, cookie);
  assert.match(await empty.text(), /Публикации не найдены/);
  assert.match(await (await page("/admin/posts?q=100%25%20RUST", cookie)).text(), /100% Rust/);

  const previewPath = `/admin/posts/${id}/preview`;
  const postPath = "/posts/fixture-cms-post";
  const preview = await page(previewPath, cookie);
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get("cache-control") ?? "", /no-store/);
  const html = await preview.text();
  assert.match(html, /noindex/);
  assert.match(html, /fixture-cms-body-marker/);
  const rsc = await flight(previewPath, cookie);
  assert.equal(rsc.status, 200);
  assert.match(rsc.headers.get("content-type") ?? "", /text\/x-component/);
  assert.match(rsc.headers.get("cache-control") ?? "", /no-store/);
  assert.match(await rsc.text(), /fixture-cms-body-marker/);

  async function assertNotPublic() {
    for (const path of [postPath, "/", "/posts", "/sections/cms-updated-section", "/search?q=fixture-cms-body", "/bookmarks"]) {
      const [htmlResponse, rscResponse] = await Promise.all([page(path), flight(path)]);
      if (path === postPath) assert.equal(htmlResponse.status, 404);
      assert.match(rscResponse.headers.get("content-type") ?? "", /text\/x-component/);
      const html = await htmlResponse.text();
      const rsc = await rscResponse.text();
      if (path === postPath) assert.match(rsc, /NEXT_HTTP_ERROR_FALLBACK;404/);
      for (const body of [html, rsc]) {
        assert.doesNotMatch(body, /fixture-cms-body-marker|100% Rust|обновлённая статья/, path);
      }
    }
  }
  await assertNotPublic();

  const incompleteId = await successfulWrite(await cms({
    ...create, slug: "incomplete-cms-draft", summary: "", coverAlt: "", content: { type: "doc", content: [] },
  }, cookie));
  assert.equal((await cms({ action: "publish", id: incompleteId, revision: 0, confirmed: true }, cookie)).status, 400);

  const edit = { ...create, action: "update-post", id, revision: 0, contentVersion: 1, title: updatedTitle, visibility: "PRIVATE" };
  assert.equal((await cms({ ...edit, visibility: "PUBLIC" }, cookie)).status, 400);
  const concurrent = await Promise.all([cms(edit, cookie), cms(edit, cookie)]);
  assert.deepEqual(concurrent.map(({ status }) => status).sort(), [200, 409]);
  assert.deepEqual((await database.publication.findUniqueOrThrow({ where: { id } })).content, document);

  const publish = { action: "publish", id, revision: 1, confirmed: true };
  assert.equal((await cms({ ...publish, confirmed: false }, cookie)).status, 400);
  await successfulWrite(await cms(publish, cookie));
  const publicPost = await page(postPath);
  assert.equal(publicPost.status, 200);
  assert.match(await publicPost.text(), /fixture-cms-body-marker/);
  assert.match(await (await page("/search?q=fixture-cms-body")).text(), /обновлённая статья/);
  assert.match(await (await flight("/posts")).text(), /обновлённая статья/);
  const publicEdit = { ...edit, revision: 2, visibility: "PUBLIC", summary: "Обновлённое публичное описание" };
  assert.equal((await cms(publicEdit, cookie)).status, 400);
  assert.equal((await cms({ ...publicEdit, slug: "renamed", confirmPublicEdit: true }, cookie)).status, 409);
  await successfulWrite(await cms({ ...publicEdit, confirmPublicEdit: true }, cookie));
  assert.match(await (await page(postPath)).text(), /Обновлённое публичное описание/);
  await successfulWrite(await cms({ ...publicEdit, revision: 3, visibility: "PRIVATE" }, cookie));
  assert.equal((await database.publication.findUniqueOrThrow({ where: { id } })).status, "PUBLISHED");
  await assertNotPublic();
  await successfulWrite(await cms({ ...publish, revision: 4 }, cookie));
  const unpublish = { ...publish, action: "unpublish", revision: 5 };
  assert.equal((await cms({ ...unpublish, revision: 4 }, cookie)).status, 409);
  await successfulWrite(await cms(unpublish, cookie));
  await assertNotPublic();
  const draft = await database.publication.findUniqueOrThrow({ where: { id } });
  assert.equal(draft.status, "DRAFT");
  assert.equal(draft.visibility, "PRIVATE");
  assert.notEqual(draft.publishedAt, null);
  assert.equal((await cms({ ...edit, revision: 6, slug: "renamed" }, cookie)).status, 409);
  assert.equal((await page(previewPath, cookie)).status, 200);
});

test("advanced document autosave upgrades a private draft atomically and refuses public material", async () => {
  const cookie = sessionCookie(await signIn(fixtures.OWNER.email));
  const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
  const create = {
    action: "create-post", title: "Advanced fixture", slug: "advanced-editor-fixture",
    summary: "Technical material", sectionId: section.id, coverSrc: "/art/robot-cover.webp",
    coverAlt: "Robot", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "legacy" }] }] },
    visibility: "PRIVATE", contentVersion: 1,
  };
  const id = await successfulWrite(await cms(create, cookie));
  const advanced = { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "Advanced searchable fixture", marks: [{ type: "bold" }] }] },
    { type: "interactiveBlock", attrs: { version: 1, component: "balance-robot", initialAngle: 10 } },
  ] };
  const save = { ...create, action: "update-post", id, revision: 0, contentVersion: 2, content: advanced, autosave: true };
  const response = await cms(save, cookie);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).revision, 1);
  assert.equal((await cms(save, cookie)).status, 409);
  const stored = await database.publication.findUniqueOrThrow({ where: { id } });
  assert.equal(stored.contentVersion, 2);
  assert.deepEqual(stored.content, advanced);
  assert.equal((await page("/posts/advanced-editor-fixture")).status, 404);
  assert.match(await (await page(`/admin/posts/${id}/preview`, cookie)).text(), /Стабилизация/);
  const bad = { ...save, revision: 1, content: { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "unsafe", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
  ] } };
  assert.equal((await cms(bad, cookie)).status, 400);
  await successfulWrite(await cms({ action: "publish", id, revision: 1, confirmed: true }, cookie));
  assert.equal((await cms({ ...save, revision: 2 }, cookie)).status, 409);
  assert.match(await (await page("/posts/advanced-editor-fixture")).text(), /Стабилизация/);
  assert.match(await (await page("/search?q=searchable")).text(), /Advanced fixture/);
});

test("legacy documents render and preview safely while incompatible metadata cannot be edited", async () => {
  const cookie = sessionCookie(await signIn(fixtures.OWNER.email));
  const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
  for (const incompatible of [false, true]) {
    const content = { type: "doc", content: [
      { type: "paragraph", ...(incompatible ? { attrs: { legacyMetadata: "keep" } } : {}), content: [{ type: "text", text: "Safe legacy article fixture" }] },
      { type: "bulletList", content: [] },
    ] };
    const stored = await database.publication.create({ data: {
      title: "Legacy edge fixture", slug: "legacy-edge-" + incompatible, summary: "Legacy", sectionId: section.id,
      coverSrc: "/art/robot-cover.webp", coverAlt: "Fixture robot", contentVersion: 1, content,
      status: "PUBLISHED", visibility: "PUBLIC", publishedAt: new Date("2020-01-01"),
    } });
    const publicPage = await page("/posts/" + stored.slug);
    assert.equal(publicPage.status, 200);
    assert.match(await publicPage.text(), /Safe legacy article fixture/);
    const preview = await page(`/admin/posts/${stored.id}/preview`, cookie);
    assert.equal(preview.status, 200);
    assert.match(await preview.text(), /Safe legacy article fixture/);
    const edit = await page(`/admin/posts/${stored.id}`, cookie);
    assert.equal(edit.status, 200);
    const html = await edit.text();
    assert.equal(html.includes("Редактирование недоступно"), incompatible);
    assert.deepEqual(await database.publication.findUniqueOrThrow({ where: { id: stored.id } }), stored);
  }
});

async function runBrowserCheck(check: typeof import("./editor-browser").checkEditorInBrowser) {
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const address = reservation.address();
  assert.ok(address && typeof address !== "string");
  const released = once(reservation, "close");
  reservation.close();
  await released;
  const browserBase = `http://127.0.0.1:${address.port}`;
  const browserApp = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(address.port)], {
    env: { ...process.env, NODE_ENV: "production", DATABASE_URL: url.toString(), AUTH_ORIGIN: browserBase, MEDIA_STORAGE_DIR: mediaStorage, MEDIA_QUOTA_BYTES: "2147483648", AUTH_SECRET: randomBytes(32).toString("hex"), NEXT_TELEMETRY_DISABLED: "1" },
    stdio: "ignore",
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60 && browserApp.exitCode === null; attempt++) {
      ready = await fetch(browserBase, { signal: AbortSignal.timeout(2000) }).then((response) => response.ok).catch(() => false);
      if (ready) break;
      await delay(200);
    }
    assert.ok(ready, "Browser test server failed to start");
    const login = await fetch(browserBase + "/api/auth/sign-in", {
      method: "POST", headers: { origin: browserBase, "content-type": "application/json" },
      body: JSON.stringify({ email: fixtures.OWNER.email, password }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.getSetCookie().find((value) => value.startsWith("arefevpro.session_token="))?.split(";")[0];
    assert.ok(cookie);
    await check({ base: browserBase, cookie, database });
  } finally {
    if (browserApp.exitCode === null && browserApp.signalCode === null) {
      const exited = once(browserApp, "exit");
      browserApp.kill();
      await exited;
    }
  }
}

test("browser regression preserves mixed blocks, links, Markdown, undo/redo and autosave", { timeout: 180_000 }, async () => {
  await runBrowserCheck((await import("./editor-browser")).checkEditorInBrowser);
});

test("review regressions preserve delayed document and metadata autosaves", { timeout: 180_000 }, async () => {
  await runBrowserCheck((await import("./review-browser")).checkReviewInBrowser);
});

test("editor UX preserves whole blocks, contextual insertion, keyboard controls and in-flight move autosaves", { timeout: 180_000 }, async () => {
  await runBrowserCheck((await import("./editor-ux-browser")).checkEditorUXInBrowser);
});

test("nested table deletion preserves quotes, lists, outer cells, surrounding code, undo/redo and saved documents", { timeout: 180_000 }, async () => {
  await runBrowserCheck((await import("./editor-ux-browser")).checkNestedTableDeletionInBrowser);
});

test("keyboard deletion targets exact nested nodes and preserves containers, history, snapshots and saved JSON", { timeout: 180_000 }, async () => {
  await runBrowserCheck((await import("./editor-keyboard-browser")).checkKeyboardDeletion);
});

test("media upload enforces owner, origin, type and resource limits and serves only safe processed variants", async () => {
  const owner = sessionCookie(await signIn(fixtures.OWNER.email));
  const editor = sessionCookie(await signIn(fixtures.EDITOR.email));
  const user = sessionCookie(await signIn(fixtures.USER.email));
  const image = sharp({ create: { width: 72, height: 48, channels: 3, background: "#ff811f" } });
  const jpeg = await image.clone().jpeg().toBuffer();
  function upload(input: Buffer, cookie: string, from = origin, extra = {}) {
    return fetch(base + "/api/admin/media", {
      method: "POST", headers: { origin: from, cookie, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent("../Медиа-тест.jpg"), ...extra },
      body: new Uint8Array(input),
    });
  }
  for (const cookie of ["", user, editor]) {
    assert.equal((await upload(jpeg, cookie)).status, 403);
    assert.equal((await page("/api/admin/media", cookie)).status, 403);
    assert.equal((await mediaMutation({ action: "archive", id: randomUUID() }, cookie)).status, 403);
  }
  assert.equal((await upload(jpeg, owner, "https://other.example.test")).status, 403);
  assert.equal((await mediaMutation({ action: "archive", id: randomUUID() }, owner, "https://other.example.test")).status, 403);
  assert.equal((await upload(jpeg, owner, origin, { "content-type": "image/jpeg" })).status, 415);
  assert.equal((await upload(Buffer.from("<html>wrong format</html>"), owner)).status, 422);
  assert.equal((await upload(jpeg.subarray(0, 25), owner)).status, 422);
  assert.equal((await upload(Buffer.alloc(mediaUploadBytes + 1), owner)).status, 413);
  for (const format of ["jpeg", "png", "webp"] as const) {
    const response = await upload(await image.clone().toFormat(format).toBuffer(), owner);
    assert.equal(response.status, 201);
    const media: MediaItem = await response.json();
    assert.equal(media.originalName, "Медиа-тест.jpg");
    assert.equal(media.isPublic, false);
    assert.equal(media.width, 72);
    assert.equal(media.height, 48);
    for (const variant of ["image", "thumbnail"] as const) {
      const path = mediaUrl(media.id, variant);
      await assertMedia(path, "", 404);
      await assertMedia(path, user, 404);
      await assertMedia(path, editor, 404);
      await assertMedia(path, owner, 200);
    }
    assert.equal((await page(mediaUrl(randomUUID()), owner)).status, 404);
    assert.equal((await page(`/media/${media.id}/original`, owner)).status, 404);
  }
  const assets = await (await page("/api/admin/media?q=Медиа-тест", owner)).json();
  assert.equal(assets.items.length, 3);
  assert.doesNotMatch(JSON.stringify(assets), /storageKey|uploaderId|checksum/);
  assert.equal((await auth("sign-out", { cookie: owner })).status, 200);
  await assertMedia(mediaUrl(assets.items[0].id), owner, 404);
});

function mediaMutation(data: object, cookie: string, from = origin) {
  return fetch(base + "/api/admin/media", {
    method: "PATCH", headers: { origin: from, cookie, "content-type": "application/json" }, body: JSON.stringify(data),
  });
}

async function assertMedia(path: string, cookie: string, status: number) {
  for (const method of ["GET", "HEAD"]) {
    const response = await fetch(base + path, { method, headers: { cookie, "if-none-match": "*" } });
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    if (status === 200) {
      assert.equal(response.headers.get("content-type"), "image/webp");
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      if (method === "GET") assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format, "webp");
      else assert.equal((await response.arrayBuffer()).byteLength, 0);
    }
  }
}

async function fixtureMedia(cookie: string) {
  const png = await sharp({ create: { width: 120, height: 80, channels: 4, background: "#ff811fa0" } }).png().toBuffer();
  const response = await fetch(base + "/api/admin/media", {
    method: "POST", headers: { cookie, origin, "content-type": "application/octet-stream", "x-file-name": "media-fixture.png" },
    body: new Uint8Array(png),
  });
  assert.equal(response.status, 201);
  return (await response.json()) as MediaItem;
}

test("links, visibility, missing files, revision conflicts and concurrent archiving keep media private and consistent", async () => {
  // Earlier auth scenarios consume the five-attempt email bucket on a full run.
  await database.loginAttempt.updateMany({ where: { key: { not: "global" } }, data: { expiresAt: new Date(0) } });
  const owner = sessionCookie(await signIn(fixtures.OWNER.email));
  const cover = await fixtureMedia(owner);
  const inline = await fixtureMedia(owner);
  const coverSrc = mediaUrl(cover.id);
  const inlinePath = mediaUrl(inline.id, "thumbnail");
  const sectionFields = { title: "Тест медиа в разделе", slug: "media-visibility", description: "Медиа", icon: "folder", artwork: coverSrc, artworkAlt: "Alt раздела", sortOrder: 20 };
  const sectionId = await successfulWrite(await cms({ action: "create-section", ...sectionFields, visibility: "HIDDEN" }, owner));
  const imageBlock = { type: "imageBlock", attrs: { ...blockRegistry.imageBlock.defaults, mediaId: inline.id, caption: "media-inline-search-marker", alt: "Alt статьи" } };
  const fields = {
    title: "Media visibility test", slug: "media-visibility-article", summary: "Media fixture", sectionId,
    coverSrc, coverAlt: "Alt обложки", contentVersion: 3, content: { type: "doc", content: [imageBlock, imageBlock] }, visibility: "PRIVATE",
  };
  assert.equal((await cms({ action: "create-post", ...fields, coverSrc: "https://example.test/cover.png" }, owner)).status, 400);
  assert.equal((await cms({ action: "create-post", ...fields, coverSrc: mediaUrl(randomUUID()) }, owner)).status, 400);
  const id = await successfulWrite(await cms({ action: "create-post", ...fields }, owner));
  assert.equal(await database.publicationMedia.count({ where: { publicationId: id } }), 2);
  assert.equal((await database.publication.findUniqueOrThrow({ where: { id } })).coverSrc, "/art/travel-cover.webp");
  assert.equal((await database.section.findUniqueOrThrow({ where: { id: sectionId } })).artwork, "/art/travel.svg");
  assert.equal((await mediaMutation({ action: "archive", id: inline.id }, owner)).status, 409);
  await assertMedia(coverSrc, "", 404);
  await assertMedia(inlinePath, "", 404);
  assert.equal((await page(`/_next/image?url=${encodeURIComponent(inlinePath)}&w=640&q=75`, owner)).status, 404);
  assert.doesNotMatch(await (await page("/search?q=media-inline-search-marker")).text(), /Media visibility test/);
  assert.match(await (await page(`/admin/posts/${id}/preview`, owner)).text(), /media-inline-search-marker/);
  await successfulWrite(await cms({ action: "update-section", id: sectionId, revision: 0, ...sectionFields, visibility: "PUBLIC" }, owner));
  await assertMedia(coverSrc, "", 200);
  await assertMedia(inlinePath, "", 404);
  await successfulWrite(await cms({ action: "publish", id, revision: 0, confirmed: true }, owner));
  await assertMedia(inlinePath, "", 200);
  assert.match(await (await page("/search?q=media-inline-search-marker")).text(), /Media visibility test/);
  assert.match(await (await page("/posts/media-visibility-article")).text(), /Alt обложки/);
  assert.equal((await mediaMutation({ action: "edit", id: cover.id, title: "Обновлённое имя", alt: "private-library-marker" }, owner)).status, 200);
  assert.doesNotMatch(await (await page("/search?q=private-library-marker")).text(), /Media visibility test/);
  assert.equal((await database.publication.findUniqueOrThrow({ where: { id } })).coverAlt, "Alt обложки");
  assert.equal((await cms({ action: "update-post", id, revision: 0, ...fields }, owner)).status, 409);
  await database.publication.update({ where: { id }, data: { publishedAt: new Date("2099-01-01") } });
  await assertMedia(inlinePath, "", 404);
  await database.publication.update({ where: { id }, data: { publishedAt: new Date("2020-01-01") } });
  await successfulWrite(await cms({ action: "update-section", id: sectionId, revision: 1, ...sectionFields, visibility: "HIDDEN" }, owner));
  await assertMedia(inlinePath, "", 404);
  await assertMedia(coverSrc, "", 404);
  await successfulWrite(await cms({ action: "update-section", id: sectionId, revision: 2, ...sectionFields, visibility: "PUBLIC" }, owner));
  const secondId = await successfulWrite(await cms({ action: "create-post", ...fields, slug: "media-visibility-reuse" }, owner));
  await successfulWrite(await cms({ action: "publish", id: secondId, revision: 0, confirmed: true }, owner));
  await successfulWrite(await cms({ action: "unpublish", id, revision: 1, confirmed: true }, owner));
  await assertMedia(coverSrc, "", 200);
  await assertMedia(inlinePath, "", 200);
  await successfulWrite(await cms({ action: "unpublish", id: secondId, revision: 1, confirmed: true }, owner));
  await assertMedia(inlinePath, "", 404);
  await successfulWrite(await cms({ action: "update-section", id: sectionId, revision: 3, ...sectionFields, artwork: "/art/travel.svg", artworkAlt: "", visibility: "PUBLIC" }, owner));
  await assertMedia(coverSrc, "", 404);
  const { storageKey } = await database.mediaAsset.findUniqueOrThrow({ where: { id: cover.id } });
  const missing = join(mediaStorage, `${storageKey}.image.webp`);
  await rename(missing, missing + ".temporary");
  try {
    await assertMedia(coverSrc, owner, 404);
    assert.equal((await cms({ action: "update-post", id, revision: 2, ...fields }, owner)).status, 409);
  } finally { await rename(missing + ".temporary", missing); }

  const racing = await fixtureMedia(owner);
  const [archive, use] = await Promise.all([
    mediaMutation({ action: "archive", id: racing.id }, owner),
    cms({ action: "update-post", id, revision: 2, ...fields, coverSrc: mediaUrl(racing.id) }, owner),
  ]);
  assert.ok(archive.status === 200 && use.status === 400 || archive.status === 409 && use.status === 200);
  const saved = await database.publication.findUniqueOrThrow({ where: { id } });
  assert.equal(saved.mediaId === racing.id, use.ok);
  const asset = await database.mediaAsset.findUniqueOrThrow({ where: { id: racing.id } });
  assert.equal(asset.state, archive.ok ? "ARCHIVED" : "READY");
});

test("storage outage allows removing public access while preserving references and rejecting new links", async () => {
  await database.loginAttempt.updateMany({ where: { key: { not: "global" } }, data: { expiresAt: new Date(0) } });
  const owner = sessionCookie(await signIn(fixtures.OWNER.email));
  const cover = await fixtureMedia(owner);
  const inline = await fixtureMedia(owner);
  const sectionFields = {
    title: "Storage outage", slug: "media-outage", description: "Test fixture",
    icon: "folder", artwork: mediaUrl(cover.id), artworkAlt: "Alt", sortOrder: 20,
  };
  const sectionId = await successfulWrite(await cms({ action: "create-section", ...sectionFields, visibility: "HIDDEN" }, owner));
  await successfulWrite(await cms({ action: "update-section", id: sectionId, revision: 0, ...sectionFields, visibility: "PUBLIC" }, owner));
  const fields = {
    title: "Storage outage", slug: "media-outage-post", summary: "Test fixture", sectionId,
    coverSrc: mediaUrl(cover.id), coverAlt: "Alt", contentVersion: 3, visibility: "PRIVATE",
    content: { type: "doc", content: [{
      type: "imageBlock", attrs: { ...blockRegistry.imageBlock.defaults, mediaId: inline.id, alt: "Illustration" },
    }] },
  };
  const postId = await successfulWrite(await cms({ action: "create-post", ...fields }, owner));
  await successfulWrite(await cms({ action: "publish", id: postId, revision: 0, confirmed: true }, owner));
  const publicSection = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC", id: { not: sectionId } } });
  const draftId = await successfulWrite(await cms({
    action: "create-post", ...fields, sectionId: publicSection.id, slug: "media-outage-draft",
  }, owner));
  const before = await database.publication.findUniqueOrThrow({ where: { id: postId } });
  const beforeLinks = await database.publicationMedia.findMany({ where: { publicationId: postId }, orderBy: { mediaId: "asc" } });
  assert.equal(beforeLinks.length, 2);
  await assertMedia(mediaUrl(cover.id), "", 200);
  await assertMedia(mediaUrl(inline.id, "thumbnail"), "", 200);

  const offline = mediaStorage + ".offline";
  await rename(mediaStorage, offline);
  try {
    await successfulWrite(await cms({ action: "unpublish", id: postId, revision: 1, confirmed: true }, owner));
    assert.equal((await cms({
      action: "update-section", id: sectionId, revision: 1, ...sectionFields,
      artwork: mediaUrl(inline.id), visibility: "HIDDEN",
    }, owner)).status, 409);
    await successfulWrite(await cms({
      action: "update-section", id: sectionId, revision: 1, ...sectionFields, visibility: "HIDDEN",
    }, owner));
    assert.equal((await cms({
      action: "update-section", id: sectionId, revision: 2, ...sectionFields, visibility: "PUBLIC",
    }, owner)).status, 409);
    assert.equal((await cms({ action: "publish", id: draftId, revision: 0, confirmed: true }, owner)).status, 409);
  } finally { await rename(offline, mediaStorage); }

  const section = await database.section.findUniqueOrThrow({ where: { id: sectionId } });
  assert.equal(section.visibility, "HIDDEN");
  assert.equal(section.mediaId, cover.id);
  assert.equal(section.revision, 2);
  const after = await database.publication.findUniqueOrThrow({ where: { id: postId } });
  assert.equal(after.status, "DRAFT");
  assert.equal(after.visibility, "PRIVATE");
  assert.equal(after.revision, 2);
  assert.equal(after.mediaId, before.mediaId);
  assert.equal(after.slug, before.slug);
  assert.deepEqual(after.content, before.content);
  assert.deepEqual(await database.publicationMedia.findMany({
    where: { publicationId: postId }, orderBy: { mediaId: "asc" },
  }), beforeLinks);
  assert.equal((await database.publication.findUniqueOrThrow({ where: { id: draftId } })).revision, 0);
  await assertMedia(mediaUrl(cover.id), "", 404);
  await assertMedia(mediaUrl(inline.id, "thumbnail"), "", 404);
});

test("P2.1: reopening a section validates both variants of its public publications", async () => {
  await database.loginAttempt.updateMany({ where: { key: { not: "global" } }, data: { expiresAt: new Date(0) } });
  const owner = sessionCookie(await signIn(fixtures.OWNER.email));
  const image = await fixtureMedia(owner);
  const cover = await fixtureMedia(owner);
  const sectionFields = {
    title: "Reopen fixture", slug: "media-reopen", description: "Test fixture",
    icon: "folder", artwork: "/art/travel.svg", artworkAlt: "", sortOrder: 20,
  };
  const sectionId = await successfulWrite(await cms({ action: "create-section", ...sectionFields, visibility: "HIDDEN" }, owner));
  await successfulWrite(await cms({ action: "update-section", id: sectionId, revision: 0, ...sectionFields, visibility: "PUBLIC" }, owner));
  const postId = await successfulWrite(await cms({
    action: "create-post", title: "Reopen media", slug: "media-reopen-post", summary: "Test fixture", sectionId,
    coverSrc: mediaUrl(cover.id), coverAlt: "Alt", contentVersion: 3, visibility: "PRIVATE",
    content: { type: "doc", content: [{
      type: "imageBlock", attrs: { ...blockRegistry.imageBlock.defaults, mediaId: image.id, alt: "Illustration" },
    }] },
  }, owner));
  await successfulWrite(await cms({ action: "publish", id: postId, revision: 0, confirmed: true }, owner));
  const post = await database.publication.findUniqueOrThrow({ where: { id: postId } });
  const links = await database.publicationMedia.findMany({ where: { publicationId: postId }, orderBy: { mediaId: "asc" } });
  const guestPaths = [mediaUrl(image.id), mediaUrl(image.id, "thumbnail"), mediaUrl(cover.id), mediaUrl(cover.id, "thumbnail")];
  const reopen = { action: "update-section", id: sectionId, revision: 2, ...sectionFields, visibility: "PUBLIC" };

  for (const [mediaId, variant] of [[image.id, "thumbnail"], [cover.id, "image"]] as const) {
    const { storageKey } = await database.mediaAsset.findUniqueOrThrow({ where: { id: mediaId } });
    const file = join(mediaStorage, `${storageKey}.${variant}.webp`);
    await rename(file, file + ".offline");
    try {
      if (variant === "thumbnail") {
        await successfulWrite(await cms({ ...reopen, revision: 1, visibility: "HIDDEN" }, owner));
      }
      const result = await cms(reopen, owner);
      assert.equal(result.status, 409);
      assert.match((await result.json()).error, /изображени|медиахранилище/i);
      const section = await database.section.findUniqueOrThrow({ where: { id: sectionId } });
      assert.equal(section.visibility, "HIDDEN");
      assert.equal(section.revision, 2);
    } finally { await rename(file + ".offline", file); }
    for (const path of guestPaths) await assertMedia(path, "", 404);
  }

  await successfulWrite(await cms(reopen, owner));
  for (const path of guestPaths) await assertMedia(path, "", 200);
  assert.equal((await database.section.findUniqueOrThrow({ where: { id: sectionId } })).revision, 3);
  assert.deepEqual(await database.publication.findUniqueOrThrow({ where: { id: postId } }), post);
  assert.deepEqual(await database.publicationMedia.findMany({ where: { publicationId: postId }, orderBy: { mediaId: "asc" } }), links);

  await successfulWrite(await cms({ ...reopen, revision: 3, visibility: "HIDDEN" }, owner));
  const offline = mediaStorage + ".offline";
  await rename(mediaStorage, offline);
  try {
    const [opening, withdrawal] = await Promise.all([
      cms({ ...reopen, revision: 4 }, owner),
      cms({ action: "unpublish", id: postId, revision: post.revision, confirmed: true }, owner),
    ]);
    await successfulWrite(withdrawal);
    assert.ok(opening.status === 200 || opening.status === 409);
    const section = await database.section.findUniqueOrThrow({ where: { id: sectionId } });
    assert.equal(section.visibility, opening.ok ? "PUBLIC" : "HIDDEN");
    assert.equal(section.revision, opening.ok ? 5 : 4);
  } finally { await rename(offline, mediaStorage); }
  for (const path of guestPaths) await assertMedia(path, "", 404);
});

test("P2.2: a published post can be made private while its existing files are unavailable", async () => {
  await database.loginAttempt.updateMany({ where: { key: { not: "global" } }, data: { expiresAt: new Date(0) } });
  const owner = sessionCookie(await signIn(fixtures.OWNER.email));
  const cover = await fixtureMedia(owner);
  const image = await fixtureMedia(owner);
  const added = await fixtureMedia(owner);
  const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
  const fields = {
    title: "Visibility outage", slug: "media-private-outage", summary: "Test fixture", sectionId: section.id,
    coverSrc: mediaUrl(cover.id), coverAlt: "Existing cover", contentVersion: 3, visibility: "PRIVATE",
    content: { type: "doc", content: [{
      type: "imageBlock", attrs: { ...blockRegistry.imageBlock.defaults, mediaId: image.id, alt: "Illustration" },
    }] },
  };
  const postId = await successfulWrite(await cms({ action: "create-post", ...fields }, owner));
  await successfulWrite(await cms({ action: "publish", id: postId, revision: 0, confirmed: true }, owner));
  const before = await database.publication.findUniqueOrThrow({ where: { id: postId } });
  const links = await database.publicationMedia.findMany({ where: { publicationId: postId }, orderBy: { mediaId: "asc" } });
  const update = { action: "update-post", id: postId, revision: 1, ...fields };
  const offline = mediaStorage + ".offline";
  await rename(mediaStorage, offline);
  try {
    assert.equal((await cms({ ...update, visibility: "PUBLIC", confirmPublicEdit: true }, owner)).status, 409);
    assert.equal((await cms({ ...update, coverSrc: mediaUrl(added.id) }, owner)).status, 409);
    assert.equal((await cms({ ...update, coverSrc: mediaUrl(image.id) }, owner)).status, 409);
    assert.equal((await cms({ ...update, autosave: true }, owner)).status, 409);
    assert.deepEqual(await database.publication.findUniqueOrThrow({ where: { id: postId } }), before);
    await successfulWrite(await cms(update, owner));
    assert.equal((await cms(update, owner)).status, 409);
    assert.equal((await cms({ action: "publish", id: postId, revision: 2, confirmed: true }, owner)).status, 409);
  } finally { await rename(offline, mediaStorage); }

  const after = await database.publication.findUniqueOrThrow({ where: { id: postId } });
  assert.deepEqual(after, { ...before, visibility: "PRIVATE", revision: 2, updatedAt: after.updatedAt });
  assert.deepEqual(await database.publicationMedia.findMany({ where: { publicationId: postId }, orderBy: { mediaId: "asc" } }), links);
  for (const asset of [cover, image]) {
    for (const variant of ["image", "thumbnail"] as const) {
      await assertMedia(mediaUrl(asset.id, variant), "", 404);
      await assertMedia(mediaUrl(asset.id, variant), owner, 200);
    }
  }
});

test("media library and ImageBlock support cover picking, upload, moves, history, autosave and publication at six widths", { timeout: 180_000 }, async () => {
  await runBrowserCheck((await import("./media-browser")).checkMediaInBrowser);
});
