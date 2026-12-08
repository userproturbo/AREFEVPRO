const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(date: string) {
  return dateFormat.format(new Date(date)).replace(/\s*г\.$/u, "");
}

export function sectionPath(slug: string) {
  return `/sections/${slug}`;
}

export function postPath(slug: string) {
  return `/posts/${slug}`;
}

export function getQueryParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}
