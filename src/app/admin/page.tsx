import type { Metadata } from "next";
import { ArrowUpRight, FileCheck, FilePenLine, Layers3 } from "lucide-react";
import Link from "next/link";
import { AccountDetails } from "@/components/account-details";
import { requireRole } from "@/server/auth/session";
import { getDatabase } from "@/server/db";

export const metadata: Metadata = { title: "Панель управления", robots: { index: false, follow: false } };

const plannedSections = [
  "Публикации",
  "Черновики",
  "Тематические разделы",
  "Медиатека",
  "Личные материалы",
  "Пользователи",
  "Комментарии",
  "ИИ и автоматизации",
  "Настройки",
];

export default async function AdminPage() {
  const principal = await requireRole("OWNER");
  const database = getDatabase();
  const [sections, publications, drafts] = await database.$transaction([
    database.section.count(),
    database.publication.count({ where: { status: "PUBLISHED" } }),
    database.publication.count({ where: { status: "DRAFT" } }),
  ], { isolationLevel: "RepeatableRead" });
  const counts = [
    { label: "Разделы", value: sections, icon: Layers3 },
    { label: "Публикации", value: publications, icon: FileCheck },
    { label: "Черновики", value: drafts, icon: FilePenLine },
  ];

  return (
    <div className="wrap inner-page">
      <header className="page-intro dashboard-intro">
        <h1>Панель управления</h1>
        <Link className="button button-outline" href="/">
          На сайт <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </header>
      <div className="admin-layout">
        <div className="dashboard-body">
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
        </div>
        <aside className="account-panel admin-sidebar">
          <nav aria-label="Панель управления">
            <a href="#overview">Обзор сайта</a>
            <a href="#account-details">Учётная запись</a>
          </nav>
          <h2>Запланированные разделы</h2>
          <ul>{plannedSections.map((section) => <li key={section}>{section}</li>)}</ul>
        </aside>
      </div>
    </div>
  );
}
