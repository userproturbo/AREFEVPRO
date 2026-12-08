import { ChevronRight } from "lucide-react";
import Link from "next/link";

export function Breadcrumb({ current, parent }: { current: string; parent?: { title: string; href: string } }) {
  return (
    <nav className="breadcrumb" aria-label="Хлебные крошки">
      <ol>
        <li><Link href="/">Главная</Link></li>
        {parent && <li><ChevronRight size={14} aria-hidden="true" /><Link href={parent.href}>{parent.title}</Link></li>}
        <li><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{current}</span></li>
      </ol>
    </nav>
  );
}
