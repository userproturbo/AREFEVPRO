import type { Metadata } from "next";
import { requireRole } from "@/server/auth/session";
import "./admin.css";
import { AdminBuildInfo } from "@/components/admin/build-info";

export const metadata: Metadata = { title: "Панель управления", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("OWNER");
  return <>{children}<AdminBuildInfo /></>;
}
