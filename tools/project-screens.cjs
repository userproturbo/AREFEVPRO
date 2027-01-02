'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {parseArgs, isDeepStrictEqual} = require('node:util');
const {chromium} = require('playwright');
const build = require('./build.cjs');
const {root, scenes, devices, screen, read, digest, manifest, manifestFile,
  verifyImage, fingerprints, changes} = require('./project-state.cjs');

const shots = {
  home: {canvas:'portrait-canvas', time:5600},
  projects: {canvas:'hand-canvas', time:4400},
  journal: {canvas:'memory-canvas', time:3200},
};

async function capture(browser, url, scene, device, destination) {
  const {width, height, scale} = devices[device];
  const mobile = device === 'mobile';
  const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor:scale,
    isMobile:mobile, hasTouch:mobile, offline:true, reducedMotion:'no-preference'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {if (message.type() === 'error') errors.push(message.text())});
  try {
    const {canvas, time} = shots[scene];
    await page.clock.install({time: new Date('2027-01-01T00:00:00Z')});
    await page.clock.pauseAt(new Date('2027-01-01T00:00:01Z'));
    // Observe the actual offscreen renderer. A static fallback is not a new robot frame.
    if (scene === 'projects') await page.addInitScript(() => {
      const draw = WebGLRenderingContext.prototype.drawArrays;
      window.robotDraws = 0;
      WebGLRenderingContext.prototype.drawArrays = function(...args) {
        const result = draw.apply(this, args);
        if (!this.isContextLost()) window.robotDraws++;
        return result;
      };
    });
    await page.goto(url + (scene === 'home' ? '' : '#' + scene));
    await page.clock.runFor(16);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('.section-cover img')]
        .filter(image => image.getClientRects().length).map(image => image.decode()));
      if (document.querySelector('#local-studio-config,#owner-menu-button,#ap-edit,#memory-new'))
        throw Error('Для снимков нужна публичная сборка');
    });
    // Poll on Node's clock while the browser clock is frozen for image decoding.
    let ready = false;
    const deadline = Date.now() + 12000;
    while (!ready && Date.now() < deadline) {
      ready = await page.evaluate(id => {
        const target = document.getElementById(id);
        if (target.width <= 300 || !target.getBoundingClientRect().width) return false;
        if (id === 'portrait-canvas') return document.querySelector('.brand.show') !== null;
        const pixels = target.getContext('2d').getImageData(0,0,target.width,target.height).data;
        let bright = 0;
        for (let j = 2; j < pixels.length; j += 80) if (pixels[j] > 95) bright++;
        return bright > 20;
      }, canvas);
      if (!ready) await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (!ready) throw Error('Сцена не загрузилась — ' + scene);
    // Use steps below each scene's delta cap, after its resources have loaded.
    for (let elapsed = 0; elapsed < time; elapsed += 40) await page.clock.fastForward(40);
    await page.evaluate(({scene,canvas,time}) => {
      for (const animation of document.getAnimations()) {
        animation.pause();
        animation.currentTime = time;
      }
      if (scene === 'projects' && !(window.robotDraws > 10)) throw Error('Нет кадров WebGL');
      const target = document.getElementById(canvas);
      const pixels = target.getContext('2d').getImageData(0,0,target.width,target.height).data;
      let bright = 0;
      for (let i = 2; i < pixels.length; i += 40) if (pixels[i] > 130) bright++;
      if (bright < pixels.length / 4000) throw Error('Недостаточно света в сцене ' + scene);
      if (scene !== 'home' && !document.querySelector('#' + scene + ' .section-card'))
        throw Error('Список не загружен');
    }, {scene,canvas,time});
    const bytes = await page.screenshot({path:destination, type:'jpeg', quality:87, fullPage:false});
    if (errors.length) throw Error(errors.join('\n'));
    await verifyImage(bytes, device);
    return bytes;
  } finally {
    await page.close();
  }
}

async function main() {
  const {values} = parseArgs({options:{
    only:{type:'string'}, force:{type:'boolean'}, preview:{type:'boolean'},
    unchanged:{type:'string'}, base:{type:'string', default:'HEAD'},
  }});
  if (values.only !== undefined && !scenes.includes(values.only)) throw Error('--only home|projects|journal');
  const selected = values.only ? [values.only] : scenes;
  const inputs = fingerprints();
  const saved = manifest();
  const matches = (scene,device) => fs.existsSync(path.join(root,screen(scene,device))) &&
    saved[scene]?.[device] === digest(read(screen(scene,device)));
  const files = [];
  const devicesList = Object.keys(devices);
  const pending = selected.filter(scene => values.force || saved[scene]?.inputs !== inputs[scene] ||
    !devicesList.every(device => matches(scene,device)));
  if (values.unchanged !== undefined) {
    const diff = changes(values.base);
    if (!diff?.files.length || !values.unchanged.trim() || values.force || values.preview)
      throw Error('Нужны изменения в Git и обоснование без --force или --preview');
    for (const scene of pending) {
      if (!devicesList.every(device => matches(scene, device))) throw Error('Сначала восстановите JPEG — ' + scene);
      saved[scene].inputs = inputs[scene];
      saved[scene].reason = values.unchanged.trim();
    }
    saved.review = {key:diff.key, reason:values.unchanged.trim()};
  } else {
    if (!pending.length) return console.log('Снимки актуальны — ' + selected.join(', '));
    const temp = fs.mkdtempSync(path.join(os.tmpdir(),'arefev-screens-'));
    console.log('Кандидаты — ' + temp);
    const file = path.join(temp,'index.html');
    fs.writeFileSync(file, build(root,{writeIndex:false}));
    const browser = await chromium.launch({channel:'chromium'});
    try {
      for (const scene of pending) {
        const record = {inputs:inputs[scene]};
        for (const device of devicesList) {
          const name = screen(scene,device);
          const bytes = await capture(browser,pathToFileURL(file).href,scene,device,path.join(temp,path.basename(name)));
          record[device] = digest(bytes);
          files.push({name,bytes});
          console.log(name,bytes.length);
        }
        saved[scene] = record;
      }
    } finally {
      await browser.close();
    }
    if (values.preview) return;
    if (!isDeepStrictEqual(inputs,fingerprints())) throw Error('Исходники изменились во время съёмки');
  }
  for (const {name,bytes} of files) fs.writeFileSync(path.join(root,name),bytes);
  fs.writeFileSync(path.join(root,manifestFile),JSON.stringify(saved,null,2) + '\n');
  console.log('Выполните npm run build и npm run project:check');
}

main().catch(error => {console.error(error.message); process.exitCode = 1});
