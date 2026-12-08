import { createHmac } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";

async function consumeAttempt(
  transaction: Prisma.TransactionClient,
  key: string,
  limit: number,
  windowSeconds: number,
  now: Date,
) {
  const bucket = await transaction.loginAttempt.findUnique({ where: { key } });
  if (bucket && bucket.expiresAt > now) {
    if (bucket.count >= limit) return false;
    await transaction.loginAttempt.update({ where: { key }, data: { count: { increment: 1 } } });
  } else {
    const period = { count: 1, expiresAt: new Date(now.getTime() + windowSeconds * 1000) };
    await transaction.loginAttempt.upsert({ where: { key }, update: period, create: { key, ...period } });
  }
  return true;
}

export function allowLogin(database: PrismaClient, email: string, secret: string) {
  const emailKey = createHmac("sha256", secret).update(email).digest("hex");
  return database.$transaction(async (transaction) => {
    // Both buckets are shared by every process. Release the database lock before password verification.
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(814082601, 2)::text`;
    const [{ now }] = await transaction.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS "now"`;
    if (!await consumeAttempt(transaction, "global", 60, 60, now)) return false;
    await transaction.loginAttempt.deleteMany({ where: { expiresAt: { lte: now } } });
    return consumeAttempt(transaction, emailKey, 5, 5 * 60, now);
  });
}
