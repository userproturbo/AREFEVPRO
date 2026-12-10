"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { LayoutDashboard, Images, FileText, FileClock, Layers, UserRound, PanelLeftClose, PanelLeftOpen, Menu, ChevronDown } from "lucide-react";
import { IconButton } from "./icon-button";
const key = "arefevpro:admin-nav-collapsed";
let memory = false;
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("arefevpro:nav", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("arefevpro:nav", callback); };
}
function snapshot() { try { return localStorage.getItem(key) === "true"; } catch { return memory; } }
const navigation = [
  { href: "/admin", label: "Обзор сайта", icon: LayoutDashboard },
  { href: "/admin/posts", label: "Публикации", icon: FileText },
  { href: "/admin/posts?status=DRAFT", label: "Черновики", icon: FileClock },
  { href: "/admin/sections", label: "Тематические разделы", icon: Layers },
  { href: "/admin/media", label: "Медиатека", icon: Images },
];
export function AdminNavigation({ active }: { active: string }) {
  const collapsed = useSyncExternalStore(subscribe, snapshot, () => false);
  const links = [...navigation, ...(active === "/admin" ? [{ href: "#account-details", label: "Учётная запись", icon: UserRound }] : [])];
  function renderLinks() { return links.map(({ href, label, icon: Icon }) =>
    <Link href={href} key={href} prefetch={false} aria-label={label} title={label} aria-current={active === href ? "page" : undefined}>
      <Icon size={19} aria-hidden="true" /><span>{label}</span>
    </Link>); }
  return <aside className="account-panel admin-sidebar" data-collapsed={collapsed}>
    <div className="cms-desktop-navigation">
      <div className="cms-nav-heading"><span>Управление</span><IconButton label={collapsed ? "Развернуть меню" : "Свернуть меню"}
        icon={collapsed ? PanelLeftOpen : PanelLeftClose} aria-expanded={!collapsed} onClick={() => {
          memory = !collapsed;
          try { localStorage.setItem(key, String(memory)); } catch { /* Session-only preference when storage is unavailable. */ }
          window.dispatchEvent(new Event("arefevpro:nav"));
        }} /></div>
      <nav aria-label="Панель управления">{renderLinks()}</nav>
    </div>
    <details className="cms-navigation cms-mobile-navigation">
      <summary><Menu size={18} aria-hidden="true" />Панель управления<ChevronDown size={16} aria-hidden="true" /></summary>
      <nav aria-label="Панель управления">{renderLinks()}</nav>
    </details>
  </aside>;
}
