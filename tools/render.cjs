// Capture the actual standalone page. Only the preview tab uses a fixed frame clock.
const { chromium } = require('playwright');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const sharp = require('sharp');

const [width, height] = process.argv.slice(2, 4).map(Number);
const video = process.argv[4] === 'video';
const fps = 30;

async function render() {
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    await page.addInitScript(() => {
      let nextFrame;
      window.requestAnimationFrame = callback => {
        nextFrame = callback;
        return 1;
      };
      window.drawFrame = ms => nextFrame(1000 + ms);
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.waitForFunction(() => document.querySelector('.brand.show'), null, { polling: 50 });
    await page.evaluate(() => {
      const song = document.querySelector('#song');
      const svg = document.querySelector('#portrait-title svg');
      const animations = document.getAnimations();
      svg.pauseAnimations();
      for (const animation of animations) animation.pause();

      // FFmpeg adds the original audio. Drive the real meter with the same timestamps.
      let seconds = 0;
      Object.defineProperties(song, {
        currentTime: { get: () => seconds },
        paused: { value: true, writable: true },
      });
      window.seekFrame = ([ms, audio]) => {
        seconds = ms / 1000;
        if (audio && song.paused) {
          song.paused = false;
          song.dispatchEvent(new Event('play'));
        }
        window.drawFrame(ms);
        svg.setCurrentTime(seconds);
        for (const animation of animations) animation.currentTime = ms;
      };
    });

    const cdp = await page.context().newCDPSession(page);
    const frames = video ? 12 * fps : 190;
    for (let frame = 0; frame < frames; frame++) {
      await page.evaluate(args => window.seekFrame(args), [frame * 1000 / fps, video || frame > 120]);
      if (errors.length) throw errors[0];
      if (!video && frame !== 120 && frame !== frames - 1) continue;
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      const png = Buffer.from(data, 'base64');
      if (video) {
        const rgba = await sharp(png).ensureAlpha().raw().toBuffer();
        if (!process.stdout.write(rgba)) await once(process.stdout, 'drain');
      } else {
        require('node:fs').writeFileSync(width + (frame === 120 ? '' : 'a') + '.png', png);
      }
    }
  } finally {
    await browser.close();
  }
}

render().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
