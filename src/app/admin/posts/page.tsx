import Link from "next/link";
import { AdminShell, CreateContentLink } from "@/components/admin/shell";
import { cmsLimits, postStatus, postVisibility, sectionVisibility } from "@/content/cms-options";
import { adminHeaders } from "@/server/cms/admin-page";
import { listPosts, listPostSections } from "@/server/cms/operations";
import { postFilters } from "@/server/cms/validation";

export default async function PostsPage({ searchParams }: PageProps<"/admin/posts">) {
  const headers = await adminHeaders();
  const filters = postFilters(await searchParams);
  const [posts, sections] = await Promise.all([listPosts(headers, filters), listPostSections(headers)]);
  const drafts = filters.status === "DRAFT";

  return (
    <AdminShell title={drafts ? "Черновики" : "Публикации"} active={drafts ? "/admin/posts?status=DRAFT" : "/admin/posts"} actions={<CreateContentLink kind="posts" />}>
      <section className="account-panel cms-list" aria-label="Список публикаций">
        <form className="cms-filters" action="/admin/posts" method="get" aria-label="Фильтры публикаций">
          <label>Заголовок
            <input name="q" type="search" defaultValue={filters.q} maxLength={cmsLimits.search} placeholder="Поиск по заголовкам" />
          </label>
          <label>Раздел
            <select name="section" defaultValue={filters.section}>
              <option value="">Все разделы</option>
              {sections.map((section) => <option key={section.id} value={section.id}>{section.title} · {sectionVisibility[section.visibility]}</option>)}
            </select>
          </label>
          <label>Статус
            <select name="status" defaultValue={filters.status}>
              <option value="">Все статусы</option>
              {Object.entries(postStatus).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label>Видимость
            <select name="visibility" defaultValue={filters.visibility}>
              <option value="">Любая</option>
              {Object.entries(postVisibility).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <div className="cms-actions">
            <button type="submit" className="button button-outline">Применить</button>
            {Object.values(filters).some(Boolean) && <Link className="cms-inline" href="/admin/posts" prefetch={false}>Сбросить</Link>}
          </div>
        </form>
        {posts.length === 0 && <p>Публикации не найдены.</p>}
        <ul className="cms-rows">
          {posts.map((post) => (
            <li key={post.id}>
              <div>
                <a className="cms-row-title" href={`/admin/posts/${post.id}`}>{post.title}</a>
                <p className="cms-muted">{post.section.title} · /posts/{post.slug}</p>
              </div>
              <div className="cms-tags">
                <span className="cms-tag" data-public={post.status === "PUBLISHED"}>{postStatus[post.status]}</span>
                <span className="cms-tag">{postVisibility[post.visibility]}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
