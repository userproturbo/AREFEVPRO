import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { PrismaClient, UserRole } from "../src/generated/prisma/client";
import { getNewPasswordLengthError, isValidEmail, normalizeEmail } from "../src/server/auth/credentials";

export class AccountCreationError extends Error {}

export async function createLocalAccount(
  database: PrismaClient,
  input: { email: string; name: string; password: string; role: UserRole },
) {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  if (!isValidEmail(email)) throw new AccountCreationError("Укажите корректный email.");
  if (!name || name.length > 120 || /[\p{Cc}]/u.test(name)) {
    throw new AccountCreationError("Укажите имя длиной от 1 до 120 символов без управляющих символов.");
  }
  const lengthError = getNewPasswordLengthError(input.password);
  if (lengthError) throw new AccountCreationError(lengthError);

  const id = randomUUID();
  const password = await hashPassword(input.password);
  return database.$transaction(async (transaction) => {
    // Serialize local account creation so two setup commands cannot both create the first owner.
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(814082601, 1)::text`;
    if (input.role === "OWNER" && await transaction.user.count({ where: { role: "OWNER" } })) {
      throw new AccountCreationError("Владелец уже существует. Учётные записи не изменены.");
    }
    if (await transaction.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new AccountCreationError("Этот email уже используется. Учётные записи не изменены.");
    }
    return transaction.user.create({
      data: {
        id, email, name, role: input.role,
        accounts: { create: { providerId: "credential", accountId: id, password } },
      },
      select: { id: true, role: true },
    });
  });
}
