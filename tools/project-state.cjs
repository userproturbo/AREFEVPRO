'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const scenes = ['home', 'projects', 'journal'];
const devices = {
  desktop: {width: 1440, height: 900, scale: 1},
  mobile: {width: 390, height: 844, scale: 1.5},
};
const contentFile = 'src/project-content.json';
const manifestFile = 'tools/project-screens.json';
const screen = (scene, device) => 'assets/arefevpro-screen-' + scene + '-' + device + '.jpg';
const read = file => fs.readFileSync(path.join(root, file));
const json = file => JSON.parse(read(file));
const digest = data => createHash('sha256').update(data).digest('hex');
const manifest = () => fs.existsSync(path.join(root, manifestFile)) ? json(manifestFile) : {};
const auxiliary = file => /(^|\/)(\.|tests?\/|__tests__\/)|\.md$|\.(test|spec)\./i.test(file);

async function verifyImage(bytes, device) {
  const {width, height, scale} = devices[device];
  const image = sharp(bytes, {failOn: 'warning'});
  const meta = await image.metadata();
  if (meta.format !== 'jpeg' || meta.width !== width * scale || meta.height !== height * scale)
    throw Error('Ожидается JPEG ' + width * scale + ' × ' + height * scale);
  const stats = await image.stats();
  if (stats.channels.every(channel => channel.stdev < 10)) throw Error('Пустой кадр');
}

// A new public source is shared until its scope is known. Detail views never
// appear in these frames. Only catalog fields of the project enter the hash.
function dependencies(file) {
  if (/^assets\/arefevpro-screen-.*\.jpg$/.test(file)) return [];
  if (/^src\/(project-page|project-editor|journal-editor|particle-scrollbar|hand\.|memory-book)/.test(file)) return [];
  if (/^src\/(robot|projects)|^assets\/(robot\.|project-)/.test(file) || file === contentFile) return ['projects'];
  if (/^src\/(memory-|journal)|^assets\/memory-/.test(file)) return ['journal'];
  if (/^src\/(card-|section-list)/.test(file)) return ['projects', 'journal'];
  if (/^assets\/portrait\.|^src\/title\./.test(file)) return ['home'];
  return scenes;
}

function fingerprints() {
  const inputs = Object.fromEntries(scenes.map(scene => [scene, []]));
  const files = ['tools/build.cjs'];
  for (const dir of ['src', 'assets']) {
    for (const file of fs.readdirSync(path.join(root, dir), {recursive:true})) {
      const name = dir + '/' + file;
      if (!auxiliary(name) && fs.statSync(path.join(root, name)).isFile()) files.push(name);
    }
  }
  for (const file of files.sort()) {
    const targets = dependencies(file);
    if (!targets.length) continue;
    const hash = file === contentFile ? digest(JSON.stringify(card(json(file)))) : digest(read(file));
    for (const scene of targets) inputs[scene].push([file, hash]);
  }
  return Object.fromEntries(scenes.map(scene => [scene, digest(JSON.stringify(inputs[scene]))]));
}

function card({name, status, summary}) {
  return {name, status, summary};
}

function git(...args) {
  // The editor supports up to 80 MB of JSON with inline photos.
  return execFileSync('git', args, {cwd:root, encoding:'utf8', maxBuffer:81_000_000, stdio:['ignore','pipe','pipe']});
}

function changes(base) {
  try {
    if (git('rev-parse', '--show-toplevel').trim() !== fs.realpathSync(root)) return null;
  } catch (error) {
    if (error.code === 'ENOENT' || !fs.existsSync(path.join(root,'.git'))) return null;
    throw error;
  }
  const revision = git('rev-parse','--verify','--end-of-options',base + '^{tree}').trim();
  const names = new Set([
    ...git('diff','--no-renames','--name-only','-z',revision,'--').split('\0'),
    ...git('ls-files','--others','--exclude-standard','-z').split('\0'),
  ]);
  const previous = git('ls-tree', '--name-only', revision, '--', contentFile).trim()
    ? JSON.parse(git('show', revision + ':' + contentFile))
    : {stages:[]};
  const files = [...names].filter(file =>
    /^(src|assets|studio|server\/src|server\/prisma)\//.test(file) || /^tools\/(build|dev[^/]*|studio-build)\.cjs$/.test(file)
  ).filter(file => !auxiliary(file) && file !== contentFile && !/^assets\/arefevpro-screen-.*\.jpg$/.test(file));
  const current = json(contentFile);
  if (JSON.stringify(card(previous)) !== JSON.stringify(card(current))) files.push(contentFile);
  const inputs = files.sort().map(file => {
    if (file === contentFile) return [file, card(current)];
    return [file, fs.existsSync(path.join(root,file)) ? digest(read(file)) : null];
  });
  const stageKey = ({tag, title, text}) => JSON.stringify([tag.trim(), title.trim(), text.trim()]);
  const oldStages = new Set(previous.stages.map(stageKey));
  return {files, revision, key:digest(JSON.stringify([revision, inputs])),
    updated:current.stages.some(stage => !oldStages.has(stageKey(stage)))};
}

module.exports = {root, scenes, devices, screen, read, json, digest, manifest, manifestFile,
  contentFile, verifyImage, fingerprints, changes};
