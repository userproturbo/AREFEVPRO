import { getBuildInfo } from "@/server/build-info";

export async function AdminBuildInfo() {
  const info = await getBuildInfo();
  return <footer className="admin-build-info" aria-label="Информация о сборке">
    {info ? <>
      <span>AREFEVPRO {info.version}</span>
      <span>Build <code>{info.id}</code></span>
      <span>{info.environment}</span>
      {info.builtAt && <time dateTime={info.builtAt}>{new Date(info.builtAt).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" })} МСК</time>}
      {info.branch && <span>Ветка {info.branch}</span>}
    </> : <span>Информация о сборке недоступна.</span>}
  </footer>;
}
