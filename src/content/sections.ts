import type { Section } from "./model";

export const sections = [
  {
    slug: "travel",
    title: "Путешествия",
    description: "Походы, выезды, маршруты и места",
    icon: "mountains",
    artwork: "/art/travel.svg",
  },
  {
    slug: "robots",
    title: "Роботов",
    description: "Проекты, разработка, электроника и механика",
    icon: "robot",
    artwork: "/art/robots.svg",
  },
  {
    slug: "fpv",
    title: "FPV",
    description: "Дроны, сборка, настройка, полёты",
    icon: "drone",
    artwork: "/art/fpv.svg",
  },
  {
    slug: "ai",
    title: "AI",
    description: "Инструменты, эксперименты, автоматизация",
    icon: "chip",
    artwork: "/art/ai.svg",
  },
] as const satisfies readonly Section[];

export type SectionSlug = (typeof sections)[number]["slug"];
