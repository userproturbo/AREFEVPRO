import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { seedDemoData } from "../prisma/demo-data";
import { toArticleDocument } from "../src/content/article-document";
import { Prisma } from "../src/generated/prisma/client";
import { createDatabase } from "../src/server/db";
import { createPublicCatalog } from "../src/server/public-catalog";

if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL must point to a local test database.");
const url = new URL(process.env.TEST_DATABASE_URL);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
  throw new Error("Integration tests require a database on the local machine.");
}

const schema = `arefevpro_test_${randomUUID().replaceAll("-", "")}`;
url.searchParams.set("schema", schema);
const database = createDatabase(url.toString());
const catalog = createPublicCatalog(() => database);
const past = new Date("2020-01-01T00:00:00Z");
const commonPost = {
  title: "Тестовая публикация",
  summary: "Тестовое описание",
  content: toArticleDocument([{ title: "Тестовый заголовок", blocks: [{ type: "paragraph", text: "private-fixture-marker" }] }]),
  coverSrc: "/art/travel-cover.webp",
  coverAlt: "Тестовая обложка",
};
const knownError = (code: string) => (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

before(async () => {
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "inherit",
  });
  await seedDemoData(database);
});

after(async () => {
  try {
    // The schema name is generated here and never read from the test URL.
    await database.$executeRaw`DROP SCHEMA IF EXISTS ${Prisma.raw(`"${schema}"`)} CASCADE`;
  } finally {
    await database.$disconnect();
  }
});

test("database generates UUIDs, enforces unique section and publication IDs and slugs, and defaults drafts to private", async () => {
  const sectionData = { slug: "constraints", title: "Проверка", description: "", artwork: "/art/travel.svg" };
  const section = await database.section.create({ data: sectionData });
  assert.match(section.id, /^[\da-f-]{36}$/);
  assert.equal(section.visibility, "HIDDEN");
  await assert.rejects(database.section.create({ data: sectionData }), knownError("P2002"));
  await assert.rejects(database.section.create({
    data: { ...sectionData, id: section.id, slug: "another-section" },
  }), knownError("P2002"));

  const postData = { ...commonPost, sectionId: section.id, slug: "constraints-article" };
  const post = await database.publication.create({ data: postData });
  assert.match(post.id, /^[\da-f-]{36}$/);
  assert.equal(post.status, "DRAFT");
  assert.equal(post.visibility, "PRIVATE");
  assert.equal(post.publishedAt, null);
  await assert.rejects(database.publication.create({ data: postData }), knownError("P2002"));
  await assert.rejects(database.publication.create({
    data: { ...postData, id: post.id, slug: "another-publication" },
  }), knownError("P2002"));
  await assert.rejects(database.publication.create({
    data: { ...postData, slug: "post-without-publish-date", status: "PUBLISHED" },
  }));
});

test("lists the four public demo publications and keeps the original section order", async () => {
  assert.deepEqual((await catalog.getSections()).map(({ slug }) => slug), ["travel", "robots", "fpv", "ai"]);
  const posts = await catalog.getPosts();
  assert.deepEqual(posts.map(({ slug }) => slug), ["mountain-route", "robot-fix", "fpv-build", "local-ai-notes"]);
  assert.ok(posts.every((post) => !("body" in post) && !("content" in post)));
  const article = await catalog.getPost("robot-fix");
  assert.ok(article?.isDemo);
  assert.match(article.body[0].title, /Состояние/);
});

test("excludes drafts, private, scheduled and hidden-section records from details, lists and search", async () => {
  const hidden = await database.section.create({
    data: { slug: "hidden-fixtures", title: "hidden-fixture-marker", description: "", artwork: "/art/travel.svg" },
  });
  const visible = await database.section.findUniqueOrThrow({ where: { slug: "travel" } });
  await database.publication.createMany({
    data: ([
      { slug: "draft-fixture", status: "DRAFT", visibility: "PUBLIC", publishedAt: past },
      { slug: "private-fixture", status: "PUBLISHED", visibility: "PRIVATE", publishedAt: past },
      { slug: "scheduled-fixture", status: "PUBLISHED", visibility: "PUBLIC", publishedAt: new Date(Date.now() + 86_400_000) },
      { slug: "hidden-section-fixture", status: "PUBLISHED", visibility: "PUBLIC", publishedAt: past, sectionId: hidden.id },
    ] as const).map((data) => ({ ...commonPost, sectionId: visible.id, ...data })),
  });

  assert.equal(await catalog.getSection(hidden.slug), null);
  assert.ok((await catalog.getSections()).every(({ slug }) => slug !== hidden.slug));
  assert.equal((await catalog.getPosts()).length, 4);
  assert.deepEqual(await catalog.getPosts(hidden.slug), []);
  assert.deepEqual(await catalog.searchPosts("private-fixture-marker"), []);
  assert.deepEqual(await catalog.searchPosts("hidden-fixture-marker"), []);
  for (const slug of ["draft-fixture", "private-fixture", "scheduled-fixture", "hidden-section-fixture"]) {
    assert.equal(await catalog.getPost(slug), null);
  }
});

test("filters by section, searches section titles and body, and handles absent slugs", async () => {
  assert.deepEqual((await catalog.getPosts("robots")).map(({ slug }) => slug), ["robot-fix"]);
  assert.deepEqual((await catalog.searchPosts("ПОЛЕТ квадрокоптера")).map(({ slug }) => slug), ["fpv-build"]);
  assert.deepEqual((await catalog.searchPosts("Роботов телеметрии")).map(({ slug }) => slug), ["robot-fix"]);
  assert.deepEqual(await catalog.searchPosts("…"), []);
  assert.deepEqual(await catalog.getPosts("missing"), []);
  assert.equal(await catalog.getSection("missing"), null);
  assert.equal(await catalog.getPost("missing"), null);
});

