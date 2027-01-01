const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const build = require('./build.cjs');
const labFiles = new Map([
  ['index.html','text/html'], ['lab.css','text/css'],
  ...['app','model','storage','art','board'].map(name=>[name+'.mjs','text/javascript'])
]);

// The combined configuration supplies origins from the actual listening ports. Standalone dev remains unchanged.
function createDevServer(root, { journalEditor = false, local = null } = {}) {
  const clients = new Set();
  let html, readerHTML, version, timer, watchers = [];

  function rebuild() {
    const offline = build(root, { journalEditor });
    if (journalEditor) readerHTML = build(root, { writeIndex: false });
    version = randomUUID();
    // Author pages never reload unasked in combined mode, so an open draft survives source edits.
    const updateAction = local && journalEditor ? `
      if (document.getElementById('studio-reload-note')) return;
      const note = document.createElement('div'); note.id = 'studio-reload-note'; note.setAttribute('role','status');
      note.textContent = 'Исходники обновлены. Сохраните черновик перед обновлением.';
      const button = document.createElement('button'); button.textContent = 'Обновить'; button.onclick = () => location.reload(); note.append(button); document.body.append(note);` : 'location.reload();';
    const client = `<script>
      const updates = new EventSource('/__updates');
      updates.onmessage = event => {
        if (event.data === '${version}') return;
        ${updateAction}
      };
    </script>`;
    html = offline.replace('</body>', () => client + '</body>');
    for (const response of clients) response.write(`data: ${version}\n\n`);
  }
  function localHTML(){
    if(!local?.config)return html;
    const config={...local.config,mode:journalEditor?'author':'site'};
    const get=name=>fs.readFileSync(path.join(root,'studio',name),'utf8');
    const json=JSON.stringify(config).replace(/</g,'\\u003c');
    return html.replace('</head>',()=>`<style id="local-studio-style">${get('site.css')}</style></head>`)
      .replace('</body>',()=>`<script id="local-studio-config" type="application/json">${json}</script><script id="local-studio-bridge">${get('navigation.js')}\n${get('site-bridge.js')}</script></body>`);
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
    try {
      if (local?.apiProxy && local.config && request.headers.host !== new URL(journalEditor ? local.config.author : local.config.site).host) {
        response.writeHead(403).end();
      } else if (route.startsWith('/api/v1/') && journalEditor && local?.apiProxy && local.config) {
        require('./local-api-proxy.cjs').proxyLocalApi(request, response, local.config, local.apiProxy);
      } else if (route === '/' || route === '/index.html') {
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(localHTML());
      } else if (route === '/__project-reader' && journalEditor && request.method === 'GET') {
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(readerHTML);
      } else if (local?.config && journalEditor && request.method === 'GET' && (route === '/studio/' || route === '/studio')) {
        const {buildStudio}=require('./studio-build.cjs');
        response.setHeader('Content-Type','text/html; charset=utf-8');
        response.end(buildStudio(root,{config:local.apiProxy?{...local.config,notesMode:'database'}:local.config,write:false,withLab:true}));
      } else if (local?.config && journalEditor && request.method === 'GET' && (route === '/studio/lab' || route.startsWith('/studio/lab/'))) {
        if (request.headers.host !== new URL(local.config.author).host) return response.writeHead(403).end();
        if (route === '/studio/lab') return response.writeHead(302,{Location:'/studio/lab/'}).end();
        const name = route.slice('/studio/lab/'.length) || 'index.html';
        if (!labFiles.has(name)) return response.writeHead(404).end();
        response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        response.setHeader('X-Content-Type-Options','nosniff');
        response.setHeader('Cross-Origin-Resource-Policy','same-origin');
        response.setHeader('Content-Type',labFiles.get(name)+'; charset=utf-8');
        response.end(fs.readFileSync(path.join(root,'studio','lab',name)));
      } else if (local?.config && journalEditor && request.method === 'GET' && route === '/__studio-health') {
        response.setHeader('Access-Control-Allow-Origin',local.config.site);
        const {buildStudio}=require('./studio-build.cjs');
        buildStudio(root,{config:local.apiProxy?{...local.config,notesMode:'database'}:local.config,write:false});
        response.writeHead(204).end();
      } else if (route === '/__updates') {
        response.setHeader('Content-Type', 'text/event-stream');
        // Send the current version on reconnect, too, in case a rebuild was missed.
        response.write(`data: ${version}\n\n`);
        clients.add(response);
        response.on('close', () => clients.delete(response));
      } else {
        response.writeHead(route === '/favicon.ico' ? 204 : 404).end();
      }
    } catch(error) {
      console.error('Ошибка локального ответа:',error.message);
      if(!response.headersSent)response.writeHead(500).end('Ошибка локальной сборки. Обновите страницу после исправления.');else response.end();
    }
  });
  function cleanup(){
    clearTimeout(timer);
    for(const watcher of watchers)watcher.close();watchers=[];
    for(const response of clients)response.end();clients.clear();
  }
  server.once('listening', () => {
    try {
      rebuild();
      watchers = ['src', 'assets'].map(dir => fs.watch(path.join(root, dir), scheduleBuild));
    } catch(error) {server.initialError=error;cleanup()}
  });
  server.once('close',cleanup);
  // Closing an HTTP server alone waits forever for active EventSource connections.
  server.shutdown=()=>new Promise(resolve=>{
    cleanup();if(!server.listening)return resolve();
    server.close(()=>resolve());server.closeAllConnections();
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
  server.listen(port, '127.0.0.1', () => {
    if(server.initialError){console.error(server.initialError.message);process.exitCode=1;server.shutdown();return}
    console.log(`AREFEVPRO http://127.0.0.1:${port}/${journalEditor ? '#journal (локальный редактор)' : ''}`);
  });
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.shutdown());
}
