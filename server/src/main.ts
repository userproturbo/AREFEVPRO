import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { createApi } from './api.js';
import { uuidPattern } from './notes.js';

const env = process.env;
const port = Number(env.AREFEVPRO_API_PORT);
const authorOrigin = env.AREFEVPRO_AUTHOR_ORIGIN || '';
const ownerId = env.AREFEVPRO_OWNER_ID || '';
const proxyToken = env.AREFEVPRO_PROXY_TOKEN || '';
if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^http:\/\/127\.0\.0\.1:\d+$/.test(authorOrigin) ||
    !uuidPattern.test(ownerId) || !/^[a-f0-9]{64}$/.test(proxyToken) || !env.DATABASE_URL) {
  console.error('Ошибка локальной конфигурации API. Запустите через npm run dev:local.');
  process.exit(1);
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL, max: 4, connectionTimeoutMillis: 2500, idleTimeoutMillis: 10_000, statement_timeout: 8000 }), log: [] });
const app = createApi(db, { host: `127.0.0.1:${port}`, authorOrigin, ownerId, proxyToken });
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  await app.close();
  await db.$disconnect();
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void stop().catch(() => { process.exitCode = 1; }); });
try {
  await app.listen({ port, host: '127.0.0.1' });
  console.log('Локальный API запущен.');
} catch {
  console.error('Не удалось запустить локальный API. Проверьте внутренний порт.');
  await stop();
  process.exitCode = 1;
}
