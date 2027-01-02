// Run from any directory. The offline build only needs the Node.js standard library.
const fs = require('node:fs');
const path = require('node:path');

function build(root = path.resolve(__dirname, '..'), { journalEditor = false, writeIndex = !journalEditor } = {}) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').trim();
  const data = file => fs.readFileSync(path.join(root, 'assets', file)).toString('base64');

  // Use only the bundled artwork. No extra files are needed when opening index.html offline.
  const cardStyles = file => read(file).replace(/url\("(card-(?:frame|orbit|photo)\.svg)"\)/g, (_, name) =>
    'url("data:image/svg+xml;base64,' + Buffer.from(read('src/' + name)).toString('base64') + '")');

  const journalTags = {
    memoryTitle: read('src/memory-title.svg'),
    journalEditorButton: journalEditor ? '<button id="memory-new" class="memory-primary" aria-label="Новая запись" title="Новая запись"><span>Новая запись</span><b aria-hidden="true">+</b></button>' : '',
    journalEditorForm: journalEditor ? read('src/journal-editor.html') : ''
  };
  const journalHTML = read('src/journal.html').replace(/@@(\w+)@@/g, (_, key) => {
    if (!Object.hasOwn(journalTags, key)) throw new Error('Unknown journal template tag: ' + key);
    return journalTags[key];
  });
  const projectHTML = read('src/project-page.html').replace('@@projectAuthorTools@@', () => journalEditor ? '<span id="author-tools"><span id="ap-author-status" role="status"></span></span>' : '');
  const tags = {
    logo: read('assets/AREFEVPRO.svg')
      .replace('width="1070" height="138"', ''),
    sectionListCSS: cardStyles('src/section-list.css'),
    sectionListJS: read('src/section-list.js'),
    particleScrollbar: read('src/particle-scrollbar.js'),
    projectsCSS: read('src/projects.css'),
    projectPageCSS: read('src/project-page.css'),
    projectPageHTML: projectHTML,
    projectPageJS: read('src/project-page.js'),
    projectContent: JSON.stringify(JSON.parse(read('src/project-content.json'))).replace(/</g, '\\u003c'),
    projectScreens: JSON.stringify(['home','projects','journal'].map(screen => Object.fromEntries(['desktop','mobile'].map(type => [type, 'data:image/jpeg;base64,' + data(`arefevpro-screen-${screen}-${type}.jpg`)])))),
    projectEditorHTML: journalEditor ? read('src/project-editor.html') : '',
    projectEditorCSS: journalEditor ? read('src/project-editor.css') : '',
    projectEditorScript: journalEditor ? '<script id="project-editor-code">' + read('src/project-editor-data.js') + '\n' + read('src/project-editor.js') + '</script>' : '',
    hand: data('robot.png'),
    handJS: read('src/robot.js'),
    projectsJS: read('src/projects.js'),
    projectsData: JSON.stringify(JSON.parse(read('src/projects-data.json')).map(project => ({
      ...project, cover: 'data:image/webp;base64,' + data(project.cover)
    }))).replace(/</g, '\\u003c'),
    journalHTML,
    journalCSS: cardStyles('src/journal.css'),
    memoryOrbit: read('src/memory-orbit.js'),
    memoryController: read('src/memory-orbit-controller.js'),
    journalJS: read('src/journal.js'),
    journalEditorScript: journalEditor ? '<script id="memory-editor-code">' + read('src/journal-editor.js') + '</script>' : '',
    memoryData: read('src/memory-examples.json').replace(/</g, '\\u003c'),
    memoryMedia: JSON.stringify(Object.fromEntries(['portrait','snow','ski','turn','moscow','lake','jump','train','flight','sunset','tent'].map(name=>[name,'data:image/webp;base64,'+data('memory-'+name+'.webp')]))),
    photo: data('portrait.png'),
    audio: data('cinematic-02.mp3'),
    pulse: data('pulse.bin'),
    js: read('src/scene.js')
  };
  const html = read('src/base.html').replace(/@@(\w+)@@/g, (_, key) => {
    if (!Object.hasOwn(tags, key)) throw new Error('Unknown template tag: ' + key);
    return tags[key];
  });
  // The explicitly enabled editor is served from memory only.
  if (writeIndex && !journalEditor) fs.writeFileSync(path.join(root, 'index.html'), html);
  return html;
}

module.exports = build;
if (require.main === module) build();
