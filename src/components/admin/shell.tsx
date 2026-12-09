import { Plus } from "lucide-react";
import { AdminNavigation } from "./navigation";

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
        <AdminNavigation active={active} />
        <div className="dashboard-body">{children}</div>
      </div>
    </div>
  );
}
