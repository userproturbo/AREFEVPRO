import "server-only";

import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { roleProfiles, type ProfileRole } from "@/lib/profile";
import { getDatabase } from "../db";
import { COOKIE_PREFIX, getAuth } from "./config";

export function getActiveUser(id: string) {
  return getDatabase().user.findUnique({
    where: { id, status: "ACTIVE" },
    select: { id: true, email: true, name: true, role: true },
  });
}

export async function readPrincipal(requestHeaders: Headers) {
  if (!getSessionCookie(requestHeaders, { cookiePrefix: COOKIE_PREFIX })) return null;
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  return session ? getActiveUser(session.user.id) : null;
}

export type Principal = NonNullable<Awaited<ReturnType<typeof readPrincipal>>>;

export function hasRole(principal: Principal | null, role: ProfileRole) {
  return principal?.role === role;
}

export const getCurrentPrincipal = cache(async () => readPrincipal(await headers()));

export async function requireRole(role: ProfileRole) {
  const principal = await getCurrentPrincipal();
  if (!principal) redirect("/");
  if (!hasRole(principal, role)) redirect(roleProfiles[principal.role].path);
  return principal;
}
