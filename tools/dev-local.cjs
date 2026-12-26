'use strict';
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { root, setup, load, command, compose, succeeded, checkDocker, verifyBinding, lock } = require('./local-env.cjs');
const { startCombined } = require('./dev-all.cjs');
const localHeader = 'x-arefevpro-request';
const proxyHeader = 'x-arefevpro-proxy';
function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major !== 24 || minor < 11) throw Error('Для локального API требуется Node.js 24 LTS (24.11+). Выполните nvm use 24.');
}
async function freePort(port) {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', () => reject(Error(`Порт 127.0.0.1:${port} занят. Остановите свой прежний сервер либо явно настройте свободный порт.`)));
    server.listen(port, '127.0.0.1', () => server.close(resolve));
  });
}
function runServerTool(args, env, message) {
  succeeded(command('npm', ['--prefix', 'server', ...args], { env: { ...env, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: 'true' }, timeout: 90_000 }), message);
}
async function waitReady(settings, proxyToken, child) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline && child.exitCode === null && child.signalCode === null && !child.startupFailed) {
    try {
      const response = await fetch(`http://127.0.0.1:${settings.apiPort}/api/v1/ready`, {
        headers: { [localHeader]: 'studio', [proxyHeader]: proxyToken }, signal: AbortSignal.timeout(3000),
      });
      if (response.ok) return;
      await response.body?.cancel();
    } catch { /* Retry a bounded number of times while the process starts. */ }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw Error('API или актуальная схема БД недоступны. Проверьте PostgreSQL и миграции.');
}
async function stopChild(child) {
  if (!child || !child.pid || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
  try { await exited; } finally { clearTimeout(timer); }
}
async function startLocal(settings = load()) {
  checkNode();
  const version = checkDocker();
  const unlock = lock(settings);
  let app, child, startedDb = false, closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    try { await app?.close(); } finally {
      try { await stopChild(child); } finally {
        if (startedDb) {
          const result = compose(settings, ['stop', 'db'], { timeout: 30_000 });
          if (result.status !== 0) console.error('Не удалось остановить собственный контейнер. Используйте команду stop:local.');
        }
        unlock();
      }
    }
  };
  try {
    for (const port of [settings.sitePort, settings.studioPort, settings.apiPort]) await freePort(port);
    const running = succeeded(compose(settings, ['ps', '-q', '--status', 'running', 'db']), 'Не удалось проверить состояние Compose.');
    if (!running) await freePort(settings.dbPort);
    startedDb = !running;
    succeeded(compose(settings, ['up', '-d', '--no-recreate', '--wait', '--wait-timeout', '60', 'db'], { timeout: 180_000 }), 'Не удалось запустить PostgreSQL. Проверьте Docker, свободный порт и образ; том оставлен на месте.');
    verifyBinding(settings);
    runServerTool(['run', 'migrate'], { ...process.env, DATABASE_URL: settings.databaseURL('migrator') }, 'Миграции не применены. Проверьте конфигурацию и готовность PostgreSQL.');
    runServerTool(['run', 'build'], process.env, 'Сборка API не удалась. Выполните npm --prefix server ci, затем npm --prefix server run build.');
    const proxyToken = randomBytes(32).toString('hex');
    const authorOrigin = `http://127.0.0.1:${settings.studioPort}`;
    child = spawn(process.execPath, [path.join(root, 'server', 'dist', 'main.js')], {
      cwd: root, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env,
        DATABASE_URL: settings.databaseURL('app'), AREFEVPRO_OWNER_ID: settings.ownerId,
        AREFEVPRO_API_PORT: String(settings.apiPort), AREFEVPRO_AUTHOR_ORIGIN: authorOrigin, AREFEVPRO_PROXY_TOKEN: proxyToken },
    });
    child.once('error', () => { child.startupFailed = true; });
    await waitReady(settings, proxyToken, child);
    app = await startCombined(root, { sitePort: settings.sitePort, studioPort: settings.studioPort, apiProxy: { port: settings.apiPort, token: proxyToken } });
    return { ...app, close, child, settings, version, startedDb };
  } catch (error) { await close(); throw error; }
}
module.exports = { startLocal, checkNode };
if (require.main === module) {
  if (process.argv.includes('--setup')) {
    try { checkNode(); console.log(setup()); } catch (error) { console.error(error.message); process.exitCode = 1; }
  } else if (process.argv.includes('--stop')) {
    try { const settings = load(); const unlock = lock(settings); try { succeeded(compose(settings, ['stop', 'db']), 'Не удалось остановить PostgreSQL.'); console.log('PostgreSQL остановлен. Том сохранён.'); } finally { unlock(); } }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  } else {
    let app, stopping = false;
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stopping = true; void app?.close(); });
    startLocal().then(async result => {
      app = result;
      if (stopping) return app.close();
      console.log(`Режим: Studio с постоянными заметками. Docker ${app.version}, PostgreSQL готова.`);
      console.log(`Сайт     ${app.config.site}/`);
      console.log(`Studio   ${app.config.author}/studio/`);
      console.log(`Проект   ${app.config.author}/#projects/arefevpro`);
      console.log(`Журнал   ${app.config.author}/#journal`);
      if (app.settings.studioPort !== 3005) console.log('Внимание: другой авторский порт использует отдельное хранилище редакторов браузера.');
      console.log('Ctrl+C — остановить серверы. Постоянный том сохраняется.');
    }).catch(error => { console.error(error.message); process.exitCode = 1; });
  }
}
