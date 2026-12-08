import { ArrowLeft, Compass, Search } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap inner-page not-found">
      <div className="not-found-panel frame">
        <Compass className="not-found-compass" size={230} strokeWidth={0.45} aria-hidden="true" />
        <span className="not-found-code" aria-hidden="true">404</span>
        <h1>Страница не найдена</h1>
        <p>Проверьте адрес или найдите нужную публикацию через поиск.</p>
        <div className="not-found-actions">
          <Link className="button button-primary" href="/"><ArrowLeft size={20} aria-hidden="true" /> На главную</Link>
          <Link className="button button-outline" href="/search"><Search size={19} aria-hidden="true" /> Поиск</Link>
        </div>
      </div>
    </div>
  );
}
