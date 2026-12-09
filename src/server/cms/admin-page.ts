import "server-only";

import { headers } from "next/headers";
import { requireRole } from "@/server/auth/session";

export async function adminHeaders() {
  await requireRole("OWNER");
  return headers();
}
