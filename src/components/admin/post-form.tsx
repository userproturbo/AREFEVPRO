"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { ArticleJSON } from "@/content/editor/document";
import { cmsLimits, postStatus, postVisibility, sectionVisibility } from "@/content/cms-options";
import { ArticleEditor } from "./article-editor";
import { ArtworkField, FormFeedback, SaveConfirmation, SlugField } from "./form-fields";
import { formString, useCmsForm } from "./form-state";

type Section = { id: string; title: string; visibility: keyof typeof sectionVisibility };

type Post = {
  id: string;
  revision: number;
  slugLocked: boolean;
  status: keyof typeof postStatus;
  visibility: keyof typeof postVisibility;
  title: string;
  slug: string;
  summary: string;
  sectionId: string;
  coverSrc: string;
  coverAlt: string;
  contentVersion: number;
  document: ArticleJSON;
};

export function PostForm({ post, sections, result }: { post?: Post; sections: Section[]; result?: string }) {
  const form = useCmsForm("/admin/posts");
  const [document, setDocument] = useState<ArticleJSON>(post?.document ?? { type: "doc", content: [{ type: "paragraph" }] });
  const element = useRef<HTMLFormElement>(null);
  const revision = useRef(post?.revision ?? 0);
  const serial = useRef(0);
  const [changeTick, setChangeTick] = useState(0);
  const [autosave, setAutosave] = useState("");
  const [autosaveInFlight, setAutosaveInFlight] = useState(false);
  const [retryAutosave, setRetryAutosave] = useState(false);
  const autosaving = useRef(false);
  const autosaveStopped = useRef(false);
  const autosaveTimer = useRef<number | undefined>(undefined);
  const manualSaving = useRef(false);
  const [visibility, setVisibility] = useState<keyof typeof postVisibility>(post?.visibility ?? "PRIVATE");
  const [sectionId, setSectionId] = useState(post?.sectionId ?? "");
  const published = post?.status === "PUBLISHED";
  const publicEdit = published && visibility === "PUBLIC";
  const sectionPublic = sections.find(({ id }) => id === sectionId)?.visibility === "PUBLIC";

  useEffect(() => {
    if (!post || post.status !== "DRAFT" || post.visibility !== "PRIVATE" || !form.dirty || form.busy || autosaveInFlight || autosaveStopped.current || manualSaving.current) return;
    const timer = window.setTimeout(async () => {
      if (!element.current || autosaving.current || manualSaving.current || !element.current.reportValidity()) return;
      const data = new FormData(element.current);
      const captured = serial.current;
      autosaving.current = true;
      setAutosaveInFlight(true);
      setRetryAutosave(false);
      setAutosave("Автосохранение…");
      try {
        const response = await fetch("/api/admin/content", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update-post", autosave: true, id: post.id, revision: revision.current,
            contentVersion: 2, content: document, visibility: "PRIVATE", sectionId,
            ...Object.fromEntries(["title","slug","summary","coverSrc","coverAlt"].map((key) => [key, formString(data, key)])),
          }),
        });
        const result = await response.json().catch(() => { throw new TypeError("Unconfirmed autosave response"); });
        if (!response.ok) {
          setRetryAutosave(response.status !== 409 && response.status !== 403);
          throw Error(result.error ?? "Автосохранение не подтверждено.");
        }
        if (result.id !== post.id || !Number.isInteger(result.revision) || result.revision !== revision.current + 1) {
          throw new TypeError("Unconfirmed autosave revision");
        }
        revision.current = result.revision;
        if (captured === serial.current) {
          form.markSaved();
          setAutosave("Черновик автоматически сохранён.");
        } else setAutosave("Есть более свежие изменения. Ожидается автосохранение.");
      } catch (error) {
        autosaveStopped.current = true;
        if (error instanceof TypeError) setRetryAutosave(true);
        setAutosave(error instanceof TypeError
          ? "Сервер не подтвердил автосохранение. Изменения остались в форме. Повторите сохранение; при конфликте откройте актуальную версию."
          : error instanceof Error ? error.message : "Проверьте соединение и актуальную версию записи.");
      } finally {
        autosaving.current = false;
        // A state transition explicitly schedules the latest snapshot after this request.
        setAutosaveInFlight(false);
      }
    }, 2500);
    autosaveTimer.current = timer;
    return () => window.clearTimeout(timer);
  }, [document, sectionId, form, post, changeTick, autosaveInFlight]);

  function markChanged() {
    serial.current++;
    setChangeTick(tick => tick + 1);
    form.markDirty();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (autosaving.current || manualSaving.current) return;
    let confirmPublicEdit = false;
    if (publicEdit) {
      confirmPublicEdit = window.confirm("Сохранить заголовок, описание, раздел, обложку, альтернативный текст и основной контент в опубликованной версии?");
      if (!confirmPublicEdit) return;
    }
    const data = new FormData(event.currentTarget);
    // Cancel a queued autosave before the manual request takes ownership of the form.
    window.clearTimeout(autosaveTimer.current);
    autosaveStopped.current = true;
    manualSaving.current = true;
    setAutosave("");
    setRetryAutosave(false);
    void form.send({
      action: post ? "update-post" : "create-post",
      id: post?.id,
      revision: revision.current,
      contentVersion: 2,
      title: formString(data, "title"),
      slug: formString(data, "slug"),
      summary: formString(data, "summary"),
      sectionId,
      coverSrc: formString(data, "coverSrc"),
      coverAlt: formString(data, "coverAlt"),
      content: document,
      visibility,
      confirmPublicEdit,
    }, published ? "saved" : "draft").finally(() => { manualSaving.current = false; });
  }

  function changePublication(action: "publish" | "unpublish") {
    if (!post || form.dirty || autosaving.current) return;
    const message = action === "publish"
      ? "Опубликовать сохранённый материал с публичной видимостью и закрепить его адрес?"
      : "Снять материал с сайта и перевести его в приватный черновик?";
    if (!window.confirm(message)) return;
    void form.send({ action, id: post.id, revision: revision.current, confirmed: true }, action === "publish" ? "published" : "unpublished");
  }

  return (
    <>
      {sections.length === 0 && <p className="account-panel cms-message">Для создания черновика <Link className="cms-inline" href="/admin/sections/new" prefetch={false}>создайте тематический раздел</Link>.</p>}
      <form className="account-panel cms-form" method="post" ref={element} onSubmit={submit} onChange={markChanged}>
        {!form.dirty && !form.error && <SaveConfirmation result={result} />}
        <fieldset disabled={form.busy}>
          {published && <p className="cms-message cms-warning">
            {publicEdit
              ? "Сохранение обновит заголовок, описание, раздел, обложку, альтернативный текст и основной контент опубликованной версии. Доступ на сайте зависит от видимости выбранного раздела."
              : "Сохранение запишет изменения в текущую версию с приватной видимостью. Материал исчезнет с публичного сайта, статус останется «Опубликовано»."}
          </p>}
          <div className="cms-fields">
            <label>Заголовок
              <input name="title" defaultValue={post?.title} maxLength={cmsLimits.title} required />
            </label>
            <SlugField value={post?.slug} locked={post?.slugLocked} />
            <label className="cms-span">Краткое описание
              <textarea name="summary" defaultValue={post?.summary} rows={3} maxLength={cmsLimits.description} />
              <small>Нужно для публикации.</small>
            </label>
            <label>Тематический раздел
              <select name="sectionId" value={sectionId} onChange={(event) => setSectionId(event.target.value)} required>
                <option value="" disabled>Выберите раздел</option>
                {sections.map((section) => <option key={section.id} value={section.id}>{section.title} · {sectionVisibility[section.visibility]}</option>)}
              </select>
            </label>
            <label>Видимость
              <select name="visibility" value={visibility} onChange={(event) => setVisibility(event.target.value as keyof typeof postVisibility)} disabled={post?.visibility !== "PUBLIC"}>
                <option value="PRIVATE">{postVisibility.PRIVATE}</option>
                <option value="PUBLIC">{postVisibility.PUBLIC}</option>
              </select>
              {post?.visibility !== "PUBLIC" && <small>Публичная видимость включается при публикации.</small>}
            </label>
            <ArtworkField name="coverSrc" label="Обложка" initial={post?.coverSrc ?? "/art/travel-cover.webp"} />
            <label>Альтернативный текст обложки
              <textarea name="coverAlt" defaultValue={post?.coverAlt} rows={3} maxLength={cmsLimits.coverAlt} />
              <small>Кратко опишите то, что видно на обложке. Текст нужен для публикации.</small>
            </label>
          </div>
          <ArticleEditor document={document} onChange={(next) => {
            setDocument(next);
            markChanged();
          }} />
          {autosave && <p role="status">{form.dirty && autosave === "Черновик автоматически сохранён."
            ? "Есть несохранённые изменения. Ожидается автосохранение." : autosave}</p>}
          {retryAutosave && <button type="button" className="button button-outline" disabled={autosaveInFlight} onClick={() => {
            autosaveStopped.current = false;
            setRetryAutosave(false);
            setAutosave("Ожидается повторное автосохранение.");
            setChangeTick(tick => tick + 1);
          }}>Повторить автосохранение</button>}
          <div className="cms-actions">
            <button type="submit" className="button button-primary" disabled={sections.length === 0 || autosaveInFlight}>{form.busy ? "Сохраняем…" : published ? "Сохранить изменения" : "Сохранить черновик"}</button>
            <Link className="button button-outline" href="/admin/posts" prefetch={false}>К публикациям</Link>
          </div>
        </fieldset>
        <FormFeedback error={form.error} dirty={form.dirty} />
      </form>
      {post && (
        <section className="account-panel cms-publication">
          <h2>Публикация</h2>
          <p>Статус «{postStatus[post.status]}» · видимость «{postVisibility[post.visibility]}»</p>
          {form.dirty && <p>Сохраните изменения перед публикацией или снятием с сайта. Предпросмотр показывает сохранённую версию.</p>}
          {!sectionPublic && <p>Чтобы опубликовать материал, откройте его тематический раздел на сайте.</p>}
          <div className="cms-actions">
            <a className="button button-outline" href={`/admin/posts/${post.id}/preview`}>Предпросмотр</a>
            {(!published || post.visibility === "PRIVATE") && (
              <button type="button" className="button button-primary" disabled={form.dirty || form.busy || !sectionPublic}
                onClick={() => changePublication("publish")}>Опубликовать</button>
            )}
            {published && (
              <button type="button" className="button button-outline" disabled={form.dirty || form.busy}
                onClick={() => changePublication("unpublish")}>Снять с публикации</button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
