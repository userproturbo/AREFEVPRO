import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/article-body";
import { tryEditableDocument, validateArticleDocument } from "@/content/article-document";
import { adminHeaders } from "@/server/cms/admin-page";
import { getPostForPreview } from "@/server/cms/operations";

export const metadata: Metadata = { title: "Предпросмотр публикации" };

export default async function PreviewPage({ params }: PageProps<"/admin/posts/[id]/preview">) {
  const headers = await adminHeaders();
  const { id } = await params;
  const post = await getPostForPreview(headers, id);
  if (!post) notFound();
  const document = validateArticleDocument(post.contentVersion, post.content);

  return (
    <div className="wrap inner-page article-page cms-preview">
      <div className="cms-preview-bar">
        <p>Предпросмотр сохранённой версии · только для владельца</p>
        <a className="button button-outline" href={`/admin/posts/${id}`}>К редактированию</a>
      </div>
      <article>
        <header className="article-header">
          <p className="cms-muted">{post.section.title}</p>
          <h1>{post.title}</h1>
          <p className="article-summary">{post.summary}</p>
        </header>
        <div className="article-image frame">
          <Image src={post.coverSrc} alt={post.coverAlt} fill preload />
        </div>
        {document.ok ? <ArticleBody body={document.body} document={tryEditableDocument(post.contentVersion, post.content)} /> : (
          <p className="cms-message cms-warning">Формат документа не поддерживается.</p>
        )}
      </article>
    </div>
  );
}
