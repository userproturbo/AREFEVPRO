'use strict';
function createNotesClient() {
  async function request(path, { method = 'GET', body, signal } = {}) {
    const timeout = AbortSignal.timeout(12_000);
    const headers = { 'x-arefevpro-request': 'studio' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch('/api/v1/' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store', credentials: 'same-origin', signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw Error('Нет подтверждения от сервера. Проверьте запуск и повторите.');
    }
    let result;
    try { result = await response.json(); } catch { throw Error('Сервер не подтвердил операцию. Повторите запрос.'); }
    if (!response.ok) throw Error(result?.error?.message || 'Локальная база недоступна. Повторите запрос.');
    return result;
  }
  return {
    list(cursor, signal) { const query = new URLSearchParams({ limit: '30' }); if (cursor) query.set('cursor', cursor); return request('notes?' + query, { signal }); },
    count() { return request('notes?limit=1'); },
    search(query, cursor, signal) { return request('notes/search', { method: 'POST', body: { query, ...(cursor ? { cursor } : {}) }, signal }); },
    get(id, signal) { return request('notes/' + encodeURIComponent(id), { signal }); },
    create(attempt) { return request('notes', { method: 'POST', body: attempt }); },
  };
}
