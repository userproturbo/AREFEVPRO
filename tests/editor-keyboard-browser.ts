import assert from "node:assert/strict";
import { chromium, type Page } from "playwright-core";
import type { NodeSelection } from "@tiptap/pm/state";
import type { Editor, JSONContent } from "@tiptap/core";
import type { PrismaClient } from "../src/generated/prisma/client";
import { articleSchema } from "../src/content/editor/extensions";
import { blockTitles } from "../src/content/editor/block-operations";
import { blockRegistry } from "../src/content/editor/blocks";
function json(page: Page) { return page.locator(".tiptap-document").evaluate(el => (el as HTMLElement & { editor: Editor }).editor.getJSON()); }
export async function checkKeyboardDeletion({ base, cookie, database }: { base: string; cookie: string; database: PrismaClient }) {
  const schema = articleSchema();
  const p = (text: string): JSONContent => ({ type: "paragraph", content: [{ type: "text", text, marks: [{ type: "bold" }] }] });
  const table: JSONContent = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { align: "right", colwidth: [180] }, content: [p("Cell")] }] }] };
  const targets: JSONContent[] = [table, { type: "codeBlock", attrs: { language: "cpp", filename: "selected.cpp", lineNumbers: false }, content: [{ type: "text", text: "int selected = 1;" }] }, ...Object.entries(blockRegistry).filter(([type]) => type !== "imageBlock").map(([type, definition]) => ({ type, attrs: definition.defaults }))];
  const wrap = (children: JSONContent[], index: number): JSONContent => index % 3 === 0 ? { type: "blockquote", content: children } : index % 3 === 1 ? { type: "orderedList", attrs: { start: 5 }, content: [{ type: "listItem", content: children }] } : { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { align: "center", colwidth: [240] }, content: children }] }] };
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined), headless: true });
  const context = await browser.newContext();
  await context.addCookies([{ name: cookie.split("=")[0], value: cookie.slice(cookie.indexOf("=") + 1), url: base }]);
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  try {
    const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
    for (const key of ["Delete", "Backspace"]) for (const [index, target] of targets.entries()) {
      const content = { type: "doc", content: [wrap([p("Before"), target, p("After")], index)] };
      const expected = JSON.parse(JSON.stringify(schema.nodeFromJSON({ type: "doc", content: [wrap([p("Before"), p("After")], index)] }).toJSON()));
      const create = await context.request.post(base + "/api/admin/content", { headers: { origin: base }, data: { action: "create-post", contentVersion: 2, content, title: "Keyboard deletion fixture", slug: "keyboard-" + key.toLowerCase() + "-" + index, summary: "Isolated regression", sectionId: section.id, coverSrc: "/art/robot-cover.webp", coverAlt: "Fixture robot", visibility: "PRIVATE" } });
      assert.equal(create.status(), 200); const { id } = await create.json();
      await page.goto(base + "/admin/posts/" + id); await page.locator(".tiptap-document").waitFor(); const original = await json(page);
      const press = () => page.locator(".tiptap-document").evaluate((el, input) => {
        const editor = (el as HTMLElement & { editor: Editor }).editor; let at = -1;
        editor.state.doc.descendants((node, position) => { if (node.type.name === input.type) at = position; });
        editor.view.focus();
        editor.view.updateState(editor.state.reconfigure({ plugins: editor.state.plugins.filter(plugin => !(plugin as unknown as { key: string }).key.startsWith("selectingCells")) }));
        let textblock = 0; editor.state.doc.descendants((node, pos) => { if (node.isTextblock) textblock = pos; });
        editor.commands.setNodeSelection(textblock);
        const NodeSelectionClass = editor.state.selection.constructor as typeof NodeSelection;
        // tableEditing normally normalizes table/cell node selection. Exercise the exact
        // NodeSelection input explicitly, without running appendTransaction normalization.
        editor.view.updateState(editor.state.apply(editor.state.tr.setSelection(NodeSelectionClass.create(editor.state.doc, at))));
        if (!(editor.state.selection instanceof NodeSelectionClass)) throw Error("Fixture must retain NodeSelection");
        editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: input.key, code: input.key, bubbles: true, cancelable: true }));
      }, { type: target.type!, key });
      await press();
      const dialog = page.getByRole("dialog");
      assert.ok((await dialog.textContent())?.includes("«" + blockTitles[target.type!] + "»"), "Confirmation names the actual selected node");
      await dialog.getByRole("button", { name: "Оставить блок" }).click(); assert.deepEqual(await json(page), original);
      await press();
      if (key === "Delete" && index === 0) {
        await page.locator(".tiptap-document").evaluate(el => { const editor = (el as HTMLElement & { editor: Editor }).editor; editor.commands.insertContentAt(editor.state.doc.content.size, { type: "paragraph", content: [{ type: "text", text: "Newer edit" }] }); });
        const changed = await json(page); await dialog.getByRole("button", { name: "Удалить блок", exact: true }).click();
        await page.getByText("Документ изменился. Выберите блок заново.", { exact: true }).waitFor(); assert.deepEqual(await json(page), changed);
        await page.getByRole("button", { name: "Отменить", exact: true }).click(); assert.deepEqual(await json(page), original);
        await press();
      }
      await dialog.getByRole("button", { name: "Удалить блок", exact: true }).click(); assert.deepEqual(await json(page), expected);
      await page.getByRole("button", { name: "Отменить", exact: true }).click(); assert.deepEqual(await json(page), original);
      await page.getByRole("button", { name: "Повторить", exact: true }).click(); assert.deepEqual(await json(page), expected);
      await page.getByRole("button", { name: "Сохранить черновик", exact: true }).click(); await page.waitForURL(/result=draft/);
      assert.deepEqual((await database.publication.findUniqueOrThrow({ where: { id } })).content, expected);
      await page.reload(); await page.locator(".tiptap-document").waitFor(); assert.deepEqual(await json(page), expected);
    }
    // Refuse deletion of a required sole cell, rather than removing its enclosing table.
    const safe = await json(page);
    for (const key of ["Delete", "Backspace"]) {
      await page.locator(".tiptap-document").evaluate((el, key) => {
        const editor = (el as HTMLElement & { editor: Editor }).editor; let at = -1, paragraph = 0;
        editor.state.doc.descendants((node, pos) => { if (node.type.name === "tableCell") at = pos; if (node.type.name === "paragraph") paragraph = pos; });
        editor.view.focus();
        editor.view.updateState(editor.state.reconfigure({ plugins: editor.state.plugins.filter(plugin => !(plugin as unknown as { key: string }).key.startsWith("selectingCells")) }));
        editor.commands.setNodeSelection(paragraph);
        const NodeSelectionClass = editor.state.selection.constructor as typeof NodeSelection;
        editor.view.updateState(editor.state.apply(editor.state.tr.setSelection(NodeSelectionClass.create(editor.state.doc, at))));
        editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
      }, key);
      await page.getByText(/Этот вложенный узел нельзя удалить отдельно/).waitFor(); assert.deepEqual(await json(page), safe); assert.equal(await page.getByRole("dialog").count(), 0);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
