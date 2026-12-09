import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/shell";
import { SectionForm } from "@/components/admin/section-form";
import { adminHeaders } from "@/server/cms/admin-page";
import { getSectionForEdit, sectionSlugLocked } from "@/server/cms/operations";

export default async function EditSectionPage({ params, searchParams }: PageProps<"/admin/sections/[id]">) {
  const headers = await adminHeaders();
  const section = await getSectionForEdit(headers, (await params).id);
  if (!section) notFound();
  const { result } = await searchParams;

  return (
    <AdminShell title="Редактирование раздела" active="/admin/sections">
      <SectionForm key={section.id} section={{ ...section, slugLocked: sectionSlugLocked(section) }} result={typeof result === "string" ? result : undefined} />
    </AdminShell>
  );
}
