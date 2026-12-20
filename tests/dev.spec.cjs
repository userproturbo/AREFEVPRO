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

    const handSource = path.join(root, 'src/hand.js');
    fs.appendFileSync(handSource, '\n// dev hand reload');
    await expect.poll(async () => (await page.locator('#projects-code').textContent()).includes('// dev hand reload')).toBe(true);
    const handImage = path.join(root, 'assets/hand.png');
    const palm = fs.readFileSync(handImage);
    fs.writeFileSync(handImage, Buffer.concat([palm, Buffer.from([0])]));
    await expect(page.locator('#hand-image')).toHaveJSProperty('textContent', Buffer.concat([palm, Buffer.from([0])]).toString('base64'));

    await page.goto(`http://127.0.0.1:${server.address().port}/?journalEditor=1#journal`);
    await expect(page.locator('#memory-title')).toBeVisible();
    await expect(page.locator('#memory-new-post')).toHaveCount(0);
    await expect(page.locator('#memory-editor-code')).toHaveCount(0);
    const journalSource = path.join(root, 'src/memory-orbit.js');
    fs.appendFileSync(journalSource, '\n// dev memory reload');
    await expect.poll(async()=> (await page.locator('#memory-code').textContent()).includes('// dev memory reload')).toBe(true);

  } finally {
    await page.close();
    server.close();
    server.closeAllConnections();
    await once(server, 'close');
  }
});
