const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { test, expect } = require('./browser.cjs');
const createDevServer = require('../tools/dev.cjs');

test('пересборка и обновление страницы без изменения автономного режима', async ({ page }, testInfo) => {
  const root = testInfo.outputPath('site');
  for (const dir of ['src', 'assets']) {
    fs.cpSync(path.resolve(__dirname, '..', dir), path.join(root, dir), { recursive: true });
  }
  const server = createDevServer(root);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await expect(page).toHaveTitle('AREFEVPRO — Цифровой журнал');
    const template = path.join(root, 'src/base.html');
    const source = fs.readFileSync(template, 'utf8');
    fs.writeFileSync(template, source.replace(/<title>.*?<\/title>/, '<title>Reload test</title>'));
    await expect(page).toHaveTitle('Reload test');
    const offline = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(offline).toContain('<title>Reload test</title>');
    expect(offline).not.toContain('/__updates');

    const pulse = path.join(root, 'assets/pulse.bin');
    const bytes = fs.readFileSync(pulse);
    bytes[0] ^= 1;
    fs.writeFileSync(pulse, bytes);
    await expect(page.locator('#frequency')).toHaveJSProperty('textContent', bytes.toString('base64'));
  } finally {
    await page.close();
    server.close();
    server.closeAllConnections();
    await once(server, 'close');
  }
});
