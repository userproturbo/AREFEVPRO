import { AdminShell } from "@/components/admin/shell";
import { SectionForm } from "@/components/admin/section-form";

export default function NewSectionPage() {
  return <AdminShell title="Новый раздел" active="/admin/sections"><SectionForm /></AdminShell>;
}
