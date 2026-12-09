import { AdminShell, CreateContentLink } from "@/components/admin/shell";
import { SectionIcon } from "@/components/section-icon";
import { sectionVisibility } from "@/content/cms-options";
import { adminHeaders } from "@/server/cms/admin-page";
import { listSections } from "@/server/cms/operations";

export default async function SectionsPage() {
  const sections = await listSections(await adminHeaders());

  return (
    <AdminShell title="Тематические разделы" active="/admin/sections" actions={<CreateContentLink kind="sections" />}>
      <section className="account-panel cms-list" aria-label="Все разделы">
        {sections.length === 0 && <p>Разделов пока нет.</p>}
        <ul className="cms-rows">
          {sections.map((section) => (
            <li key={section.id}>
              <div>
                <a className="cms-row-title" href={`/admin/sections/${section.id}`}>
                  <SectionIcon icon={section.icon} /> {section.title}
                </a>
                <p className="cms-muted">/sections/{section.slug} · Порядок {section.sortOrder}</p>
              </div>
              <span className="cms-tag" data-public={section.visibility === "PUBLIC"}>{sectionVisibility[section.visibility]}</span>
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
