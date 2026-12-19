const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.beforeEach(async ({ context }) => {
  // Any network dependency would break the standalone file.
  await context.setOffline(true);
});

async function openCover(page) {
  await page.goto(index);
  await expect(page).toHaveTitle('AREFEVPRO — Цифровой журнал');
  // The scene sets the backing buffer size only after the portrait loads.
  await expect.poll(() => page.locator('canvas').evaluate(c => c.width)).toBeGreaterThan(300);
  await expect(page.locator('h1')).toBeVisible();
}

// Sample the rendered canvas, independently of the CSS heading and controls.
function frame(page) {
  return page.locator('canvas').evaluate(canvas => {
    const sample = document.createElement('canvas');
    sample.width = 120;
    sample.height = 80;
    const ctx = sample.getContext('2d');
    ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
    const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
    let hash = 0, light = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      hash = (Math.imul(hash, 31) + pixels[i + 2]) | 0;
      light += pixels[i];
    }
    return { hash, light };
  });
}

async function expectStill(page) {
  const before = await frame(page);
  await page.evaluate(async () => {
    for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
  });
  expect(await frame(page)).toEqual(before);
}

test('портрет собирается повторно, P останавливает и возобновляет движение', async ({ page }) => {
  await openCover(page);
  await page.keyboard.press('p');
  await expectStill(page);
  const settled = await frame(page);
  await page.keyboard.press('p');
  await expect.poll(() => frame(page)).not.toEqual(settled);

  await page.keyboard.press('r');
  await expect.poll(async () => (await frame(page)).light).toBeLessThan(settled.light * 0.6);
  await expect.poll(async () => (await frame(page)).light, { timeout: 10000 })
    .toBeGreaterThan(settled.light * 0.85);
  await expect(page.locator('h1 .word').first()).toHaveCSS('opacity', '1');
});

test('реакция на нажатие отличается от обычного движения', async ({ page, isMobile }) => {
  // Compare identical time steps from the deterministic initial scene.
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 10000));
  async function render(press) {
    await openCover(page);
    await page.keyboard.press('p');
    await page.keyboard.press('p');
    if (press) {
      if (isMobile) await page.touchscreen.tap(205, 470);
      else await page.mouse.click(1000, 250);
    }
    await page.clock.runFor(192);
    return frame(page);
  }
  const control = await render(false);
  expect(await render(true)).not.toEqual(control);
});

test('навигация, фокус, закрытие меню и разделов по Escape', async ({ page, isMobile }) => {
  await openCover(page);
  const menu = page.locator('#menu');
  const nav = page.locator('nav');
  if (isMobile) {
    await menu.tap();
    await expect(nav).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
  } else {
    await expect(menu).toBeHidden();
    await expect(nav).toBeVisible();
  }
  for (const [label, title] of [['Проекты', 'Проекты'], ['Журнал', 'Журнал'], ['Обо мне', 'Олег Арефьев']]) {
    const button = nav.getByRole('button', { name: label });
    if (isMobile) {
      await menu.tap();
      await button.tap();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
    } else {
      await button.click();
    }
    const heading = page.getByRole('heading', { name: title, exact: true });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(page.locator('h1')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#page')).toBeHidden();
    await expect(page.locator('h1')).toBeVisible();
  }
});

test('встроенная музыка, индикатор, M и повтор трека', async ({ page, isMobile }) => {
  await openCover(page);
  const song = page.locator('#song');
  const sound = page.locator('#sound');
  const time = () => song.evaluate(audio => audio.currentTime);
  const bars = () => page.locator('.meter i').evaluateAll(nodes => nodes.map(i => i.style.transform));
  await expect(song).toHaveJSProperty('paused', true);
  expect(await time()).toBe(0);
  if (isMobile) await sound.tap();
  else await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(time, { timeout: 10000 }).toBeGreaterThan(0.3);
  await expect(song).toHaveJSProperty('error', null);
  await expect(song).toHaveJSProperty('duration', 64);
  await expect(page.locator('#msg')).toBeHidden();
  const levels = await bars();
  expect(levels.every(value => value.startsWith('scaleY('))).toBe(true);
  await expect.poll(bars).not.toEqual(levels);
  await page.keyboard.press('m');
  await expect(song).toHaveJSProperty('paused', true);
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  const paused = await time();
  await page.keyboard.press('m');
  await expect.poll(time).toBeGreaterThan(paused + 0.2);
  await song.evaluate(audio => { audio.currentTime = audio.duration - 0.5; });
  await expect.poll(time).toBeLessThan(3);
  await expect(song).toHaveJSProperty('paused', false);
});

test('reduced motion показывает неподвижную обложку', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCover(page);
  await expectStill(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  const still = await frame(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => frame(page)).not.toEqual(still);
});
