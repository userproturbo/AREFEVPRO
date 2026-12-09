import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import type { Editor, JSONContent } from "@tiptap/core";
import type { PrismaClient } from "../src/generated/prisma/client";
import { engineeringMarkdown } from "./fixtures/engineering-markdown";

function editorDocument(page: Page) {
  return page.locator(".tiptap-document").evaluate((element) =>
    (element as HTMLElement & { editor: Editor }).editor.getJSON());
}
function selectNode(page: Page, type: string) {
  return page.locator(".tiptap-document").evaluate((element, nodeType) => {
    const editor = (element as HTMLElement & { editor: Editor }).editor;
    let position: number | undefined;
    editor.state.doc.descendants((node, at) => { if (node.type.name === nodeType && position === undefined) position = at; });
    if (position === undefined) throw Error("Node missing: " + nodeType);
    editor.commands.setNodeSelection(position);
  }, type);
}
function specialContent(document: JSONContent) {
  return document.content?.filter((node) => ["mathBlock", "informationBlock", "diagramBlock", "interactiveBlock"].includes(node.type ?? ""));
}
async function addBlock(page: Page, name: string) {
  const menu = page.locator(".editor-add-menu");
  if (!await menu.evaluate((element) => (element as HTMLDetailsElement).open)) await menu.locator("summary").click();
  await menu.getByRole("button", { name, exact: true }).click();
}

