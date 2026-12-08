import type { Metadata } from "next";
import { AccountDetails } from "@/components/account-details";
import { BookmarksList } from "@/components/bookmarks-list";
import { getPosts, getSections } from "@/content/catalog";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Личный кабинет", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const principal = await requireRole("USER");
  const [posts, sections] = await Promise.all([getPosts(), getSections()]);

  return (
    <div className="wrap inner-page">
      <header className="page-intro"><h1>Личный кабинет</h1></header>
      <div className="dashboard-body">
        <AccountDetails principal={principal} />
        <section className="account-panel" aria-labelledby="browser-bookmarks">
          <h2 id="browser-bookmarks">Закладки этого браузера</h2>
          <BookmarksList posts={posts} sections={sections} />
        </section>
      </div>
    </div>
  );
}
