import { betterAuth } from "better-auth/minimal";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import type { PrismaClient } from "../../generated/prisma/client";
import { getDatabase } from "../db";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./credentials";

export const COOKIE_PREFIX = "arefevpro";

export function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function readAuthSettings(env = process.env) {
  const secret = env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must contain at least 32 characters.");

  const configuredOrigin = env.AUTH_ORIGIN || (env.NODE_ENV === "production" ? undefined : "http://localhost:3000");
  if (!configuredOrigin) throw new Error("AUTH_ORIGIN is required in production.");
  const origin = new URL(configuredOrigin);
  if (
    origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
    (origin.protocol !== "https:" && !(origin.protocol === "http:" && isLoopback(origin.hostname)))
  ) {
    throw new Error("AUTH_ORIGIN must be an HTTPS origin or an HTTP loopback origin for local testing.");
  }
  return { origin: origin.origin, secret };
}

export function createAuth(database: PrismaClient, settings: ReturnType<typeof readAuthSettings>) {
  return betterAuth({
    appName: "AREFEVPRO",
    baseURL: settings.origin,
    secret: settings.secret,
    database: prismaAdapter(database, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    session: {
      expiresIn: 12 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: settings.origin.startsWith("https:"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      ipAddress: { disableIpTracking: true },
      database: { generateId: "uuid" },
    },
    // Login is limited atomically by the application's PostgreSQL limiter.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: { disabled: true },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await database.user.findUnique({
              where: { id: session.userId },
              select: { status: true },
            });
            return user?.status === "ACTIVE";
          },
        },
      },
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  auth ??= createAuth(getDatabase(), readAuthSettings());
  return auth;
}
