import Link from "next/link";
import { Wordmark } from "./wordmark";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-identity">
          <Link href="/" aria-label="AREFEVPRO, главная"><Wordmark /></Link>
          <p>Персональный портал Олега Арефьева</p>
        </div>
        <nav className="footer-nav" aria-label="Ссылки в подвале">
          <Link href="/posts">Публикации</Link>
          <Link href="/search">Поиск</Link>
          <Link href="/bookmarks">Закладки</Link>
        </nav>
        <p className="footer-notice">© 2026 AREFEVPRO <span>Демо-версия</span></p>
      </div>
    </footer>
  );
}
