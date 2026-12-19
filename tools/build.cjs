// Run from any directory. The offline build only needs the Node.js standard library.
const fs = require('node:fs');
const path = require('node:path');

function build(root = path.resolve(__dirname, '..')) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').trim();
  const data = file => fs.readFileSync(path.join(root, 'assets', file)).toString('base64');

  const tags = {
    logo: read('assets/AREFEVPRO.svg')
      .replace('width="1070" height="138"', '')
      .replace('<path fill="#2455ff"', '<path class="flash" fill="#2455ff"'),
    title: read('src/title.svg'),
    photo: data('portrait.png'),
    audio: data('cinematic-02.mp3'),
    pulse: data('pulse.bin'),
    js: read('src/scene.js')
  };
  const html = read('src/base.html').replace(/@@(\w+)@@/g, (_, key) => {
    if (!Object.hasOwn(tags, key)) throw new Error('Unknown template tag: ' + key);
    return tags[key];
  });
  fs.writeFileSync(path.join(root, 'index.html'), html);
  return html;
}

module.exports = build;
if (require.main === module) build();
