import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import type { Editor, JSONContent } from "@tiptap/core";
import type { PrismaClient } from "../src/generated/prisma/client";
import { blockRegistry } from "../src/content/editor/blocks";
const initial: JSONContent = { type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "Технологический портал", marks: [{ type: "bold" }] }] },
  { type: "codeBlock", attrs: { language: "cpp", filename: "balance.cpp", lineNumbers: false, version: 1 }, content: [{ type: "text", text: "int main() {\n    return 0;\n}" }] },
  ...Object.entries(blockRegistry).filter(([type]) => type !== "imageBlock").map(([type, definition]) => ({ type, attrs: definition.defaults })),
  { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Инженерный список" }] }] }] },
  { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { align: "right", colwidth: [180] }, content: [{ type: "paragraph", content: [{ type: "text", text: "Параметр" }] }] }] }] },
] };
function json(page: Page): Promise<JSONContent> { return page.locator(".tiptap-document").evaluate(el => (el as HTMLElement & { editor: Editor }).editor.getJSON()); }
function select(page: Page, index: number) { return page.locator(".tiptap-document").evaluate((el, i) => {
  const editor = (el as HTMLElement & { editor: Editor }).editor;
  let position = 0;
  for (let n = 0; n < i; n++) position += editor.state.doc.child(n).nodeSize;
  editor.commands.setNodeSelection(position); editor.view.focus();
}, index); }
export async function checkEditorUXInBrowser({ base, cookie, database }: { base: string; cookie: string; database: PrismaClient }) {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined), headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addCookies([{ name: cookie.split("=")[0], value: cookie.slice(cookie.indexOf("=") + 1), url: base }]);
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  try {
    const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
    const created = await context.request.post(base + "/api/admin/content", { headers: { origin: base }, data: {
      action: "create-post", contentVersion: 2, title: "Проверка удобства редактора", slug: "editor-ux-regression", summary: "Изолированный технический черновик",
      sectionId: section.id, coverSrc: "/art/robot-cover.webp", coverAlt: "Демонстрационная обложка робота", visibility: "PRIVATE", content: initial,
    } });
    assert.equal(created.status(), 200); const { id } = await created.json();
    const editUrl = base + "/admin/posts/" + id;
    await page.goto(editUrl); await page.locator(".tiptap-document").waitFor();
    const original = await json(page);
    // Every logical node travels intact; neighbouring JSON, parameters and history are exact.
    for (let index = 0; index < original.content!.length; index++) {
      await select(page, index);
      assert.equal(await page.getByRole("button", { name: "Переместить выше", exact: true }).isDisabled(), index === 0);
      assert.equal(await page.getByRole("button", { name: "Переместить ниже", exact: true }).isDisabled(), index === original.content!.length - 1);
      const direction = index === 0 ? 1 : -1;
      await page.getByRole("button", { name: direction === 1 ? "Переместить ниже" : "Переместить выше", exact: true }).click();
      const expected = structuredClone(original);
      [expected.content![index], expected.content![index + direction]] = [expected.content![index + direction], expected.content![index]];
      assert.deepEqual(await json(page), expected);
      await page.getByRole("button", { name: "Отменить", exact: true }).click(); assert.deepEqual(await json(page), original);
      await page.getByRole("button", { name: "Повторить", exact: true }).click(); assert.deepEqual(await json(page), expected);
      await page.getByRole("button", { name: "Отменить", exact: true }).click();
    }
    // Gap controls cover start, special/special boundary and end. Cursor is in the new text.
    for (const index of [0, 3, original.content!.length]) {
      await page.locator(".editor-block-gap button").nth(index).click();
      await page.locator(".editor-add-menu").getByRole("button", { name: "Текст", exact: true }).click();
      const inserted = await json(page); const expected = structuredClone(original); expected.content!.splice(index, 0, { type: "paragraph" });
      assert.deepEqual(inserted, expected);
      assert.equal(await page.locator(".tiptap-document").evaluate(el => (el as HTMLElement & { editor: Editor }).editor.state.selection.$from.parent.type.name), "paragraph");
      await page.getByRole("button", { name: "Отменить", exact: true }).click(); assert.deepEqual(await json(page), original);
      await page.getByRole("button", { name: "Повторить", exact: true }).click(); assert.deepEqual(await json(page), inserted);
      await page.keyboard.insertText("Новый текст");
      assert.equal((await json(page)).content![index].content?.[0].text, "Новый текст");
      await page.getByRole("button", { name: "Отменить", exact: true }).click();
      // ProseMirror may group immediate typing with the adjacent paragraph insertion.
      if (JSON.stringify(await json(page)) !== JSON.stringify(original)) await page.getByRole("button", { name: "Отменить", exact: true }).click();
      assert.deepEqual(await json(page), original);
    }
    await select(page, 2);
    await page.getByRole("button", { name: "Удалить выбранный блок", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Оставить блок" }).click(); assert.deepEqual(await json(page), original);
    await page.locator(".tiptap-document").press("Delete");
    await page.getByRole("dialog").getByRole("button", { name: "Удалить блок", exact: true }).click();
    assert.equal((await json(page)).content!.length, original.content!.length - 1);
    await page.getByRole("button", { name: "Отменить удаление", exact: true }).click(); assert.deepEqual(await json(page), original);
    await page.getByRole("button", { name: "Переместить выше", exact: true }).focus();
    await page.getByRole("tooltip").filter({ hasText: "Переместить выше" }).waitFor();
    await page.keyboard.press("Escape"); assert.equal(await page.getByRole("tooltip").count(), 0);
    await select(page, 0); await page.locator(".tiptap-document").evaluate(el => (el as HTMLElement & { editor: Editor }).editor.commands.setTextSelection(1));
    await page.getByRole("button", { name: "Жирный", exact: true }).hover();
    await page.getByRole("tooltip").filter({ hasText: "Ctrl/⌘ + B" }).waitFor();
    await page.mouse.move(0, 0);
    const summary = page.locator(".editor-add-menu summary"); await summary.focus(); await page.keyboard.press("ArrowDown");
    assert.equal(await page.locator(".editor-add-menu").getAttribute("open"), "");
    await page.locator(".editor-add-menu button:focus").waitFor(); await page.keyboard.press("Escape");
    assert.equal(await summary.evaluate(el => el === document.activeElement), true);
    // A held save must serialize subsequent moves with the acknowledged revision.
    await page.getByRole("button", { name: "Сохранить черновик", exact: true }).click(); await page.waitForURL(/result=draft/);
    let release!: () => void; let started!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; }); const start = new Promise<void>(resolve => { started = resolve; });
    const revisions: number[] = []; let active = 0; let maxActive = 0;
    await page.route("**/api/admin/content", async route => {
      const input = route.request().postDataJSON(); if (!input.autosave) return route.continue();
      active++; maxActive = Math.max(active, maxActive); revisions.push(input.revision);
      const response = await route.fetch(); if (revisions.length === 1) { started(); await gate; }
      await route.fulfill({ response }); active--;
    });
    await select(page, 1); await page.getByRole("button", { name: "Переместить ниже", exact: true }).click(); await start;
    await page.getByRole("button", { name: "Переместить ниже", exact: true }).click();
    await page.getByRole("button", { name: "Переместить ниже", exact: true }).click(); const latest = await json(page);
    await page.waitForTimeout(3100); assert.equal(revisions.length, 1); release();
    await page.waitForFunction(() => !document.querySelector(".cms-form")?.textContent?.includes("Есть несохранённые изменения."));
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
    assert.equal(maxActive, 1); assert.equal(revisions.length, 2); assert.equal(revisions[1], revisions[0] + 1);
    assert.deepEqual((await database.publication.findUniqueOrThrow({ where: { id } })).content, latest);
    await page.unroute("**/api/admin/content"); await page.reload(); await page.locator(".tiptap-document").waitFor(); assert.deepEqual(await json(page), latest);
    if (process.env.BROWSER_SCREENSHOT_DIR) {
      await mkdir(process.env.BROWSER_SCREENSHOT_DIR, { recursive: true });
      await select(page, 2); await page.locator(".editor-tools").scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "block-controls-1440.png") });
      await page.getByRole("button", { name: "Добавить блок после текущего", exact: true }).click();
      await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "block-menu-1440.png") }); await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Свернуть меню", exact: true }).click();
      await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "navigation-collapsed-1440.png") });
      await page.getByRole("button", { name: "Развернуть меню", exact: true }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator(".editor-tools").evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 8));
      await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "block-controls-390.png") });
      await page.getByRole("button", { name: "Добавить блок после текущего", exact: true }).click();
      await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "block-menu-390.png") }); await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
    await page.getByRole("link", { name: "Предпросмотр", exact: true }).click();
    const previewOrder = await page.locator(".article-body.advanced-document").evaluate(el => [...el.children].map(node => node.tagName.toLowerCase()));
    assert.ok(previewOrder.length > 0);
    // The server-rendered article preserves the same top-level sequence.
    const expectedTags: Record<string, string> = { paragraph: "p", codeBlock: "figure", informationBlock: "aside", diagramBlock: "figure", mathBlock: "figure", interactiveBlock: "section", bulletList: "ul", table: "div" };
    assert.deepEqual(previewOrder, latest.content!.map(node => expectedTags[node.type!]));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

