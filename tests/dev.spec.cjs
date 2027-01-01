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

    const robotSource = path.join(root, 'src/robot.js');
    fs.appendFileSync(robotSource, '\n// dev robot reload');
    await expect.poll(async () => (await page.locator('#projects-code').textContent()).includes('// dev robot reload')).toBe(true);
    const robotImage = path.join(root, 'assets/robot.png');
    const png = fs.readFileSync(robotImage);
    fs.writeFileSync(robotImage, Buffer.concat([png, Buffer.from([0])]));
    await expect(page.locator('#hand-image')).toHaveJSProperty('textContent', Buffer.concat([png, Buffer.from([0])]).toString('base64'));

    await page.goto(`http://127.0.0.1:${server.address().port}/?journalEditor=1#journal`);
    await expect(page.locator('#memory-title')).toBeVisible();
    await expect(page.locator('#memory-new-post')).toHaveCount(0);
    await expect(page.locator('#memory-editor-code')).toHaveCount(0);
    const journalSource = path.join(root, 'src/memory-orbit.js');
    fs.appendFileSync(journalSource, '\n// dev memory reload');
    await expect.poll(async()=> (await page.locator('#memory-code').textContent()).includes('// dev memory reload')).toBe(true);

    const base=`http://127.0.0.1:${server.address().port}/`;
    await page.goto(base+'?journalEditor=1#projects/arefevpro');
    await expect(page.locator('#ap-name')).toHaveText('AREFEVPRO');
    await expect(page.locator('#ap-edit')).toHaveCount(0);
    await expect(page.locator('#project-editor-code')).toHaveCount(0);
    expect((await page.request.get(base+'__project-reader')).status()).toBe(404);
    const content=path.join(root,'src/project-content.json');
    const data=JSON.parse(fs.readFileSync(content,'utf8'));data.name='Проверка обновления проекта';
    fs.writeFileSync(content,JSON.stringify(data));
    await expect(page.locator('#ap-name')).toHaveText(data.name);
    await page.locator('#ap-back').click();await expect(page.getByRole('link',{name:data.name,exact:true})).toBeVisible();

  } finally {
    await page.close();
    server.close();
    server.closeAllConnections();
    await once(server, 'close');
  }
});
