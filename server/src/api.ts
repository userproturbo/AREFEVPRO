import Fastify from 'fastify';
import { PrismaClient } from './generated/prisma/client.js';
import { ApiError, notesService } from './notes.js';

export const BODY_LIMIT = 128 * 1024;
export const LOCAL_HEADER = 'x-arefevpro-request';
export const PROXY_HEADER = 'x-arefevpro-proxy';
const migration = '20261221000000_notes';
export interface ApiConfig { host: string; authorOrigin: string; proxyToken: string; ownerId: string }

export function createApi(db: PrismaClient, config: ApiConfig) {
  const app = Fastify({ logger: false, bodyLimit: BODY_LIMIT, requestTimeout: 10_000, connectionTimeout: 10_000 });
  const notes = notesService(db, config.ownerId);
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store').header('Cross-Origin-Resource-Policy', 'same-origin').header('X-Content-Type-Options', 'nosniff');
    const { host, origin, 'sec-fetch-site': fetchSite } = request.headers;
    if (host !== config.host || request.headers[PROXY_HEADER] !== config.proxyToken || request.headers[LOCAL_HEADER] !== 'studio' ||
        (origin !== undefined && origin !== config.authorOrigin) || (fetchSite !== undefined && fetchSite !== 'same-origin')) {
      throw new ApiError(403, 'FORBIDDEN', 'Доступ разрешён только локальной Studio.');
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      if (origin !== config.authorOrigin) throw new ApiError(403, 'FORBIDDEN', 'Источник запроса не разрешён.');
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
        throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Требуется application/json.');
      }
    }
  });
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) return reply.code(error.status).send({ error: { code: error.code, message: error.message } });
    // Never echo Prisma errors, raw requests, validation input, or connection strings.
    const status = error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : undefined;
    if (status === 413) return reply.code(413).send({ error: { code: 'BODY_TOO_LARGE', message: 'Запрос слишком большой.' } });
    if (status === 400 || status === 415) return reply.code(status).send({ error: { code: 'INVALID_REQUEST', message: 'Некорректный формат запроса.' } });
    return reply.code(503).send({ error: { code: 'DATABASE_UNAVAILABLE', message: 'База недоступна. Проверьте запуск PostgreSQL и повторите запрос.' } });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден.' } }));
  app.get('/api/v1/health', async () => ({ status: 'ok' }));
  app.get('/api/v1/ready', async () => {
    const completed = await db.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    if (completed.length !== 1 || completed[0].migration_name !== migration) throw new ApiError(503, 'SCHEMA_UNAVAILABLE', 'Примените подготовленные миграции.');
    await db.$queryRaw`SELECT "id", "ownerId", "text", "createdAt", "updatedAt", "revision", "requestId" FROM "Note" LIMIT 0`;
    return { status: 'ready' };
  });
  app.post('/api/v1/notes', async (request, reply) => {
    const result = await notes.create(request.body);
    return reply.code(result.created ? 201 : 200).send(result.note);
  });
  app.get('/api/v1/notes', async request => notes.list(request.query));
  app.get<{ Params: { id: string } }>('/api/v1/notes/:id', async request => notes.get(request.params.id));
  app.post('/api/v1/notes/search', async request => notes.list(request.body, true));
  return app;
}