export async function checkNestedTableDeletionInBrowser({ base, cookie, database }: { base: string; cookie: string; database: PrismaClient }) {
  const { articleSchema } = await import("../src/content/editor/extensions");
  const schema = articleSchema();
  const p = (text: string): JSONContent => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text, marks: [{ type: "bold" }] }] } : {}) });
  const table: JSONContent = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colwidth: [180], align: "right" }, content: [p("Cell to delete")] }] }] };
  const quote = (content: JSONContent[]): JSONContent => ({ type: "blockquote", content });
  const list = (content: JSONContent[]): JSONContent => ({ type: "orderedList", attrs: { start: 5 }, content: [{ type: "listItem", content }] });
  const outer = (content: JSONContent[]): JSONContent => ({ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colwidth: [240], align: "center" }, content }] }] });
  const code: JSONContent = { type: "codeBlock", attrs: { language: "cpp", filename: "keep.cpp", lineNumbers: false, version: 1 }, content: [{ type: "text", text: "int keep = 1;" }] };
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined), headless: true });
  const context = await browser.newContext();
  await context.addCookies([{ name: cookie.split("=")[0], value: cookie.slice(cookie.indexOf("=") + 1), url: base }]);
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  const errors: string[] = [];page.on("pageerror", error => errors.push(error.message));
  try {
    const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
    const cases = [
      [quote([p("Before"), code, table, p("After")]), quote([p("Before"), code, p("After")])],
      [quote([table]), quote([p("")])],
      [list([p("Before"), code, table, p("After")]), list([p("Before"), code, p("After")])],
      [outer([p("Before"), code, table, p("After")]), outer([p("Before"), code, p("After")])],
      [outer([table]), outer([p("")])],
      [table, p("")],
    ];
    for (const [index, [before, after]] of cases.entries()) {
      const content = { type: "doc", content: [before] };
      const expected = JSON.parse(JSON.stringify(schema.nodeFromJSON({ type: "doc", content: [after] }).toJSON()));
      const created = await context.request.post(base + "/api/admin/content", { headers: { origin: base }, data: {
        action: "create-post", contentVersion: 2, title: "Nested table regression " + index, slug: "nested-table-regression-" + index,
        summary: "Isolated table deletion regression", sectionId: section.id, coverSrc: "/art/robot-cover.webp", coverAlt: "Fixture robot", visibility: "PRIVATE", content,
      } });
      assert.equal(created.status(), 200); const { id } = await created.json();
      await page.goto(base + "/admin/posts/" + id); await page.locator(".tiptap-document").waitFor();
      const original = await json(page);
      await page.locator(".tiptap-document").evaluate(el => {
        const editor = (el as HTMLElement & { editor: Editor }).editor;
        let at = -1; editor.state.doc.descendants((node, pos) => { if (node.isText && node.text === "Cell to delete") at = pos; });
        if (at < 0) throw Error("Missing fixture cell");
        editor.commands.setTextSelection(at); editor.view.focus();
      });
      await page.getByRole("button", { name: "Удалить таблицу", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Оставить блок" }).click(); assert.deepEqual(await json(page), original);
      await page.getByRole("button", { name: "Удалить таблицу", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Удалить блок", exact: true }).click();
      assert.deepEqual(await json(page), expected, "Only the selected table is deleted in case " + index);
      await page.getByRole("button", { name: "Отменить", exact: true }).click(); assert.deepEqual(await json(page), original);
      await page.getByRole("button", { name: "Повторить", exact: true }).click(); assert.deepEqual(await json(page), expected);
      await page.getByRole("button", { name: "Сохранить черновик", exact: true }).click(); await page.waitForURL(/result=draft/);
      assert.deepEqual((await database.publication.findUniqueOrThrow({ where: { id } })).content, expected);
      await page.reload(); await page.locator(".tiptap-document").waitFor(); assert.deepEqual(await json(page), expected);
      await page.getByRole("link", { name: "Предпросмотр", exact: true }).click();
      const article = page.locator(".article-body.advanced-document"); await article.waitFor();
      assert.ok(!(await article.textContent())?.includes("Cell to delete"));
      if ([0, 2, 3].includes(index)) {
        assert.match(await article.textContent() ?? "", /Before/); assert.match(await article.textContent() ?? "", /After/);
        assert.equal(await article.locator(".code-block code").textContent(), "int keep = 1;");
      }
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
