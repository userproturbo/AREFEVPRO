import { ArrowUpRight, FileCheck, FilePenLine, Layers3 } from "lucide-react";
import Link from "next/link";
import { headers } from "next/headers";
import { AccountDetails } from "@/components/account-details";
import { AdminShell, CreateContentLink } from "@/components/admin/shell";
import { requireRole } from "@/server/auth/session";
import { getOverview } from "@/server/cms/operations";

export default async function AdminPage() {
  const principal = await requireRole("OWNER");
  const [sections, publications, drafts] = await getOverview(await headers());
  const counts = [
    { label: "Разделы", value: sections, icon: Layers3 },
    { label: "Публикации", value: publications, icon: FileCheck },
    { label: "Черновики", value: drafts, icon: FilePenLine },
  ];

  return (
    <AdminShell title="Панель управления" active="/admin" actions={<>
      <CreateContentLink kind="posts" />
      <CreateContentLink kind="sections" />
      <Link className="button button-outline" href="/">
        На сайт <ArrowUpRight size={18} aria-hidden="true" />
      </Link>
    </>}>
      <section aria-labelledby="overview" className="account-panel">
        <h2 id="overview">Обзор сайта</h2>
        <dl className="admin-stats">
          {counts.map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <Icon size={23} strokeWidth={1.6} aria-hidden="true" />
              <dt>{label}</dt>
              <dd>{value.toLocaleString("ru-RU")}</dd>
            </div>
          ))}
        </dl>
      </section>
      <AccountDetails principal={principal} />
    </AdminShell>
  );
}
