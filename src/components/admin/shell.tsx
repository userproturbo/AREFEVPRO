import { ChevronDown, Menu, Plus } from "lucide-react";
import Link from "next/link";

const navigation = [
  { href: "/admin", label: "Обзор сайта" },
  { href: "/admin/posts", label: "Публикации" },
  { href: "/admin/posts?status=DRAFT", label: "Черновики" },
  { href: "/admin/sections", label: "Тематические разделы" },
];

const plannedSections = ["Медиатека", "Личные материалы", "Пользователи", "Комментарии", "ИИ и автоматизации", "Настройки"];

export function CreateContentLink({ kind }: { kind: "posts" | "sections" }) {
  return (
    <a className="button button-primary" href={`/admin/${kind}/new`}>
      <Plus size={18} aria-hidden="true" /> {kind === "posts" ? "Создать публикацию" : "Создать раздел"}
    </a>
  );
}

export function AdminShell({ title, active, actions, children }: {
  title: string;
  active: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`wrap inner-page cms${active === "/admin" ? " cms-overview" : ""}`}>
      <header className="page-intro dashboard-intro">
        <h1>{title}</h1>
        {actions && <div className="cms-actions">{actions}</div>}
      </header>
      <div className="admin-layout">
        <aside className="account-panel admin-sidebar">
          <details className="cms-navigation">
            <summary><Menu size={18} aria-hidden="true" />Панель управления<ChevronDown size={16} aria-hidden="true" /></summary>
          <nav aria-label="Панель управления">
            {navigation.map(({ href, label }) => (
              <Link href={href} key={href} prefetch={false} aria-current={active === href ? "page" : undefined}>{label}</Link>
            ))}
            {active === "/admin" && <a href="#account-details">Учётная запись</a>}
          </nav>
          {active === "/admin" && <>
            <h2>Запланированные разделы</h2>
            <ul>{plannedSections.map((section) => <li key={section}>{section}</li>)}</ul>
          </>}
          </details>
        </aside>
        <div className="dashboard-body">{children}</div>
      </div>
    </div>
  );
}
