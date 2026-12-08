export const roleProfiles = {
  OWNER: { path: "/admin", label: "Владелец", destination: "Панель управления" },
  EDITOR: { path: "/editor", label: "Редактор", destination: "Кабинет редактора" },
  USER: { path: "/account", label: "Читатель", destination: "Личный кабинет" },
} as const;

export type ProfileRole = keyof typeof roleProfiles;
