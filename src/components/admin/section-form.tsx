"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import type { SectionIcon } from "@/content/model";
import { cmsLimits, sectionIcons, sectionVisibility } from "@/content/cms-options";
import { ArtworkField, FormFeedback, SaveConfirmation, SlugField } from "./form-fields";
import { formString, useCmsForm } from "./form-state";

type Section = {
  id: string;
  revision: number;
  slugLocked: boolean;
  title: string;
  slug: string;
  description: string;
  icon: SectionIcon;
  artwork: string;
  artworkAlt: string;
  sortOrder: number;
  visibility: keyof typeof sectionVisibility;
};

export function SectionForm({ section, result }: { section?: Section; result?: string }) {
  const form = useCmsForm("/admin/sections");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void form.send({
      action: section ? "update-section" : "create-section",
      id: section?.id,
      revision: section?.revision,
      title: formString(data, "title"),
      slug: formString(data, "slug"),
      description: formString(data, "description"),
      icon: formString(data, "icon"),
      artwork: formString(data, "artwork"),
      artworkAlt: formString(data, "artworkAlt"),
      sortOrder: Number(data.get("sortOrder")),
      visibility: section ? formString(data, "visibility") : "HIDDEN",
    }, section ? "saved" : "created");
  }

  return (
    <form className="account-panel cms-form" method="post" onSubmit={submit} onChange={form.markDirty}>
      {!form.dirty && !form.error && <SaveConfirmation result={result} />}
      <fieldset disabled={form.busy}>
        <div className="cms-fields">
          <label>Название
            <input name="title" defaultValue={section?.title} maxLength={cmsLimits.title} required />
          </label>
          <SlugField value={section?.slug} locked={section?.slugLocked} />
          <label className="cms-span">Описание
            <textarea name="description" rows={3} defaultValue={section?.description} maxLength={cmsLimits.description} required />
          </label>
          <label>Иконка
            <select name="icon" defaultValue={section?.icon ?? "folder"}>
              {Object.entries(sectionIcons).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label>Порядок отображения
            <input type="number" name="sortOrder" defaultValue={section?.sortOrder ?? 0} min={-2147483648} max={2147483647} required />
            <small>Разделы с меньшим числом идут первыми.</small>
          </label>
          <ArtworkField name="artwork" label="Иллюстрация" initial={section?.artwork}
            altName="artworkAlt" altInitial={section?.artworkAlt} onMediaChange={form.markDirty} />
          <label>Видимость
            <select name="visibility" defaultValue={section?.visibility ?? "HIDDEN"} disabled={!section}>
              {Object.entries(sectionVisibility).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
            <small>{section
              ? "Публичный раздел может показать уже опубликованные материалы этого раздела и закрепляет slug."
              : "Видимость можно изменить после создания раздела."}</small>
          </label>
        </div>
        <div className="cms-actions">
          <button type="submit" className="button button-primary">{form.busy ? "Сохраняем…" : section ? "Сохранить раздел" : "Создать скрытый раздел"}</button>
          <Link className="button button-outline" href="/admin/sections" prefetch={false}>К разделам</Link>
        </div>
      </fieldset>
      <FormFeedback error={form.error} dirty={form.dirty} />
    </form>
  );
}
