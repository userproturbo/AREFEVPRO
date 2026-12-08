import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createDatabase } from "../src/server/db";
import { isLoopback } from "../src/server/auth/config";
import { getNewPasswordLengthError, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../src/server/auth/credentials";
import { AccountCreationError, createLocalAccount } from "./auth-users";

async function main() {
  const [mode, roleArgument, ...extra] = process.argv.slice(2);
  const role = mode === "owner" && roleArgument === undefined
    ? "OWNER"
    : mode === "test" && extra.length === 0 && (roleArgument === "EDITOR" || roleArgument === "USER")
      ? roleArgument
      : null;
  if (!role) throw new AccountCreationError("Использование: npm run auth:create-owner или npm run auth:create-test-user -- EDITOR|USER.");
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new AccountCreationError("Для скрытого ввода пароля нужен интерактивный терминал.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !isLoopback(new URL(databaseUrl).hostname)) {
    throw new AccountCreationError("Команда доступна с локальной базой PostgreSQL.");
  }

  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (muted) callback();
      else process.stdout.write(chunk, encoding, callback);
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const abort = new AbortController();
  terminal.on("SIGINT", () => abort.abort());
  const question = (prompt: string) => terminal.question(prompt, { signal: abort.signal });
  const secretQuestion = async (prompt: string) => {
    process.stdout.write(prompt);
    muted = true;
    try {
      return await question("");
    } finally {
      muted = false;
      process.stdout.write("\n");
    }
  };

  const database = createDatabase(databaseUrl);
  try {
    const email = await question("Email: ");
    const name = await question("Отображаемое имя: ");
    console.log(`Введите пароль длиной от ${MIN_PASSWORD_LENGTH} до ${MAX_PASSWORD_LENGTH} символов.`);

    let password: string;
    while (true) {
      password = await secretQuestion("Пароль: ");
      const lengthError = getNewPasswordLengthError(password);
      if (lengthError) {
        console.error(`${lengthError} Попробуйте ещё раз.`);
        continue;
      }

      const confirmation = await secretQuestion("Повторите пароль: ");
      if (password === confirmation) break;
      console.error("Пароли не совпадают. Введите пароль заново.");
    }

    const account = await createLocalAccount(database, { email, name, password, role });
    console.log(account.role === "OWNER"
      ? "Аккаунт владельца создан. Теперь можно войти на сайт через «Профиль»."
      : `Создана учётная запись ${account.role}.`);
  } finally {
    terminal.close();
    await database.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof Error && error.name === "AbortError") {
    console.error("Создание аккаунта отменено.");
    process.exitCode = 130;
    return;
  }
  console.error(error instanceof AccountCreationError
    ? error.message
    : "Не удалось создать аккаунт. Проверьте подключение и применение миграций.");
  process.exitCode = 1;
});
