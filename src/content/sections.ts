import type { Section } from "./model";

export const sections = [
  {
    id: "72a8ea3e-1909-49d5-b547-ab5b91e4bfaa",
    slug: "travel",
    title: "Путешествия",
    description: "Походы, выезды, маршруты и места",
    icon: "mountains",
    artwork: "/art/travel.svg",
  },
  {
    id: "a0b718ec-df75-437a-9876-dbb4ec3fb17e",
    slug: "robots",
    title: "Роботов",
    description: "Проекты, разработка, электроника и механика",
    icon: "robot",
    artwork: "/art/robots.svg",
  },
  {
    id: "f02088d1-1bca-4050-ad03-b9070ee804de",
    slug: "fpv",
    title: "FPV",
    description: "Дроны, сборка, настройка, полёты",
    icon: "drone",
    artwork: "/art/fpv.svg",
  },
  {
    id: "adccb086-5340-4af6-b236-699483406181",
    slug: "ai",
    title: "AI",
    description: "Инструменты, эксперименты, автоматизация",
    icon: "chip",
    artwork: "/art/ai.svg",
  },
] as const satisfies readonly (Section & { id: string })[];

export type SectionSlug = (typeof sections)[number]["slug"];
