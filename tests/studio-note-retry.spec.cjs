const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { startCombined } = require('../tools/dev-all.cjs');

const root = path.resolve(__dirname, '..');
const previous = 'Предыдущий текст для регрессионной проверки';
const current = 'Исправленный текст для регрессионной проверки';
const reject = route => route.fulfill({
  status: 400,
  json: { error: { code: 'INVALID_REQUEST', message: 'Запрос отклонён.' } },
});
const confirm = (route, { text }) => route.fulfill({ status: 201, json: { id: randomUUID(), text } });

async function withStudio(page, replies, run) {
  const app = await startCombined(root, {
    sitePort: 0, studioPort: 0, apiProxy: { port: 1, token: 'test' },
  });
  const requests = [];
  const errors = [];
  const endpoint = app.config.author + '/api/v1/notes';
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const simulated = message.location().url === endpoint && message.text().startsWith('Failed to load resource:');
    if (!simulated) errors.push(message.text());
  });
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route(url => url.pathname === '/api/v1/notes', async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { total: 0 } });
      const payload = route.request().postDataJSON();
      const reply = replies[requests.length];
      requests.push(payload);
      if (!reply) return route.abort();
      await reply(route, payload);
    });
    await page.goto(app.config.author + '/studio/');
    await run({
      requests,
      note: page.locator('#note'),
      save: page.getByRole('button', { name: 'Сохранить во входящие' }),
      status: page.locator('#note-persistence-status'),
      retryOld: page.getByRole('button', { name: 'Повторить отправку предыдущей версии' }),
      saveNew: page.getByRole('button', { name: 'Сохранить текущий текст отдельной заметкой' }),
    });
    expect(errors).toEqual([]);
  } finally {
    await page.close();
    await app.close();
  }
}

test('после подтверждённого отказа неизменённый текст сохраняет ключ, отредактированный получает новый', async ({ page }) => {
  await withStudio(page, [reject, reject, confirm], async ({ requests, note, save, status, retryOld }) => {
    await note.fill(previous);
    await save.click();
    await expect(status).toContainText('Запрос отклонён');
    await save.click();
    await expect.poll(() => requests.length).toBe(2);
    await expect(save).toBeEnabled();
    expect(requests[1]).toEqual(requests[0]);
    await note.fill(current);
    await note.press('Enter');
    await expect(note).toBeEmpty();
    await expect(retryOld).toBeHidden();
    expect(requests[2].text).toBe(current);
    expect(requests[2].requestId).not.toBe(requests[0].requestId);
  });
});

test('при потере ответа повтор предыдущей версии сохраняет ключ и оставляет текущий текст в поле', async ({ page }) => {
  await withStudio(page, [route => route.abort(), confirm, confirm], async ({ requests, note, save, status, retryOld, saveNew }) => {
    await note.fill(previous);
    await save.click();
    await expect(status).toContainText('Нет подтверждения');
    await note.fill(current);
    await save.click();
    await expect(status).toContainText('Предыдущая версия могла уже сохраниться');
    await expect(saveNew).toBeVisible();
    expect(requests).toHaveLength(1);
    await retryOld.click();
    await expect(status).toHaveText('Предыдущая версия сохранена в базе. Текущий текст остался в поле и ещё не сохранён.');
    await expect(note).toHaveValue(current);
    expect(requests[1]).toEqual(requests[0]);
    await save.click();
    await expect(note).toBeEmpty();
    await expect(status).toHaveText('Заметка сохранена в базе.');
    expect(requests[2].text).toBe(current);
    expect(requests[2].requestId).not.toBe(requests[0].requestId);
  });
});

test('после неопределённого ответа и явного отказа повтора можно сохранить отдельную версию', async ({ page }) => {
  const unavailable = route => route.fulfill({
    status: 503,
    json: { error: { code: 'DATABASE_UNAVAILABLE', message: 'База недоступна.' } },
  });
  await withStudio(page, [unavailable, reject, confirm], async ({ requests, note, save, status, saveNew }) => {
    await note.fill(previous);
    await save.click();
    await expect(status).toContainText('База недоступна');
    await save.click();
    await expect(status).toContainText('Запрос отклонён');
    expect(requests[1]).toEqual(requests[0]);
    await note.fill(current);
    await save.click();
    await expect(saveNew).toBeVisible();
    expect(requests).toHaveLength(2);
    await saveNew.click();
    await expect(note).toBeEmpty();
    expect(requests[2].text).toBe(current);
    expect(requests[2].requestId).not.toBe(requests[0].requestId);
  });
});

test('ответ с другим текстом не подтверждает сохранение, введённый во время запроса текст остаётся в поле', async ({ page }) => {
  const wrongNote = route => confirm(route, { text: 'Другой текст в ответе' });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await withStudio(page, [wrongNote, async (route, payload) => {
    await gate;
    await confirm(route, payload);
  }], async ({ requests, note, save, status }) => {
    try {
      await note.fill(previous);
      await save.click();
      await expect(status).toContainText('Сервер не подтвердил сохранение отправленного текста');
      await expect(note).toHaveValue(previous);
      await save.click();
      await expect.poll(() => requests.length).toBe(2);
      await expect(save).toBeDisabled();
      await note.fill(current);
      release();
      await expect(status).toContainText('Текущий текст остался в поле и ещё не сохранён');
      await expect(note).toHaveValue(current);
      expect(requests[1]).toEqual(requests[0]);
    } finally {
      release();
    }
  });
});
