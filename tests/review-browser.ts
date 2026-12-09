import assert from "node:assert/strict";
import { chromium, type Page } from "playwright-core";
import type { Editor } from "@tiptap/core";
import type { PrismaClient } from "../src/generated/prisma/client";
import { formattedHTML, unsupportedHTML } from "./fixtures/formatted-html";

async function editText(page: Page, text: string) {
  await page.locator(".tiptap-document").evaluate((element, value) => {
    const editor = (element as HTMLElement & { editor: Editor }).editor;
    editor.commands.focus("end");
    editor.commands.insertContent(value);
  }, text);
}

export async function checkReviewInBrowser({ base, cookie, database }: { base: string; cookie: string; database: PrismaClient }) {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined), headless: true });
  const context = await browser.newContext();
  await context.addCookies([{ name: cookie.split("=")[0], value: cookie.slice(cookie.indexOf("=") + 1), url: base }]);
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  try {
    const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
    const create = await context.request.post(base + "/api/admin/content", { headers: { origin: base }, data: {
      action: "create-post", contentVersion: 2, title: "Review regression", slug: "review-regression", summary: "Initial metadata",
      sectionId: section.id, coverSrc: "/art/robot-cover.webp", coverAlt: "Fixture robot", visibility: "PRIVATE",
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Initial text" }] }] },
    } });
    assert.equal(create.status(), 200);
    const { id } = await create.json();
    const editUrl = base + "/admin/posts/" + id;
    const observations: string[] = [];
    for (const metadataOnly of [false, true]) {
      await page.goto(editUrl);
      await page.locator(".tiptap-document").waitFor();
      await page.evaluate(() => {
        const evidence = { falseSuccess: false };
        Object.assign(window, { autosaveEvidence: evidence });
        new MutationObserver(() => {
          const form = document.querySelector(".cms-form");
          if (form?.textContent?.includes("Есть несохранённые изменения.") && form.querySelector('[role="status"]')?.textContent === "Черновик автоматически сохранён.") evidence.falseSuccess = true;
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
      });
      let release!: () => void;
      let started!: () => void;
      const gate = new Promise<void>(resolve => { release = resolve; });
      const firstStarted = new Promise<void>(resolve => { started = resolve; });
      const revisions: number[] = [];
      let active = 0;
      let maxActive = 0;
      const routePattern = "**/api/admin/content";
      await page.route(routePattern, async route => {
        const input = route.request().postDataJSON();
        if (!input.autosave) return route.continue();
        revisions.push(input.revision);
        active++; maxActive = Math.max(maxActive, active);
        const response = await route.fetch();
        if (revisions.length === 1) { started(); await gate; }
        await route.fulfill({ response });
        active--;
      });
      const before = await database.publication.findUniqueOrThrow({ where: { id } });
      if (metadataOnly) await page.locator('[name="summary"]').fill("Metadata in flight");
      else await editText(page, " first edit");
      await firstStarted;
      assert.equal(await page.getByRole("button", { name: "Сохранить черновик", exact: true }).isDisabled(), true);
      for (let i = 0; i < 3; i++) {
        if (metadataOnly) await page.locator('[name="summary"]').fill("Latest metadata " + i);
        else await editText(page, " latest-" + i);
      }
      // The response is held beyond the debounce, including after the final edit.
      await page.waitForTimeout(3100);
      assert.equal(revisions.length, 1, "No second autosave may overlap the held response");
      release();
      await page.waitForFunction(() => !document.querySelector(".cms-form")?.textContent?.includes("Есть несохранённые изменения."));
      await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
      const stored = await database.publication.findUniqueOrThrow({ where: { id } });
      assert.equal(maxActive, 1);
      assert.equal(revisions.length, 2);
      assert.deepEqual(revisions, [before.revision, before.revision + 1]);
      if (metadataOnly) {
        assert.equal(stored.summary, "Latest metadata 2");
        assert.deepEqual(stored.content, before.content);
      } else for (let i = 0; i < 3; i++) assert.ok(JSON.stringify(stored.content).includes("latest-" + i));
      const evidence = await page.evaluate(() => (window as Window & { autosaveEvidence?: { falseSuccess: boolean } }).autosaveEvidence);
      if (evidence?.falseSuccess) observations.push(metadataOnly ? "metadata false success" : "document false success");
      await page.unroute(routePattern);
    }
    assert.deepEqual(observations, [], "Unsaved updates must never be reported as fully saved");

    // A definite transport failure can be retried with the last acknowledged revision.
    await page.route("**/api/admin/content", route => route.abort("failed"));
    await page.locator('[name="summary"]').fill("Retry after transport failure");
    await page.getByText(/Сервер не подтвердил автосохранение/).waitFor();
    await page.unroute("**/api/admin/content");
    await page.getByRole("button", { name: "Повторить автосохранение" }).click();
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
    assert.equal((await database.publication.findUniqueOrThrow({ where: { id } })).summary, "Retry after transport failure");

    // A manual save cancels the queued debounce and prevents another request in flight.
    const manualRequests: boolean[] = [];
    let releaseManual!: () => void;
    let manualStarted!: () => void;
    const manualGate = new Promise<void>(resolve => { releaseManual = resolve; });
    const manualStart = new Promise<void>(resolve => { manualStarted = resolve; });
    await page.route("**/api/admin/content", async route => {
      manualRequests.push(Boolean(route.request().postDataJSON().autosave));
      const response = await route.fetch();
      manualStarted(); await manualGate;
      await route.fulfill({ response });
    });
    await page.locator('[name="summary"]').fill("Manual save owns pending work");
    await page.getByRole("button", { name: "Сохранить черновик", exact: true }).click();
    await manualStart;
    await page.waitForTimeout(3100);
    assert.deepEqual(manualRequests, [false]);
    releaseManual();
    await page.waitForURL(/result=draft/);
    await page.unroute("**/api/admin/content");
    assert.equal((await database.publication.findUniqueOrThrow({ where: { id } })).summary, "Manual save owns pending work");

    // If the server committed but the reply was lost, retry must conflict, never overwrite.
    await page.route("**/api/admin/content", async route => { await route.fetch(); await route.abort("failed"); });
    await page.locator('[name="summary"]').fill("Committed with a lost reply");
    await page.getByText(/Сервер не подтвердил автосохранение/).waitFor();
    const acknowledgedOnServer = await database.publication.findUniqueOrThrow({ where: { id } });
    await page.unroute("**/api/admin/content");
    await page.locator('[name="summary"]').fill("Keep this unconfirmed edit in the form");
    await page.getByRole("button", { name: "Повторить автосохранение" }).click();
    await page.getByText(/Запись изменилась в другой вкладке/).waitFor();
    assert.equal(await page.locator('[name="summary"]').inputValue(), "Keep this unconfirmed edit in the form");
    assert.deepEqual(await database.publication.findUniqueOrThrow({ where: { id } }), acknowledgedOnServer);
    const acceptReload = async (dialog: import("playwright-core").Dialog) => { await dialog.accept(); };
    page.on("dialog", acceptReload);
    await page.reload();
    page.off("dialog", acceptReload);
    await page.locator(".tiptap-document").waitFor();

    await page.locator(".tiptap-document").evaluate(element => {
      const editor = (element as HTMLElement & { editor: Editor }).editor;
      editor.commands.setContent({ type: "doc", content: [{ type: "paragraph" }] });
      editor.commands.focus("start");
    });
    async function pasteHTML(html: string) {
      let prompted = false;
      const dismiss = async (dialog: import("playwright-core").Dialog) => { prompted = true; await dialog.dismiss(); };
      page.on("dialog", dismiss);
      try {
        await page.locator(".tiptap-document").evaluate((element, source) => {
          const clipboard = new DataTransfer();
          clipboard.setData("text/html", source);
          clipboard.setData("text/plain", new DOMParser().parseFromString(source, "text/html").body.textContent ?? "");
          element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: clipboard }));
        }, html);
      } finally { page.off("dialog", dismiss); }
      return prompted;
    }
    assert.equal(await pasteHTML(formattedHTML), false, "Supported selected answer content must retain formatting");
    const imported = await page.locator(".tiptap-document").evaluate(element => (element as HTMLElement & { editor: Editor }).editor.getJSON());
    assert.ok(JSON.stringify(imported).includes('"start":4'));
    assert.equal(imported.content?.find(node => node.type === "codeBlock")?.content?.[0] && (imported.content.find(node => node.type === "codeBlock")!.content![0] as { text: string }).text, "if (angle < 0) {\n    motors.forward();\n}");
    assert.equal(await page.locator('.tiptap-document a[href="https://example.test/guide"]').getAttribute("target"), "_blank");
    for (const html of unsupportedHTML) {
      assert.equal(await pasteHTML(html), true, "Must warn before losing significant HTML parameters: " + html);
      assert.deepEqual(await page.locator(".tiptap-document").evaluate(element => (element as HTMLElement & { editor: Editor }).editor.getJSON()), imported);
    }
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
    assert.deepEqual((await database.publication.findUniqueOrThrow({ where: { id } })).content, imported);
    await page.reload();
    await page.locator(".tiptap-document").waitFor();
    assert.deepEqual(await page.locator(".tiptap-document").evaluate(element => (element as HTMLElement & { editor: Editor }).editor.getJSON()), imported);
    const header = page.locator(".tiptap-document th").first();
    assert.equal(await header.evaluate(element => getComputedStyle(element).textAlign), "right");
    assert.equal(await page.locator(".tiptap-document col").first().evaluate(element => (element as HTMLElement).style.width), "180px");
    await page.getByRole("link", { name: "Предпросмотр", exact: true }).click();
    assert.equal(await page.locator(".article-table th").first().evaluate(element => getComputedStyle(element).textAlign), "right");
    assert.equal(await page.locator(".article-table col").first().evaluate(element => (element as HTMLElement).style.width), "180px");
    assert.equal(await page.locator(".article-table td").first().evaluate(element => getComputedStyle(element).textAlign), "center");
    assert.equal(await page.locator(".code-block pre code").textContent(), "if (angle < 0) {\n    motors.forward();\n}");
    await page.goto(editUrl);
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await page.waitForURL(/result=published/);
    await page.goto(base + "/posts/review-regression");
    assert.equal(await page.locator(".article-table th").first().evaluate(element => getComputedStyle(element).textAlign), "right");
    assert.equal(await page.locator(".article-table col").nth(1).evaluate(element => (element as HTMLElement).style.width), "240px");
    assert.equal(await page.locator('a[href="https://example.test/guide"]').getAttribute("target"), "_blank");
    assert.equal(await page.locator(".article-body ol").getAttribute("start"), "4");
  } finally { await browser.close(); }
}
