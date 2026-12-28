const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const sharp = require('sharp');

const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.beforeEach(async ({ context }) => {
  // Any network dependency would break the standalone file.
  await context.setOffline(true);
});

async function openCover(page) {
  await page.goto(index);
  await expect(page).toHaveTitle('AREFEVPRO — Цифровой журнал');
  // The scene sets the backing buffer size only after the portrait loads.
  await expect.poll(() => page.locator('#portrait-canvas').evaluate(c => c.width)).toBeGreaterThan(300);
  await expect(page.locator('#portrait-canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'AREFEVPRO', exact: true })).toHaveCSS('clip-path', 'inset(50%)');
  await expect(page.locator('#portrait-title svg, main > .circuit, main > .pixels')).toHaveCount(0);
  await expect(page.getByText(/^Цифров(?:ая память|ой журнал)$/i).filter({ visible: true })).toHaveCount(0);
}

// Sample the rendered canvas, independently of the header controls.
function frame(page) {
  return page.locator('#portrait-canvas').evaluate(canvas => {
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

async function controlClock(page) {
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 10000));
}

// Each fastForward delivers one animation frame. The first sets the scene's time origin.
async function advance(page, ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 40) await page.clock.fastForward(40);
}

async function canvasPixels(page) {
  const png = await page.locator('#portrait-canvas').evaluate(canvas => canvas.toDataURL());
  return sharp(Buffer.from(png.split(',')[1], 'base64')).removeAlpha().raw().toBuffer();
}

test('Fusion Glitch обновляет 36 линий и 6 импульсов с частотой 20 Гц только на видимой обложке', async ({ page }) => {
  await controlClock(page);
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const stroke = proto.stroke;
    const counts = window.fusion = { threads: 0, pulses: {} };
    proto.stroke = function (...args) {
      if (!this.canvas.isConnected && this.canvas.width >= 300 && this.lineCap === 'round') {
        if (this.getLineDash().length) {
          const color = this.strokeStyle;
          counts.pulses[color] = (counts.pulses[color] || 0) + 1;
        } else if (Math.abs(this.lineWidth - 0.29) < 0.001) counts.threads++;
      }
      return stroke.apply(this, args);
    };
  });
  await openCover(page);
  await advance(page, 40);
  const counts = () => page.evaluate(() => window.fusion);
  const initial = await counts();
  await advance(page, 1000);
  const active = await counts();
  expect(active.threads - initial.threads).toBe(36 * 20);
  for (const color of ['#fa19ef', '#158bff', '#ff912a']) {
    expect(active.pulses[color] - initial.pulses[color]).toBe(2 * 20);
  }
  // Simulate the visibility event without relying on focus in headless Chromium.
  const hide = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await page.clock.fastForward(5000);
  await hide(false);
  await advance(page, 40);
  expect(await counts()).toEqual(active);
  await advance(page, 200);
  expect((await counts()).threads - active.threads).toBe(36 * 4);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await advance(page, 80);
  const still = await counts();
  await advance(page, 200);
  expect(await counts()).toEqual(still);
});

for (const ms of [400, 800, 1400, 4000]) {
  test(`P сохраняет кадр на ${ms} мс и продолжает с него`, async ({ page }) => {
    await controlClock(page);
    await openCover(page);
    await advance(page, 40 + ms);
    const before = await canvasPixels(page);
    await page.keyboard.press('p');
    expect((await canvasPixels(page)).equals(before), 'сразу после P').toBe(true);
    await page.clock.fastForward(1200);
    expect((await canvasPixels(page)).equals(before), 'во время паузы').toBe(true);
    await page.keyboard.press('p');
    await advance(page, 40);
    expect((await canvasPixels(page)).equals(before), 'первый кадр при возобновлении').toBe(true);
    await advance(page, 80);
    const resumed = await canvasPixels(page);
    expect(resumed.equals(before)).toBe(false);

    // Only independent renders can differ slightly in rasterization. The paused
    // frame comparisons above require exact byte equality.
    await openCover(page);
    await advance(page, 40 + ms + 80);
    const control = await canvasPixels(page);
    expect(resumed.length).toBe(control.length);
    let difference = 0;
    for (let i = 0; i < control.length; i++) difference += Math.abs(resumed[i] - control[i]);
    expect(difference / control.length, 'средняя ошибка канала RGB (0–255)').toBeLessThan(0.001);
  });
}

