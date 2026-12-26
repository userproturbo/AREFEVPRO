'use strict';
const http = require('node:http');
const LIMIT = 128 * 1024;
function error(response, status, code, message) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify({ error: { code, message } }));
}
function proxyLocalApi(request, response, config, api) {
  const { host, origin, 'sec-fetch-site': fetchSite, 'x-arefevpro-request': marker } = request.headers;
  if (host !== new URL(config.author).host || marker !== 'studio' ||
      (origin !== undefined && origin !== config.author) || (fetchSite !== undefined && fetchSite !== 'same-origin') ||
      (request.method !== 'GET' && request.method !== 'HEAD' && origin !== config.author)) {
    return error(response, 403, 'FORBIDDEN', 'Доступ разрешён только локальной Studio.');
  }
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return error(response, 405, 'METHOD_NOT_ALLOWED', 'Метод не поддерживается.');
  const contentType = request.headers['content-type'];
  if (request.method === 'POST' && !/^application\/json(?:\s*;|$)/i.test(contentType || '')) return error(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Требуется application/json.');
  if (Number(request.headers['content-length'] || 0) > LIMIT) return error(response, 413, 'BODY_TOO_LARGE', 'Запрос слишком большой.');
  const headers = { 'x-arefevpro-request': 'studio', 'x-arefevpro-proxy': api.token };
  for (const name of ['origin', 'sec-fetch-site', 'content-type', 'content-length']) if (request.headers[name] !== undefined) headers[name] = request.headers[name];
  const upstream = http.request({ hostname: '127.0.0.1', port: api.port, method: request.method, path: request.url, headers, timeout: 12_000 }, incoming => {
    response.writeHead(incoming.statusCode || 503, {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
    });
    incoming.on('error', () => response.destroy());
    incoming.pipe(response);
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => {
    if (!response.headersSent) error(response, 503, 'API_UNAVAILABLE', 'Локальный API недоступен. Проверьте запуск npm run dev:local.');
    else response.destroy();
  });
  request.on('aborted', () => upstream.destroy());
  response.on('close', () => upstream.destroy());
  request.pipe(upstream);
}
module.exports = { proxyLocalApi };
