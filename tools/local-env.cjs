'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const password = () => randomBytes(32).toString('hex');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function port(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw Error(`Некорректный ${name}.`);
  return value;
}
function outsideRepo(filename) {
  const target = path.resolve(filename);
  if (target === root || target.startsWith(root + path.sep)) throw Error('Конфигурация и резервные копии должны находиться вне репозитория.');
  return target;
}
function privateDirectory(dir) {
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid())) {
    throw Error('Требуется приватный каталог владельца с правами 0700.');
  }
  outsideRepo(fs.realpathSync(dir));
}
function configurationDir() {
  return outsideRepo(process.env.AREFEVPRO_LOCAL_DIR || path.join(os.homedir(), '.local', 'share', 'arefevpro', 'studio-02a'));
}
function setup() {
  const dir = configurationDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  privateDirectory(dir);
  const filename = path.join(dir, 'secrets.json');
  try {
    fs.writeFileSync(filename, JSON.stringify({ admin: password(), migrator: password(), app: password(), ownerId: randomUUID() }) + '\n', { flag: 'wx', mode: 0o600 });
    return 'Создана приватная конфигурация.';
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    load();
    return 'Приватная конфигурация уже существует и сохранена.';
  }
}
function load() {
  const dir = configurationDir();
  try { privateDirectory(dir); } catch (error) {
    if (error.code === 'ENOENT') throw Error('Сначала npm run setup:local.');
    throw error;
  }
  const filename = path.join(dir, 'secrets.json');
  let stat;
  try { stat = fs.lstatSync(filename); } catch { throw Error('Сначала npm run setup:local.'); }
  if (!stat.isFile() || (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid())) throw Error('Файл конфигурации должен принадлежать владельцу и иметь права 0600.');
  let secrets;
  try { secrets = JSON.parse(fs.readFileSync(filename, 'utf8')); } catch { throw Error('Некорректная приватная конфигурация.'); }
  if (!secrets || !['admin', 'migrator', 'app'].every(key => typeof secrets[key] === 'string' && /^[a-f0-9]{64}$/.test(secrets[key])) || !uuid.test(secrets.ownerId || '')) throw Error('Некорректная приватная конфигурация.');
  const project = process.env.AREFEVPRO_COMPOSE_PROJECT || 'arefevpro-studio-02a';
  if (!/^arefevpro-studio-02a(?:-[a-z0-9-]+)?$/.test(project)) throw Error('Некорректное имя проекта Compose.');
  const dbPort = port('AREFEVPRO_DB_PORT',5438), apiPort = port('AREFEVPRO_API_PORT',3011), sitePort = port('AREFEVPRO_SITE_PORT',3004), studioPort = port('AREFEVPRO_STUDIO_PORT',3005);
  if (new Set([dbPort, apiPort, sitePort, studioPort]).size !== 4) throw Error('Порты должны быть различны.');
  const dockerEnv = { ...process.env, POSTGRES_PASSWORD: secrets.admin, MIGRATION_DB_PASSWORD: secrets.migrator, APP_DB_PASSWORD: secrets.app, AREFEVPRO_DB_PORT: String(dbPort) };
  const databaseURL = role => `postgresql://arefevpro_${role}:${secrets[role]}@127.0.0.1:${dbPort}/arefevpro`;
  return { dir, project, dbPort, apiPort, sitePort, studioPort, ownerId: secrets.ownerId, dockerEnv, databaseURL };
}
function command(executable, args, { env = process.env, timeout = 60_000, input, stdio } = {}) {
  return spawnSync(executable, args, { cwd: root, env, input, stdio: stdio || ['pipe', 'pipe', 'pipe'], timeout, maxBuffer: 8 * 1024 * 1024 });
}
function compose(settings, args, options = {}) {
  return command('docker', ['compose', '-p', settings.project, '-f', path.join(root, 'compose.studio.yml'), ...args], { ...options, env: settings.dockerEnv });
}
function succeeded(result, message) {
  if (result.status !== 0 || result.error) throw Error(message);
  return String(result.stdout || '').trim();
}
function checkDocker() {
  const version = succeeded(command('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 15_000 }), 'Docker Engine недоступен. Запустите Docker Desktop и повторите.');
  if (Number(version.split('.')[0]) < 28 || !/^\d+\./.test(version)) throw Error('Требуется Docker Engine 28 или новее для подтверждённой изоляции loopback.');
  succeeded(command('docker', ['compose', 'version'], { timeout: 15_000 }), 'Docker Compose недоступен.');
  return version;
}
function verifyBinding(settings) {
  const id = succeeded(compose(settings, ['ps', '-q', '--status', 'running', 'db']), 'Не удалось проверить контейнер PostgreSQL.');
  const raw = succeeded(command('docker', ['inspect', '--format', '{{json .NetworkSettings.Ports}}', id]), 'Не удалось проверить публикацию порта PostgreSQL.');
  const bindings = JSON.parse(raw)['5432/tcp'];
  if (!Array.isArray(bindings) || bindings.length !== 1 || bindings[0].HostIp !== '127.0.0.1' || Number(bindings[0].HostPort) !== settings.dbPort) throw Error('Изоляция PostgreSQL не подтверждена. Проверьте конфигурацию Compose.');
}
function lock(settings) {
  const filename = path.join(settings.dir, 'workspace.lock');
  try { fs.writeFileSync(filename, String(process.pid), { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(fs.readFileSync(filename, 'utf8'));
    if (Number.isInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); } catch (e) {
        if (e.code === 'ESRCH') {
          // A stale lock belongs to a process that no longer exists.
          fs.unlinkSync(filename);
          return lock(settings);
        }
      }
    }
    throw Error('Локальное рабочее пространство уже запущено. Остановите его штатно.');
  }
  return () => { if (fs.existsSync(filename) && fs.readFileSync(filename, 'utf8') === String(process.pid)) fs.unlinkSync(filename); };
}
module.exports = { root, outsideRepo, privateDirectory, setup, load, command, compose, succeeded, checkDocker, verifyBinding, lock };