test('портрет собирается повторно после завершения вступления', async ({ page }) => {
  await openCover(page);
  await expect.poll(() => coverOpacity(page)).toEqual([0, 0, 0]);
  const settled = await frame(page);

  await page.keyboard.press('r');
  await expect.poll(async () => (await frame(page)).light).toBeLessThan(settled.light * 0.6);
  await expect.poll(async () => (await frame(page)).light, { timeout: 10000 })
    .toBeGreaterThan(settled.light * 0.85);
  await expect.poll(() => coverOpacity(page)).toEqual([0, 0, 0]);
});

test('движение и нажатие до загрузки портрета не скрывают волны', async ({page,isMobile}) => {
  await controlClock(page);
  // Hold just the portrait. The real pointer listeners are active before prepare() runs.
  await page.addInitScript(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...src, set(value) {
        const art = document.querySelector('#artwork');
        if (art && value === 'data:image/png;base64,' + art.textContent) {
          Object.defineProperty(HTMLImageElement.prototype, 'src', src);
          window.releasePortrait = () => src.set.call(this, value);
        } else src.set.call(this, value);
      }
    });
    const proto = CanvasRenderingContext2D.prototype;
    const line = proto.lineTo, stroke = proto.stroke;
    const samples = window.ribbonSamples = {invalid: 0, paths: 0};
    proto.lineTo = function(x, y) {
      if (this.canvas.id === 'portrait-canvas' && (!Number.isFinite(x) || !Number.isFinite(y))) samples.invalid++;
      return line.call(this, x, y);
    };
    proto.stroke = function(...args) {
      // The broad glow pass is drawn once per ribbon, including the bottom wave.
      if (this.canvas.id === 'portrait-canvas' && this.lineWidth === 32 && this.globalAlpha > 0) samples.paths++;
      return stroke.apply(this, args);
    };
  });
  await page.goto(index);
  const canvas = page.locator('#portrait-canvas');
  await expect(canvas).toHaveJSProperty('width', 300);
  if (isMobile) await page.touchscreen.tap(188, 360);
  else {
    await page.mouse.move(460, 360);
    await page.mouse.click(465, 365);
  }
  await page.evaluate(() => window.releasePortrait());
  await expect.poll(() => canvas.evaluate(el => el.width)).toBeGreaterThan(300);
  await advance(page, 320);
  if (!isMobile) await page.mouse.move(470, 370);
  await advance(page, 1760);
  // Count all eight ribbons and the lower wave in one frame, not across the whole intro.
  await page.evaluate(() => { window.ribbonSamples.paths = 0; });
  await advance(page, 40);
  const {invalid, paths} = await page.evaluate(() => window.ribbonSamples);
  expect(invalid).toBe(0);
  expect(paths).toBe(9);
});

