import type { Metadata } from "next";
import { AccountDetails } from "@/components/account-details";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Кабинет редактора", robots: { index: false, follow: false } };

export default async function EditorPage() {
  const principal = await requireRole("EDITOR");

  return (
    <div className="wrap inner-page">
      <header className="page-intro"><h1>Кабинет редактора</h1></header>
      <div className="dashboard-body">
        <AccountDetails principal={principal} />
        <section className="account-panel">
          <h2>Запланированные возможности</h2>
          <p>Создание и редактирование черновиков, к которым владелец предоставит доступ.</p>
        </section>
      </div>
    </div>
  );
}
