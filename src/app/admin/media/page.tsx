import { AdminShell } from "@/components/admin/shell";
import { MediaLibrary } from "@/components/admin/media-library";

export default function MediaPage() {
  return <AdminShell title="Медиатека" active="/admin/media"><MediaLibrary /></AdminShell>;
}
