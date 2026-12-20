const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const build = require('./build.cjs');

function createDevServer(root, { journalEditor = false } = {}) {
  const clients = new Set();
  let html, readerHTML, version, timer;

  function rebuild() {
    const offline = build(root, { journalEditor });
    if (journalEditor) readerHTML = build(root, { writeIndex: false });
    version = randomUUID();
    // Only the HTTP response includes the reload client.
    const client = `<script>
      const updates = new EventSource('/__updates');
      updates.onmessage = event => {
        if (event.data !== '${version}') location.reload();
      };
    </script>`;
    html = offline.replace('</body>', () => client + '</body>');
    for (const response of clients) response.write(`data: ${version}\n\n`);
  }

  function scheduleBuild() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        rebuild();
        console.log('Обновлён index.html');
      } catch (error) {
        console.error('Ошибка сборки:', error.message);
      }
    }, 100);
  }

  const server = http.createServer((request, response) => {
    const route = request.url.split('?')[0];
    response.setHeader('Cache-Control', 'no-store');
    if (route === '/' || route === '/index.html') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(html);
    } else if (route === '/__project-reader' && journalEditor && request.method === 'GET') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(readerHTML);
    } else if (route === '/__updates') {
      response.setHeader('Content-Type', 'text/event-stream');
      // Send the current version on reconnect, too, in case a rebuild was missed.
      response.write(`data: ${version}\n\n`);
      clients.add(response);
      response.on('close', () => clients.delete(response));
    } else {
      response.writeHead(route === '/favicon.ico' ? 204 : 404).end();
    }
  });

  server.once('listening', () => {
    const watchers = ['src', 'assets'].map(dir => fs.watch(path.join(root, dir), scheduleBuild));
    server.once('close', () => {
      clearTimeout(timer);
      for (const watcher of watchers) watcher.close();
    });
    rebuild();
  });
  return server;
}

module.exports = createDevServer;
if (require.main === module) {
  const journalEditor = process.argv.includes('--journal-editor');
  const portIndex = process.argv.indexOf('--port');
  const port = portIndex === -1 ? (journalEditor ? 3005 : 3003) : Number(process.argv[portIndex + 1]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Некорректный локальный порт');
  const server = createDevServer(path.resolve(__dirname, '..'), { journalEditor });
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? `Порт 127.0.0.1:${port} уже занят.` : error.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => console.log(`AREFEVPRO http://127.0.0.1:${port}/${journalEditor ? '#journal (локальный редактор)' : ''}`));
}