export async function checkEditorInBrowser({ base, cookie, database }: {
  base: string; cookie: string; database: PrismaClient;
}) {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined),
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const separator = cookie.indexOf("=");
  await context.addCookies([{
    name: cookie.slice(0, separator), value: cookie.slice(separator + 1),
    url: base, secure: cookie.startsWith("__Secure-"), httpOnly: true, sameSite: "Lax",
  }]);
  await context.route("**/*", (route) =>
    route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(15000);

  try {
    await page.goto(base + "/admin/posts/new");
    assert.equal(new URL(page.url()).pathname, "/admin/posts/new", "Owner session must reach the editor");
    await page.locator(".tiptap-document").waitFor();
    assert.match(await page.locator(".admin-build-info").textContent() ?? "", new RegExp((await readFile(".next/BUILD_ID", "utf8")).trim()));
    const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
    await page.locator('[name="title"]').fill("Регрессия инженерного редактора");
    await page.locator('[name="slug"]').fill("editor-regression");
    await page.locator('[name="summary"]').fill("Сохранность кода, ссылок, формул и специальных блоков.");
    await page.locator('[name="sectionId"]').selectOption(section.id);
    await page.locator('[name="coverAlt"]').fill("Демонстрационная горная обложка");
    await page.getByText("Импорт Markdown", { exact: true }).click();
    await page.getByLabel("Исходный Markdown", { exact: true }).fill(engineeringMarkdown);
    await page.getByRole("button", { name: "Импортировать в позицию курсора" }).click();
    let json = await editorDocument(page);
    const originalCode = json.content!.find((node) => node.type === "codeBlock")!;
    assert.equal((originalCode.content![0] as { text: string }).text, "int main() {\n    return 0;\n}");
    assert.equal(originalCode.attrs?.language, "cpp");

    for (const [type, name] of [
      ["mathBlock", "Математическая формула"], ["informationBlock", "Информационная карточка"],
      ["diagramBlock", "Диаграмма"], ["interactiveBlock", "Интерактивная демонстрация робота"],
    ]) {
      await selectNode(page, "codeBlock");
      await addBlock(page, name);
      json = await editorDocument(page);
      assert.deepEqual(json.content!.find((node) => node.type === "codeBlock"), originalCode, type + " replaced code");
    }

    const math = page.locator('[data-node-type="mathBlock"]');
    await math.locator("summary").first().click();
    await math.getByLabel("Исходный текст", { exact: true }).fill("E = mc^2");
    await math.getByLabel("Подпись", { exact: true }).fill("Энергия");
    const specialBefore = specialContent(await editorDocument(page));
    const input = math.getByLabel("Исходный текст", { exact: true });
    await input.evaluate((element) => { element.setAttribute("data-regression-identity", "original-math-input"); });
    await input.focus();
    await page.getByRole("button", { name: "Блок кода", exact: true }).click();
    assert.equal(await input.inputValue(), "E = mc^2");
    assert.equal(await input.getAttribute("data-regression-identity"), "original-math-input");
    assert.deepEqual(specialContent(await editorDocument(page)), specialBefore);

    const codes = page.locator('[data-node-type="codeBlock"]');
    const secondCode = codes.nth(1);
    await secondCode.locator("summary").click();
    await secondCode.getByLabel("Язык кода", { exact: true }).selectOption("cpp");
    await secondCode.getByLabel("Имя файла", { exact: true }).fill("correction.cpp");
    await page.locator(".tiptap-document").evaluate((element) => {
      const editor = (element as HTMLElement & { editor: Editor }).editor;
      let codeCount = 0;
      editor.state.doc.descendants((node, at) => {
        if (node.type.name === "codeBlock" && ++codeCount === 2) editor.commands.setTextSelection(at + 1);
      });
      editor.view.focus();
    });
    await page.keyboard.insertText("void correct() {\n    motors.forward();\n}");
    const beforeUndo = await editorDocument(page);
    assert.equal(beforeUndo.content!.filter((node) => node.type === "codeBlock")[1].content?.map((node) => (node as { text?: string }).text).join(""),
      "void correct() {\n    motors.forward();\n}", "Editing must retain every code line and indentation");
    await page.getByRole("button", { name: "Отменить", exact: true }).click();
    await page.getByRole("button", { name: "Повторить", exact: true }).click();
    assert.deepEqual(await editorDocument(page), beforeUndo);
    assert.deepEqual(specialContent(await editorDocument(page)), specialBefore);

    // Link editing must preserve a stored text selection while the dialog owns focus.
    const selection = await page.locator(".tiptap-document").evaluate((element) => {
      const editor = (element as HTMLElement & { editor: Editor }).editor;
      let from = 0;
      editor.state.doc.descendants((node, position) => {
        if (node.isText && node.text === "Описание алгоритма") from = position;
      });
      editor.commands.setTextSelection({ from, to: from + "Описание".length });
      editor.view.focus();
      return editor.state.selection.toJSON();
    });
    await page.getByRole("button", { name: "Ссылка", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("URL", { exact: true }).fill("javascript:alert(1)");
    await dialog.getByRole("button", { name: "Вставить ссылку" }).click();
    await dialog.getByRole("alert").waitFor();
    await dialog.getByLabel("URL", { exact: true }).fill("https://example.test/guide");
    await dialog.getByRole("button", { name: "Отмена", exact: true }).click();
    assert.deepEqual(await page.locator(".tiptap-document").evaluate((element) =>
      (element as HTMLElement & { editor: Editor }).editor.state.selection.toJSON()), selection);

    await page.locator(".tiptap-document").press("ControlOrMeta+k");
    await dialog.getByLabel("URL", { exact: true }).fill("https://example.test/guide");
    await dialog.getByLabel("Открывать в новой вкладке", { exact: true }).uncheck();
    await dialog.getByRole("button", { name: "Вставить ссылку" }).click();
    assert.equal(await page.locator('.tiptap-document a[href="https://example.test/guide"]').textContent(), "Описание");

    await page.locator(".tiptap-document").evaluate((element) => {
      const editor = (element as HTMLElement & { editor: Editor }).editor;
      editor.commands.focus("end");
    });
    await page.getByRole("button", { name: "Ссылка", exact: true }).click();
    await dialog.getByLabel("Отображаемый текст", { exact: true }).fill("Справочник");
    await dialog.getByLabel("URL", { exact: true }).fill("https://example.test/reference");
    await dialog.getByLabel("Открывать в новой вкладке", { exact: true }).check();
    await dialog.getByRole("button", { name: "Вставить ссылку" }).click();

    json = await editorDocument(page);
    assert.equal(json.content!.filter((node) => node.type === "codeBlock").length, 2);
    assert.deepEqual(specialContent(json), specialBefore);
    await page.getByRole("button", { name: "Сохранить черновик", exact: true }).click();
    await page.waitForURL(/result=draft/);
    const editUrl = page.url().split("?")[0];
    const record = await database.publication.findUniqueOrThrow({ where: { slug: "editor-regression" } });
    assert.deepEqual(record.content, json);
    await database.publication.update({ where: { id: record.id }, data: { isDemo: true } });

    await page.reload();
    await page.locator(".tiptap-document").waitFor();
    assert.deepEqual(await editorDocument(page), json);
    await page.locator('.tiptap-document a[href="https://example.test/guide"]').click();
    await page.getByRole("button", { name: "Ссылка", exact: true }).click();
    assert.equal(await dialog.getByLabel("URL", { exact: true }).inputValue(), "https://example.test/guide");
    await dialog.getByLabel("URL", { exact: true }).fill("https://example.test/updated");
    await dialog.getByRole("button", { name: "Сохранить ссылку" }).click();
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
    await page.reload();
    await page.locator('.tiptap-document a[href="https://example.test/updated"]').waitFor();
    await page.locator('.tiptap-document a[href="https://example.test/updated"]').click();
    await page.locator(".tiptap-document").press("ControlOrMeta+k");
    await dialog.getByRole("button", { name: "Удалить ссылку" }).click();
    assert.equal(await page.locator('.tiptap-document a[href="https://example.test/updated"]').count(), 0);
    assert.match(await page.locator(".tiptap-document").textContent() ?? "", /Описание алгоритма/);
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();

    const saved = await database.publication.findUniqueOrThrow({ where: { id: record.id } });
    const stale = await context.newPage();
    await stale.goto(editUrl);
    await stale.locator(".tiptap-document").waitFor();
    await page.locator('[name="summary"]').fill("Автосохранение сохранило исправленный черновик.");
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
    // Wait for this specific revision, since the previous status can still be visible.
    await page.waitForFunction(() => !document.body.textContent?.includes("Есть несохранённые изменения."));
    const updated = await database.publication.findUniqueOrThrow({ where: { id: record.id } });
    assert.ok(updated.revision > saved.revision);
    await stale.locator('[name="summary"]').fill("Устаревшая параллельная правка");
    await stale.getByText(/Запись изменилась в другой вкладке/).waitFor();
    assert.equal((await database.publication.findUniqueOrThrow({ where: { id: record.id } })).summary, updated.summary);
    await stale.close({ runBeforeUnload: false });

    for (const width of [375, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(editUrl);
      await page.locator(".tiptap-document").waitFor();
      const overflow = await page.evaluate(() => [...document.querySelectorAll("*")].filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width && rect.right > innerWidth + 1;
      }).slice(0, 25).map((element) => ({ tag: element.tagName, class: element.className, width: element.getBoundingClientRect().width })));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow at " + width + " " + JSON.stringify(overflow));
      const box = await page.locator(".dashboard-body").boundingBox();
      assert.ok(box);
      if (width >= 1024) {
        const sidebar = await page.locator(".admin-sidebar").boundingBox();
        assert.ok(sidebar && sidebar.x + sidebar.width < box.x, "Desktop navigation stays left of editor");
        await page.getByRole("button", { name: "Свернуть меню", exact: true }).click();
        await page.getByRole("button", { name: "Развернуть меню", exact: true }).waitFor();
        const collapsed = await page.locator(".dashboard-body").boundingBox();
        assert.ok(collapsed && collapsed.width > box.width, "Collapsing navigation releases editor width");
        await page.reload();
        await page.getByRole("button", { name: "Развернуть меню", exact: true }).click();
      } else {
        assert.ok(Math.abs(box.x + box.width / 2 - width / 2) <= 2, "Mobile editor centered at " + width);
        await page.locator(".cms-mobile-navigation > summary").click();
        assert.ok(await page.locator(".cms-mobile-navigation").getByRole("link", { name: "Публикации", exact: true }).isVisible());
        await page.locator(".cms-mobile-navigation > summary").click();
      }
      await page.locator(".editor-tools").evaluate((element) => window.scrollTo(0, window.scrollY + element.getBoundingClientRect().top + 80));
      const toolbar = await page.locator(".editor-tools").boundingBox();
      assert.ok(toolbar && toolbar.y >= 0 && toolbar.y <= 10, "Toolbar is not sticky at " + width);
      if (process.env.BROWSER_SCREENSHOT_DIR && [390, 1440].includes(width)) {
        await mkdir(process.env.BROWSER_SCREENSHOT_DIR, { recursive: true });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "editor-polished-" + width + ".png"), fullPage: true });
      }
    }

    await page.getByRole("link", { name: "Предпросмотр", exact: true }).click();
    await page.locator(".code-block").first().waitFor();
    assert.equal(await page.locator(".code-block").count(), 2);
    assert.match(await page.locator(".code-block").first().textContent() ?? "", /int main/);
    assert.match(await page.locator(".code-block").nth(1).textContent() ?? "", /correction.cpp/);
    assert.equal(await page.locator(".code-block .shiki code").nth(1).textContent(), "void correct() {\n    motors.forward();\n}");
    assert.ok(await page.locator(".shiki .line span").count() > 0);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
    await page.locator(".code-block").first().getByRole("button").click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "int main() {\n    return 0;\n}");
    await page.locator(".diagram-block svg text").first().waitFor();
    await page.locator(".katex").waitFor();
    assert.equal(await page.getByRole("slider").count(), 1);
    assert.equal(await page.locator('a[href="https://example.test/reference"]').getAttribute("target"), "_blank");

    await page.goto(editUrl);
    page.once("dialog", (confirmation) => confirmation.accept());
    await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await page.waitForURL(/result=published/);
    await page.goto(base + "/posts/editor-regression");
    await page.locator(".code-block").first().waitFor();
    assert.equal(await page.locator(".code-block").count(), 2);
    assert.equal(await page.locator(".information-block").count(), 1);
    assert.equal(await page.locator(".math-block").count(), 1);
    await page.locator(".diagram-block svg text").first().waitFor();
    assert.equal(await page.getByRole("slider").count(), 1);
    assert.equal(await page.locator(".admin-build-info").count(), 0);
    assert.equal(await page.locator('a[href="https://example.test/reference"]').getAttribute("target"), "_blank");
    if (process.env.BROWSER_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.BROWSER_SCREENSHOT_DIR, "article-regression-1920.png"), fullPage: true });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