test('реакция на нажатие отличается от обычного движения', async ({ page, isMobile }) => {
  // Compare identical time steps from the deterministic initial scene.
  await controlClock(page);
  async function render(press) {
    await openCover(page);
    await advance(page, 40 + 3600);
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
  for (const [label, title] of [['Проекты', 'Проекты'], ['Журнал', 'Цифровая память'], ['Обо мне', 'Олег Арефьев']]) {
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
    await expect(page.locator('#portrait-title')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#page')).toBeHidden();
    await expect(page.locator('#portrait-title')).toBeFocused();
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

test('reduced motion показывает неподвижную обложку даже после P и повтора', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCover(page);
  await expectStill(page);
  await expectGradient(page);
  await expect(page.locator('.brand-light')).toHaveCSS('opacity', '0');
  await expect(page.locator('#portrait-title svg')).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  const still = await frame(page);
  await page.keyboard.press('p');
  await expectStill(page);
  await page.keyboard.press('r');
  await page.locator('.brand').click();
  await page.mouse.move(0, 0);
  await expectStill(page);
  expect(await frame(page)).toEqual(still);
  await expectGradient(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => frame(page)).not.toEqual(still);
});

test('на паузе все разделы читаются, возврат сохраняет портрет и фазу волны логотипа', async ({ page, isMobile }) => {
  await openCover(page);
  await expect.poll(() => waveTime(page)).toBeGreaterThan(750);
  await page.keyboard.press('p');
  await expectStill(page);
  const frozen = await waveTime(page);
  const canvas = await canvasPixels(page);
  for (const label of ['Проекты', 'Журнал', 'Обо мне']) {
    if (isMobile) await page.locator('#menu').tap();
    await page.getByRole('button', { name: label, exact: true }).click();
    if (label === 'Проекты') await expect(page.locator('#projects-title')).toBeFocused();
    else if (label === 'Журнал') await expect(page.locator('#memory-title')).toBeFocused();
    else {
      await expect(page.locator('#page')).toHaveCSS('opacity', '1');
      await expect(page.locator('#page article:visible h2')).toBeFocused();
    }
    await expect(page.locator('#portrait-title')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#portrait-title')).toBeFocused();
    expect(await waveTime(page)).toBe(frozen);
    expect((await canvasPixels(page)).equals(canvas)).toBe(true);
  }
  await page.keyboard.press('p');
  await expect.poll(() => waveTime(page)).toBeGreaterThan(frozen);
});

test('R и логотип снимают паузу и запускают обложку заново', async ({ page, isMobile }) => {
  await openCover(page);
  for (const trigger of ['r', 'logo']) {
    await expect.poll(() => coverOpacity(page)).toEqual([0, 0, 0]);
    await page.keyboard.press('p');
    await expectStill(page);
    const settled = await frame(page);
    if (trigger === 'r') await page.keyboard.press('r');
    else if (isMobile) await page.locator('.brand').tap();
    else await page.locator('.brand').click();
    expect(await coverOpacity(page)).toEqual([1, 1, 1]);
    expect((await frame(page)).light).toBeLessThan(settled.light * 0.6);
    await expect(page.locator('body')).not.toHaveClass(/paused/);
    await expect.poll(async () => (await frame(page)).light).toBeGreaterThan(settled.light * 0.85);
    await expect(page.locator('#portrait-title svg')).toHaveCount(0);
  }
});

const white = 'rgb(255, 255, 255)';
const coverOpacity = page => page.locator('.pro-cover rect')
  .evaluateAll(nodes => nodes.map(n => Number(getComputedStyle(n).opacity)));

async function expectGradient(page) {
  const stops = selector => page.locator(selector + ' stop').evaluateAll(nodes =>
    nodes.map(n => [Number(n.getAttribute('offset')), n.getAttribute('stop-color')])
  );
  expect(await stops('#pro-tint')).toEqual([[0, '#0036ff'], [0.46, '#194aff'], [1, '#9bb3ff']]);

  // Check both sides of each glyph in the actual header. A gradient restarted
  // on each letter would have the right stops but the wrong pixels.
  const box = await page.locator('.brand svg').boundingBox();
  const header = await page.locator('header').screenshot();
  const { data, info } = await sharp(header).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const dpr = info.width / page.viewportSize().width;
  function colorAt(x, y) {
    const px = Math.floor((box.x + x * box.width / 1070) * dpr);
    const py = Math.floor((box.y + y * box.height / 138) * dpr);
    const offset = (py * info.width + px) * info.channels;
    return Array.from(data.subarray(offset, offset + 3));
  }
  expect(colorAt(180, 84)).toEqual([255, 255, 255]);
  expect(colorAt(106, 89)).toEqual([36, 85, 255]);
  for (const [x, y] of [[736, 84], [814, 70], [849, 84], [929, 69], [961, 84], [1054, 84]]) {
    const u = (x - 724) / (1066 - 724);
    const [start, end, t] = u < .46
      ? [[0, 54, 255], [25, 74, 255], u / .46]
      : [[25, 74, 255], [155, 179, 255], (u - .46) / .54];
    const actual = colorAt(x, y);
    for (let c = 0; c < 3; c++) {
      const expected = start[c] + t * (end[c] - start[c]);
      expect(Math.abs(actual[c] - expected), 'PRO x=' + x + ' RGB=' + actual).toBeLessThan(5);
    }
  }
}

test('волна одного прохода, порядок PRO и неизменная геометрия', async ({ page, isMobile }) => {
  await openCover(page);
  const logo = page.locator('.brand');
  const box = await logo.boundingBox();
  const header = await page.locator('header').boundingBox();
  const samples = await logo.evaluate(el => {
    const animations = el.getAnimations({ subtree: true });
    const sweep = animations.find(a => a.animationName === 'sweep');
    return [0, 690, 1300, 2290, 2470, 3400, 10000].map(time => {
      for (const a of animations) {
        a.pause();
        a.currentTime = time;
      }
      const style = selector => getComputedStyle(el.querySelector(selector));
      return {
        opacity: Number(style('.brand-light').opacity),
        cover: [...el.querySelectorAll('.pro-cover rect')].map(n => Number(getComputedStyle(n).opacity)),
        wave: style('#wave-ink stop').stopColor,
        glow: style('.brand-light').filter,
        prefix: style('#letters').fill, crossbar: style('.crossbar').fill,
        timing: sweep.effect.getTiming(),
      };
    });
  });
  for (const sample of samples) {
    expect(sample.prefix).toBe(white);
    expect(sample.crossbar).toBe('rgb(36, 85, 255)');
    expect(sample.timing).toMatchObject({ iterations: 1, delay: 700, duration: 2650 });
  }
  expect(samples[0].cover).toEqual([1, 1, 1]);
  expect(samples[0].opacity).toBe(0);
  expect(samples[1]).toEqual(samples[0]);
  expect(samples[2].opacity).toBe(1);
  expect(samples[2].wave).toBe('rgb(36, 85, 255)');
  expect(samples[3].cover[0]).toBe(0);
  expect(samples[3].cover[2]).toBe(1);
  expect(samples[4].cover).toEqual([0, 0, 1]);
  expect(samples[4].wave).toBe('rgb(101, 189, 255)');
  expect(samples[5].cover).toEqual([0, 0, 0]);
  expect(samples[5].glow).toContain('rgb(101, 189, 255)');
  expect(samples[5].opacity).toBe(0);
  expect(samples[6]).toEqual(samples[5]);
  await expectGradient(page);
  if (!isMobile) {
    await logo.hover();
    await expect(logo.locator('.pro')).toHaveCSS('filter', /rgba\(101, 189, 255,/);
    for (const part of ['.pro', '.crossbar']) await expect(logo.locator(part)).not.toHaveCSS('filter', 'none');
    await page.mouse.move(0, 0);
    for (const part of ['.pro', '.crossbar']) await expect(logo.locator(part)).toHaveCSS('filter', 'none');
  }
  expect(await logo.boundingBox()).toEqual(box);
  expect(await page.locator('header').boundingBox()).toEqual(header);
});

function waveTime(page) {
  return page.locator('.brand-light rect').evaluate(el =>
    el.getAnimations().find(animation => animation.animationName === 'sweep')?.currentTime
  );
}

test('пауза и повтор волны логотипа через P, R и логотип', async ({ page, isMobile }) => {
  await openCover(page);
  const logo = page.locator('.brand');
  await page.keyboard.press('r');
  await expect.poll(() => waveTime(page)).toBeGreaterThan(750);
  await page.keyboard.press('p');
  await expectStill(page);
  const frozen = await waveTime(page);
  expect(frozen).toBeLessThan(3300);
  await expectStill(page);
  expect(await waveTime(page)).toBe(frozen);
  await page.keyboard.press('p');
  await expect.poll(() => waveTime(page)).toBeGreaterThan(frozen);
  await expect.poll(() => coverOpacity(page)).toEqual([0, 0, 0]);
  if (isMobile) await logo.tap();
  else await logo.click();
  expect(await coverOpacity(page)).toEqual([1, 1, 1]);
  for (let i = 0; i < 3; i++) await page.keyboard.press('r');
  expect(await waveTime(page)).toBeLessThan(700);
  expect(await logo.evaluate(el => el.getAnimations({ subtree: true })
    .filter(animation => animation.animationName === 'sweep').length)).toBe(1);
  await expect.poll(() => coverOpacity(page)).toEqual([0, 0, 0]);
});
