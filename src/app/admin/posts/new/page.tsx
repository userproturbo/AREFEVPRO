import { AdminShell } from "@/components/admin/shell";
import { PostForm } from "@/components/admin/post-form";
import { adminHeaders } from "@/server/cms/admin-page";
import { listPostSections } from "@/server/cms/operations";

export default async function NewPostPage() {
  const sections = await listPostSections(await adminHeaders());
  return <AdminShell title="Новая публикация" active="/admin/posts"><PostForm sections={sections} /></AdminShell>;
}
