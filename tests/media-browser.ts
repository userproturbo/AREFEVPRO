import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import type { Editor, JSONContent } from "@tiptap/core";
import type { PrismaClient } from "../src/generated/prisma/client";
import { blockRegistry } from "../src/content/editor/blocks";

function documentJson(page: Page): Promise<JSONContent> {
  return page.locator(".tiptap-document").evaluate(el => (el as HTMLElement & { editor: Editor }).editor.getJSON());
}

export async function checkMediaInBrowser({ base, cookie, database }: { base: string; cookie: string; database: PrismaClient }) {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined),
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addCookies([{ name: cookie.split("=")[0], value: cookie.slice(cookie.indexOf("=") + 1), url: base }]);
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const names = ["Стенд · мобильный робот", "Стенд · модуль управления"];
  const screenshotDir = process.env.BROWSER_MEDIA_SCREENSHOT_DIR;
  const widths = [375, 390, 768, 1024, 1440, 1920];

  async function checkWidths(name: string, top?: string) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 768 ? 844 : 1000 });
      const overflow = await page.evaluate(() => {
        const dialog = document.querySelector("dialog[open]");
        return document.documentElement.scrollWidth > window.innerWidth + 1 ||
          (dialog ? dialog.scrollWidth > dialog.clientWidth + 1 : false);
      });
      assert.equal(overflow, false, `${name} must fit a ${width}px viewport`);
      if (screenshotDir && (width === 390 || width === 1440)) {
        if (top) await page.locator(top).evaluate(el => {
          const offset = window.innerWidth < 768 ? 194 : 170;
          window.scrollBy({ top: el.getBoundingClientRect().top - offset, behavior: "instant" });
        });
        else await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.locator("main img, dialog img").evaluateAll(images => Promise.all(images.map(image => {
          const element = image as HTMLImageElement;
          return element.loading === "lazy" && !element.complete ? Promise.resolve() : element.decode().catch(() => undefined);
        })));
        await page.screenshot({ path: join(screenshotDir, `${name}-${width}.png`), animations: "disabled" });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  }

  async function choose(label: string) {
    const picker = page.getByRole("dialog", { name: "Выбор изображения" });
    await picker.getByRole("button", { name: label, exact: true }).click();
    await picker.getByRole("button", { name: "Выбрать изображение", exact: true }).click();
    await picker.waitFor({ state: "hidden" });
  }

  try {
    if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
    const first = await readFile("public/art/robot-cover.webp");
    const second = await readFile("public/art/ai-cover.webp");
    await page.goto(base + "/admin/media");
    await page.locator('input[type="file"]').setInputFiles({ name: `${names[0]}.webp`, mimeType: "image/webp", buffer: first });
    await page.getByText("Изображение загружено.", { exact: true }).waitFor();
    await page.getByLabel("Альтернативный текст по умолчанию").fill("Робот на испытательном стенде");
    await page.getByRole("button", { name: "Сохранить данные", exact: true }).click();
    await page.getByText("Данные изображения сохранены.", { exact: true }).waitFor();
    const drag = await page.evaluateHandle(({ bytes, name }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type: "image/webp" }));
      return transfer;
    }, { bytes: [...second], name: `${names[1]}.webp` });
    await page.locator(".media-drop").dispatchEvent("drop", { dataTransfer: drag });
    await page.getByRole("heading", { name: names[1], exact: true }).waitFor();
    await drag.dispose();
    await page.getByLabel("Поиск по имени файла и названию").fill("мобильный");
    await page.getByRole("button", { name: "Найти", exact: true }).click();
    await page.getByRole("button", { name: names[0], exact: true }).click();
    assert.equal(await page.getByRole("button", { name: names[1], exact: true }).count(), 0);
    await page.getByLabel("Поиск по имени файла и названию").fill("Стенд");
    await page.getByRole("button", { name: "Найти", exact: true }).click();
    await page.getByRole("button", { name: names[0], exact: true }).click();
    await checkWidths("media-library");

    const section = await database.section.findFirstOrThrow({ where: { visibility: "PUBLIC" } });
    const neighbours = [
      { type: "paragraph", content: [{ type: "text", text: "Стенд для проверки датчиков и исполнительных механизмов." }] },
      { type: "mathBlock", attrs: blockRegistry.mathBlock.defaults },
      { type: "codeBlock", attrs: { language: "cpp", filename: "controller.cpp", version: 1, lineNumbers: true }, content: [{ type: "text", text: "int readEncoder() {\n    return 1024;\n}" }] },
      { type: "diagramBlock", attrs: blockRegistry.diagramBlock.defaults },
    ];
    const created = await context.request.post(base + "/api/admin/content", { headers: { origin: base }, data: {
      action: "create-post", title: "Настройка испытательного стенда", slug: "media-browser-fixture", summary: "Изолированная проверка технической публикации",
      sectionId: section.id, coverSrc: "/art/robot-cover.webp", coverAlt: "", visibility: "PRIVATE", contentVersion: 2,
      content: { type: "doc", content: neighbours },
    } });
    assert.equal(created.status(), 200);
    const { id } = await created.json();
    await page.goto(base + "/admin/posts/" + id);
    await page.locator(".tiptap-document").waitFor();
    await page.getByRole("button", { name: "Выбрать из медиатеки", exact: true }).click();
    const coverPicker = page.getByRole("dialog");
    await coverPicker.getByLabel("Поиск по имени файла и названию").fill("Стенд");
    await coverPicker.getByRole("button", { name: "Найти", exact: true }).click();
    await coverPicker.getByRole("button", { name: names[0], exact: true }).click();
    await checkWidths("cover-picker");
    await page.getByRole("dialog").getByRole("button", { name: "Выбрать изображение", exact: true }).click();
    assert.equal(await page.getByLabel("Альтернативный текст обложки").inputValue(), "Робот на испытательном стенде");
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();

    for (const [position, label] of [[1, names[0]], [3, names[1]]] as const) {
      await page.locator(".editor-block-gap button").nth(position).click();
      await page.locator(".editor-add-menu").getByRole("button", { name: "Изображение", exact: true }).click();
      await choose(label);
    }
    const original = await documentJson(page);
    const imageNodes = page.locator('[data-node-type="imageBlock"]');
    assert.equal(await imageNodes.count(), 2);
    assert.deepEqual(original.content!.filter(node => node.type !== "imageBlock"), neighbours);
    await imageNodes.first().getByRole("button", { name: "Выбрать блок «Изображение»" }).click();
    await page.getByRole("button", { name: "Переместить выше", exact: true }).click();
    assert.equal((await documentJson(page)).content?.[0].type, "imageBlock");
    await page.getByRole("button", { name: "Отменить", exact: true }).click();
    assert.deepEqual(await documentJson(page), original);
    await page.getByRole("button", { name: "Повторить", exact: true }).click();
    assert.equal((await documentJson(page)).content?.[0].type, "imageBlock");
    await page.getByRole("button", { name: "Отменить", exact: true }).click();

    await imageNodes.last().locator("summary").click();
    const previousId = (await documentJson(page)).content!.filter(node => node.type === "imageBlock")[1].attrs!.mediaId;
    await imageNodes.last().getByRole("button", { name: "Заменить изображение" }).click();
    await choose(names[0]);
    assert.notEqual((await documentJson(page)).content!.filter(node => node.type === "imageBlock")[1].attrs!.mediaId, previousId);
    await imageNodes.last().getByLabel("Подпись").fill("Испытательный стенд с установленным датчиком");
    await imageNodes.last().getByLabel("Альтернативный текст изображения").fill("Стенд и оптический энкодер");
    await imageNodes.last().getByLabel("Ширина изображения").selectOption("compact");
    await imageNodes.last().getByRole("button", { name: "Выбрать блок «Изображение»" }).click();
    await page.getByRole("button", { name: "Удалить выбранный блок" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Удалить блок", exact: true }).click();
    assert.equal(await imageNodes.count(), 1);
    await page.getByRole("button", { name: "Отменить удаление" }).click();
    assert.equal(await imageNodes.count(), 2);
    await page.getByText("Черновик автоматически сохранён.", { exact: true }).waitFor();
    const edited = await documentJson(page);
    const stored = await database.publication.findUniqueOrThrow({ where: { id } });
    assert.equal(stored.contentVersion, 3);
    assert.deepEqual(stored.content, edited);
    await page.reload();
    await imageNodes.last().waitFor();
    assert.deepEqual(await documentJson(page), edited);
    await imageNodes.last().locator("summary").click();
    await checkWidths("image-block", '[data-node-type="imageBlock"]:has(details[open])');

    await page.getByRole("link", { name: "Предпросмотр", exact: true }).click();
    await page.locator(".article-image-block").last().waitFor();
    const preview = await page.locator(".article-image-block").allTextContents();
    assert.equal(preview.at(-1), "Испытательный стенд с установленным датчиком");
    await page.goto(base + "/admin/posts/" + id);
    page.once("dialog", dialog => { void dialog.accept(); });
    await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await page.waitForURL(/result=published/);
    await page.goto(base + "/posts/media-browser-fixture");
    assert.deepEqual(await page.locator(".article-image-block").allTextContents(), preview);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
