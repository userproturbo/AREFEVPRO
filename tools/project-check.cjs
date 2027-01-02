'use strict';

const {parseArgs, isDeepStrictEqual} = require('node:util');
const build = require('./build.cjs');
const sharp = require('sharp');
const {scenes, devices, screen, read, json, digest, manifest, contentFile,
  verifyImage, fingerprints, changes} = require('./project-state.cjs');

// The editor validates the data URL and MIME signature. Use sharp for the
// browser Image.decode step so this check works offline without Chromium.
class ProjectImage {
  async decode() {
    const bytes = Buffer.from(this.src.split(',')[1], 'base64');
    const {info} = await sharp(bytes).raw().toBuffer({resolveWithObject:true});
    this.naturalWidth = info.width;
    this.naturalHeight = info.height;
  }
}
const validate = Function('Image', read('src/project-editor-data.js') + '\nreturn validateProjectData')(ProjectImage);

function embedded(html, id) {
  const marker = '<script id="' + id + '" type="application/json">';
  const start = html.indexOf(marker);
  if (start < 0 || html.indexOf(marker, start + 1) >= 0) throw Error('Проверьте #' + id);
  return JSON.parse(html.slice(start + marker.length, html.indexOf('</script>', start)));
}

async function check() {
  const {values} = parseArgs({options:{base:{type:'string', default:'HEAD'}}});
  const data = json(contentFile);
  const validated = await validate(data);
  if (!isDeepStrictEqual(data, validated.data)) throw Error('Неизвестные поля в ' + contentFile);
  if (!data.stages.length) throw Error('История проекта пуста');
  const seen = new Set();
  for (const {title, tag} of data.stages) {
    const key = [tag,title].join(' ').trim().toLowerCase().replace(/\s+/g,' ');
    if (seen.has(key)) throw Error('Повтор этапа — ' + title);
    seen.add(key);
  }
  const errors = [];
  const html = read('index.html').toString();
  if (!isDeepStrictEqual(embedded(html,'ap-data'), data)) errors.push('Устарел #ap-data. Выполните npm run build');
  const screens = embedded(html,'ap-screens');
  if (screens.length !== scenes.length) errors.push('Неверное количество пар в #ap-screens');
  const hashes = fingerprints();
  const saved = manifest();
  for (const [index, scene] of scenes.entries()) {
    const stale = [];
    for (const device of Object.keys(devices)) {
      const file = screen(scene, device);
      try {
        const bytes = read(file);
        await verifyImage(bytes, device);
        if (saved[scene]?.inputs !== hashes[scene] || saved[scene]?.[device] !== digest(bytes))
          stale.push(file);
        if (screens[index]?.[device] !== 'data:image/jpeg;base64,' + bytes.toString('base64'))
          errors.push('В #ap-screens устарел ' + file + '. Выполните npm run build');
      } catch (error) {
        errors.push(file + ' — ' + error.message);
        stale.push(file);
      }
    }
    if (stale.length) errors.push('Переснимите ' + stale.join(', ') + ' → npm run project:screens -- --only ' + scene);
  }
  if (!errors.length && html !== build(undefined,{writeIndex:false}))
    errors.push('Сборка отличается от исходников. Выполните npm run build');
  const diff = changes(values.base);
  if (!diff) console.warn('Git недоступен. Проверка diff пропущена.');
  else if (diff.files.length && !diff.updated) {
    if (saved.review?.key === diff.key && saved.review.reason?.trim())
      console.log('Обоснование для этого diff — ' + saved.review.reason);
    else errors.push('Проверьте историю в ' + contentFile + '. Нет нового или уточнённого этапа для ' + diff.files.join(', '));
  }
  if (errors.length) throw Error(errors.join('\n'));
  console.log('Проверено этапов — ' + data.stages.length + ', ссылок — ' + data.links.length + ', JPEG — 6.');
}

check().catch(error => {console.error(error.message); process.exitCode = 1});
