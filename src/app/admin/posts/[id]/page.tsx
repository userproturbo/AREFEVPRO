import { notFound } from "next/navigation";
import { PostForm } from "@/components/admin/post-form";
import type { EditableDocument } from "@/components/admin/article-editor";
import { AdminShell } from "@/components/admin/shell";
import { validateArticleDocument } from "@/content/article-document";
import { adminHeaders } from "@/server/cms/admin-page";
import { getPostForEdit, listPostSections, postSlugLocked } from "@/server/cms/operations";

export default async function EditPostPage({ params, searchParams }: PageProps<"/admin/posts/[id]">) {
  const headers = await adminHeaders();
  const post = await getPostForEdit(headers, (await params).id);
  if (!post) notFound();
  const { id, revision, title, slug, summary, sectionId, coverSrc, coverAlt, content, contentVersion, status, visibility } = post;
  const compatible = validateArticleDocument(contentVersion, content).ok;
  const sections = compatible ? await listPostSections(headers) : [];
  const { result } = await searchParams;

  return (
    <AdminShell title="Редактирование публикации" active="/admin/posts">
      {compatible ? <PostForm key={post.id} sections={sections}
        post={{ id, revision, title, slug, summary, sectionId, coverSrc, coverAlt, contentVersion,
          status, visibility, slugLocked: postSlugLocked(post), document: content as EditableDocument }}
        result={typeof result === "string" ? result : undefined} /> : (
        <p className="account-panel cms-message cms-warning">Документ повреждён или использует неподдерживаемый формат. Редактирование недоступно, чтобы сохранить исходное содержимое.</p>
      )}
    </AdminShell>
  );
}
