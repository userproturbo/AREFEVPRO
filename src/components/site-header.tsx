"use client";

import { Bookmark, Menu, Search, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { Section } from "@/content/model";
import { sectionPath } from "@/lib/format";
import type { ProfileRole } from "@/lib/profile";
import { ProfileDialog } from "./profile-dialog";
import { SectionIcon } from "./section-icon";
import { Wordmark } from "./wordmark";

export function SiteHeader({ sections, role }: { sections: readonly Section[]; role: ProfileRole | null }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const profile = useRef<HTMLDialogElement>(null);
  const closeMenu = () => menu.current?.removeAttribute("open");

  const sectionLinks = sections.map((section) => (
    <Link
      key={section.slug}
      href={sectionPath(section.slug)}
      aria-current={pathname === sectionPath(section.slug) ? "page" : undefined}
    >
      <SectionIcon icon={section.icon} size={29} />
      {section.title}
    </Link>
  ));

  return (
    <header className="site-header">
      <div className="wrap topbar">
        <Link href="/" className="brand-link" aria-label="AREFEVPRO, главная" onClick={closeMenu}>
          <Wordmark />
        </Link>
        <nav className="desktop-nav" aria-label="Тематические разделы">
          {sectionLinks}
        </nav>
        <div className="header-actions">
          <Link className="icon-control" href="/search" aria-label="Поиск" onClick={closeMenu}>
            <Search aria-hidden="true" />
          </Link>
          <Link className="icon-control" href="/bookmarks" aria-label="Закладки" onClick={closeMenu}>
            <Bookmark aria-hidden="true" />
          </Link>
          <button
            className="icon-control profile-trigger"
            type="button"
            aria-label="Профиль"
            aria-haspopup="dialog"
            onClick={() => { closeMenu(); profile.current?.showModal(); }}
          >
            <UserRound aria-hidden="true" />
          </button>
          <details
            ref={menu}
            className="mobile-menu"
            onKeyDown={(event) => {
              if (event.key === "Escape" && menu.current?.open) {
                closeMenu();
                menu.current.querySelector("summary")?.focus();
              }
            }}
          >
            <summary className="icon-control" aria-label="Меню">
              <Menu className="menu-open-icon" aria-hidden="true" />
              <X className="menu-close-icon" aria-hidden="true" />
            </summary>
            <nav className="mobile-nav" aria-label="Мобильная навигация" onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a")) closeMenu();
            }}>
              {sectionLinks}
              <Link href="/posts" aria-current={pathname === "/posts" ? "page" : undefined}>
                Все публикации
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  menu.current?.querySelector("summary")?.focus();
                  profile.current?.showModal();
                }}
              >
                <UserRound size={23} strokeWidth={1.5} aria-hidden="true" /> Профиль
              </button>
            </nav>
          </details>
        </div>
      </div>
      <ProfileDialog dialog={profile} role={role} />
    </header>
  );
}
