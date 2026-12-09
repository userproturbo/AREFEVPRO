"use client";
import { useId, useState } from "react";

export function BalanceRobot({ initialAngle = 0 }: { initialAngle?: number }) {
  const [angle, setAngle] = useState(initialAngle);
  const label = useId();
  return <section className="balance-demo" aria-labelledby={label}>
    <h3 id={label}>Стабилизация двухколёсного робота</h3>
    <p>Упрощённая учебная демонстрация. Условная коррекция пропорциональна углу наклона. Физическая модель и PID-регулятор требуют отдельного расчёта.</p>
    <svg viewBox="0 0 400 240" role="img" aria-label={`Наклон робота ${angle} градусов. Колёса движутся ${angle > 0 ? "вправо" : angle < 0 ? "влево" : "неподвижно"}`}>
      <path d="M25 210H375" stroke="#64717a" strokeWidth="2" />
      <g transform={`rotate(${angle} 200 185)`}>
        <rect x="163" y="65" width="74" height="115" rx="8" fill="#222c35" stroke="#ff811f" strokeWidth="3" />
        <path d="M180 94h40M180 110h40M190 145h20" stroke="#ff811f" strokeWidth="4" />
        <circle cx="200" cy="185" r="24" fill="#101519" stroke="#ff811f" strokeWidth="5" />
      </g>
      <text x="200" y="235" textAnchor="middle" fill="#ff811f">{angle > 0 ? "→" : angle < 0 ? "←" : "●"}</text>
    </svg>
    <label>Угол наклона · {angle}°
      <input type="range" min="-30" max="30" step="1" value={angle} onChange={(event) => setAngle(Number(event.target.value))} />
    </label>
    <p aria-live="polite">Колёса {angle > 0 ? "вправо" : angle < 0 ? "влево" : "остановлены"} · условная коррекция {Math.round(Math.abs(angle) / 30 * 100)}%</p>
    <button type="button" className="button button-outline" onClick={() => setAngle(0)}>Восстановить равновесие</button>
  </section>;
}
