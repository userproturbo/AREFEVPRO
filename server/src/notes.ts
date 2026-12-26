import { Prisma, PrismaClient } from './generated/prisma/client.js';

export const MAX_TEXT = 10_000;
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const invalidText = /[\u0000\uD800-\uDFFF]/u;
const output = { id: true, text: true, createdAt: true, updatedAt: true, revision: true } as const;

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}
function invalid(message = 'Некорректные данные запроса.'): never {
  throw new ApiError(400, 'INVALID_REQUEST', message);
}
export function fields(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const object = value as Record<string, unknown>;
  if (Object.keys(object).some(key => !allowed.includes(key))) invalid();
  return object;
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || Array.from(value).length > MAX_TEXT || invalidText.test(value)) {
    invalid('Введите непустой текст длиной до 10 000 символов Unicode.');
  }
  return value;
}
function uuid(value: unknown): string {
  if (typeof value !== 'string' || !uuidPattern.test(value)) invalid();
  return value.toLowerCase();
}
function cursorOf(note: { createdAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify([note.createdAt.toISOString(), note.id])).toString('base64url');
}
function pagination(data: Record<string, unknown>, fromQuery: boolean) {
  const raw = data.limit;
  const limit = raw === undefined ? 30 : (fromQuery && typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw);
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 100) invalid('Размер страницы должен быть от 1 до 100.');
  let after: Prisma.NoteWhereInput | undefined;
  if (data.cursor !== undefined) {
    if (typeof data.cursor !== 'string' || data.cursor.length > 200 || !/^[\w-]+$/.test(data.cursor)) invalid('Некорректный курсор.');
    try {
      const decoded = JSON.parse(Buffer.from(data.cursor, 'base64url').toString('utf8'));
      if (!Array.isArray(decoded) || decoded.length !== 2 || typeof decoded[0] !== 'string') invalid();
      const createdAt = new Date(decoded[0]);
      if (createdAt.toISOString() !== decoded[0]) invalid();
      const id = uuid(decoded[1]);
      after = { OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }] };
    } catch { invalid('Некорректный курсор.'); }
  }
  return { limit, after };
}

export function notesService(db: PrismaClient, ownerId: string) {
  async function create(body: unknown) {
    const data = fields(body, ['text', 'requestId']);
    const value = text(data.text), requestId = uuid(data.requestId);
    try {
      const note = await db.note.create({ data: { ownerId, requestId, text: value }, select: output });
      return { note, created: true };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      // PostgreSQL resolves the uniqueness race before the losing insert returns.
      const note = await db.note.findUnique({ where: { ownerId_requestId: { ownerId, requestId } }, select: output });
      if (!note) throw error;
      if (note.text !== value) throw new ApiError(409, 'REPEAT_CONFLICT', 'Этот ключ уже использован для другого текста.');
      return { note, created: false };
    }
  }
  async function list(body: unknown, search = false) {
    const data = fields(body, search ? ['query', 'limit', 'cursor'] : ['limit', 'cursor']);
    const { limit, after } = pagination(data, !search);
    // Prisma uses ILIKE on PostgreSQL. Escape its wildcard characters for literal substring searches.
    const filter: Prisma.NoteWhereInput = search ? {
      ownerId, text: { contains: text(data.query).replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' },
    } : { ownerId };
    const [rows, total] = await db.$transaction([
      db.note.findMany({ where: after ? { AND: [filter, after] } : filter,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1, select: output }),
      db.note.count({ where: filter }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const items = rows.slice(0, limit);
    return { items, total, nextCursor: rows.length > limit ? cursorOf(items[items.length - 1]) : null };
  }
  async function get(id: unknown) {
    const note = await db.note.findFirst({ where: { id: uuid(id), ownerId }, select: output });
    if (!note) throw new ApiError(404, 'NOT_FOUND', 'Заметка не найдена.');
    return note;
  }
  return { create, list, get };
}
