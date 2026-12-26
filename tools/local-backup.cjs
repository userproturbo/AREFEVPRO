'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { load, outsideRepo, privateDirectory, compose, succeeded, checkDocker, verifyBinding } = require('./local-env.cjs');
function backupPath(filename, existing = false) {
  if (!filename || !path.isAbsolute(filename)) throw Error('Укажите абсолютный путь к дампу вне репозитория.');
  const target = outsideRepo(filename);
  privateDirectory(path.dirname(target));
  if (existing) {
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid())) throw Error('Дамп должен быть обычным приватным файлом владельца с правами 0600.');
    const fd = fs.openSync(target, 'r');
    try { const magic = Buffer.alloc(5); fs.readSync(fd, magic, 0, 5, 0); if (magic.toString() !== 'PGDMP') throw Error('Требуется дамп PostgreSQL custom.'); } finally { fs.closeSync(fd); }
  }
  return target;
}
function backup(settings, filename) {
  checkDocker(); verifyBinding(settings);
  const target = backupPath(filename), fd = fs.openSync(target, 'wx', 0o600);
  let done = false;
  try {
    succeeded(compose(settings, ['exec', '-T', 'db', 'pg_dump', '-U', 'postgres', '-d', 'arefevpro', '-Fc'], { stdio: ['ignore', fd, 'pipe'], timeout: 180_000 }), 'Резервирование не завершено. Проверьте PostgreSQL и свободное место.');
    fs.fsyncSync(fd);done = true;
  } finally { fs.closeSync(fd); if (!done) fs.unlinkSync(target); }
  return target;
}
function fingerprint(settings, database) {
  // The text and all identity/revision fields are compared inside PostgreSQL; only a count and digest leave it.
  const sql = `SELECT count(*)::text || ':' || encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(jsonb_build_array("id","ownerId","text","createdAt","updatedAt","revision","requestId")::text,'UTF8')),'hex'),'' ORDER BY "id"),''),'UTF8')),'hex') FROM "Note"`;
  const result = succeeded(compose(settings, ['exec', '-T', 'db', 'psql', '-X', '-U', 'postgres', '-d', database, '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql]), 'Не удалось проверить содержимое тестовой базы.');
  if (!/^\d+:[a-f0-9]{64}$/.test(result)) throw Error('Не удалось получить контрольную сумму базы.');
  return result;
}
function restoreCheck(settings, filename, trusted) {
  if (!trusted) throw Error('Восстанавливайте только доверенный дамп. Передайте --trusted.');
  checkDocker(); verifyBinding(settings);
  const target = backupPath(filename, true);
  // Never accept a database name from the caller. CREATE DATABASE fails rather than overwriting if it exists.
  const suffix = randomBytes(8).toString('hex');
  const database = 'arefevpro_restore_' + suffix, role = 'arefevpro_restore_' + suffix;
  succeeded(compose(settings, ['exec', '-T', 'db', 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `CREATE ROLE "${role}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`]), 'Не удалось создать изолированную роль восстановления.');
  succeeded(compose(settings, ['exec', '-T', 'db', 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE "${database}" OWNER "${role}"`]), 'Не удалось создать новую тестовую базу.');
  const fd = fs.openSync(target, 'r');
  try {
    succeeded(compose(settings, ['exec', '-T', 'db', 'pg_restore', '-U', role, '-d', database, '--exit-on-error', '--no-owner', '--no-acl'], { stdio: [fd, 'pipe', 'pipe'], timeout: 180_000 }), `Восстановление не завершено. Рабочая БД сохранена; новая тестовая БД ${database} оставлена для диагностики.`);
  } finally { fs.closeSync(fd); }
  const source = fingerprint(settings, 'arefevpro'), restored = fingerprint(settings, database);
  return { database, count: Number(restored.split(':')[0]), identical: source === restored };
}
module.exports = { backup, restoreCheck, fingerprint };
if (require.main === module) {
  try {
    const settings = load(), [mode, filename, flag] = process.argv.slice(2);
    if (mode === 'backup') { backup(settings, filename); console.log('Дамп custom сохранён с правами 0600.'); }
    else if (mode === 'restore') {
      const result = restoreCheck(settings, filename, flag === '--trusted');
      console.log(`Новая тестовая база: ${result.database}. Записей: ${result.count}. Совпадение с текущей исходной базой: ${result.identical ? 'да' : 'нет'}.`);
      if (!result.identical) { console.error('Исходные данные могли измениться после резервирования; повторите проверку на неизменной тестовой базе.'); process.exitCode = 1; }
    } else throw Error('Укажите backup или restore.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