test("changes to publication and section visibility take effect on the next catalog read", async () => {
  const section = await database.section.create({
    data: { slug: "live-section", title: "Новый раздел", description: "", artwork: "/art/ai.svg" },
  });
  const post = await database.publication.create({
    data: { ...commonPost, slug: "live-post", sectionId: section.id },
  });

  assert.equal(await catalog.getPost(post.slug), null);
  await database.section.update({ where: { id: section.id }, data: { visibility: "PUBLIC" } });
  await database.publication.update({
    where: { id: post.id },
    data: { status: "PUBLISHED", visibility: "PUBLIC", publishedAt: past },
  });
  assert.equal((await catalog.getSection(section.slug))?.slug, section.slug);
  assert.equal((await catalog.getPost(post.slug))?.slug, post.slug);
  await database.section.update({ where: { id: section.id }, data: { visibility: "HIDDEN" } });
  assert.equal(await catalog.getPost(post.slug), null);
});

test("concurrent reseeding preserves edited content, slug, UUID and visibility without duplicates", async () => {
  const section = await database.section.update({ where: { slug: "travel" }, data: { title: "Обновлённый раздел" } });
  const post = await database.publication.update({
    where: { slug: "robot-fix" },
    data: { slug: "updated-robot-fix", title: "Обновлённая публикация", visibility: "PRIVATE" },
  });
  const counts = [await database.section.count(), await database.publication.count()];

  await Promise.all([seedDemoData(database), seedDemoData(database)]);

  assert.deepEqual([await database.section.count(), await database.publication.count()], counts);
  assert.equal((await database.section.findUniqueOrThrow({ where: { id: section.id } })).title, section.title);
  const updated = await database.publication.findUniqueOrThrow({ where: { id: post.id } });
  assert.equal(updated.slug, post.slug);
  assert.equal(updated.title, post.title);
  assert.equal(updated.visibility, "PRIVATE");
  assert.equal(await database.publication.findUnique({ where: { slug: "robot-fix" } }), null);
});

test("search skips invalid public documents and direct reads return null without logging content", async (t) => {
  const section = await database.section.findUniqueOrThrow({ where: { slug: "travel" } });
  const fixtures = [
    { slug: "malformed-article", content: { type: "doc", content: [null] }, version: 1, issue: "invalid_structure" },
    { slug: "unsupported-article", content: { type: "doc", content: [{ type: "image", attrs: { src: "do-not-log-this" } }] }, version: 1, issue: "unsupported_node" },
    { slug: "future-article", content: commonPost.content, version: 999, issue: "unsupported_version" },
  ] satisfies { slug: string; content: Prisma.InputJsonValue; version: number; issue: string }[];

  const invalidPublicPosts = await database.publication.createManyAndReturn({
    data: fixtures.map(({ slug, content, version }) => ({
      ...commonPost, sectionId: section.id, title: "Тестовое снаряжение",
      slug, content, contentVersion: version, status: "PUBLISHED", visibility: "PUBLIC", publishedAt: past,
    })),
    select: { id: true, slug: true },
  });

  await database.publication.create({
    data: {
      ...commonPost, sectionId: section.id, slug: "private-invalid-document", title: "Секретное снаряжение",
      contentVersion: 999, status: "PUBLISHED", visibility: "PRIVATE", publishedAt: past,
    },
  });

  const warning = t.mock.method(console, "warn", () => {});
  assert.deepEqual((await catalog.searchPosts("снаряжение")).map(({ slug }) => slug), ["mountain-route"]);
  for (const { slug } of invalidPublicPosts) assert.equal(await catalog.getPost(slug), null);
  assert.equal(await catalog.getPost("private-invalid-document"), null);

  const expected = fixtures.map(({ slug, issue }) => ({
    publicationId: invalidPublicPosts.find((post) => post.slug === slug)?.id,
    issue,
  }));
  assert.equal(warning.mock.callCount(), expected.length * 2);
  assert.deepEqual(
    warning.mock.calls.map(({ arguments: args }) => args).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    [...expected, ...expected].map((fields) => ["[public-catalog] Article document rejected", fields])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
});

test("legacy empty lists and older attributes stay readable without rewriting stored content", async () => {
  const section = await database.section.findUniqueOrThrow({ where: { slug: "travel" } });
  for (const [suffix, content] of [
    ["empty-list", { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Legacy preservation marker" }] }, { type: "bulletList", content: [] }] }],
    ["metadata", { type: "doc", content: [{ type: "paragraph", attrs: { legacyMetadata: "retain" }, content: [{ type: "text", text: "Legacy preservation marker" }] }] }],
  ] as const) {
    const stored = await database.publication.create({ data: {
      ...commonPost, sectionId: section.id, slug: "legacy-read-" + suffix,
      content: JSON.parse(JSON.stringify(content)), contentVersion: 1,
      status: "PUBLISHED", visibility: "PUBLIC", publishedAt: past,
    } });
    const post = await catalog.getPost(stored.slug);
    assert.ok(post);
    assert.match(JSON.stringify(post.body), /Legacy preservation marker/);
    if (suffix === "metadata") assert.equal(post.document, undefined);
    else assert.ok(post.document);
    assert.deepEqual((await database.publication.findUniqueOrThrow({ where: { id: stored.id } })).content, content);
  }
  assert.equal((await catalog.searchPosts("Legacy preservation marker")).length, 2);
});
