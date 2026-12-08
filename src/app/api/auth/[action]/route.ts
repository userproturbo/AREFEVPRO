import { APIError } from "better-auth/api";
import { roleProfiles } from "@/lib/profile";
import { getDatabase } from "@/server/db";
import { getAuth, readAuthSettings } from "@/server/auth/config";
import { isValidEmail, MAX_PASSWORD_LENGTH, normalizeEmail } from "@/server/auth/credentials";
import { allowLogin } from "@/server/auth/login-limit";
import { getActiveUser } from "@/server/auth/session";

const noStore = { "Cache-Control": "private, no-store" };
const invalidCredentials = { error: "Неверный email или пароль." };
const unavailable = { error: "Сервис входа временно недоступен. Попробуйте позже." };

function respond(body: object, status = 200, authHeaders?: Headers) {
  const headers = new Headers(noStore);
  for (const cookie of authHeaders?.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
}

async function readCredentials(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" || !request.body) {
    return null;
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    const body = JSON.parse(text + decoder.decode());
    if (typeof body?.email !== "string" || typeof body?.password !== "string") return null;
    const email = normalizeEmail(body.email);
    const password: string = body.password;
    return isValidEmail(email) && password.length > 0 && password.length <= MAX_PASSWORD_LENGTH
      ? { email, password }
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/auth/[action]">) {
  const { action } = await params;
  if (action !== "sign-in" && action !== "sign-out") {
    return respond({ error: "Действие недоступно." }, 404);
  }

  try {
    const settings = readAuthSettings();
    if (request.headers.get("origin") !== settings.origin) {
      return respond({ error: "Запрос отклонён. Обновите страницу и попробуйте снова." }, 403);
    }

    const database = getDatabase();
    if (action === "sign-out") {
      const auth = getAuth();
      const current = await auth.api.getSession({ headers: request.headers });
      if (current) await database.session.deleteMany({ where: { id: current.session.id, userId: current.user.id } });
      // The session has already been revoked with database errors propagated.
      const { headers } = await auth.api.signOut({ headers: new Headers(), returnHeaders: true });
      return respond({ next: "/" }, 200, headers);
    }

    const body = await readCredentials(request);
    if (!body) return respond(invalidCredentials, 400);
    if (!await allowLogin(database, body.email, settings.secret)) {
      return respond({ error: "Слишком много попыток. Попробуйте через несколько минут." }, 429);
    }

    const { headers, response } = await getAuth().api.signInEmail({ body, returnHeaders: true });
    const user = await getActiveUser(response.user.id);
    if (!user) {
      await database.session.deleteMany({ where: { token: response.token } });
      return respond(invalidCredentials, 401);
    }
    return respond({ next: roleProfiles[user.role].path }, 200, headers);
  } catch (error) {
    if (error instanceof APIError && (error.status === "UNAUTHORIZED" || error.status === "BAD_REQUEST")) {
      return respond(invalidCredentials, 401);
    }
    console.error("[auth] Authentication operation failed.");
    return respond(unavailable, 503);
  }
}
