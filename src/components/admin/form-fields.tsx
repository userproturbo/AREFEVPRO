"use client";

import Image from "next/image";
import { useState } from "react";
import { artworkOptions, cmsLimits } from "@/content/cms-options";

export function ArtworkField({ name, label, initial = "/art/travel.svg" }: { name: string; label: string; initial?: string }) {
  const [source, setSource] = useState(initial);
  return (
    <div className="cms-artwork">
      <label>{label}
        <select name={name} value={source} onChange={(event) => setSource(event.target.value)} required>
          {!Object.hasOwn(artworkOptions, initial) && <option value={initial}>Текущее изображение · {initial}</option>}
          {Object.entries(artworkOptions).map(([path, title]) => <option key={path} value={path}>{title}</option>)}
        </select>
      </label>
      <div className="cms-artwork-thumb"><Image src={source} alt="" fill sizes="160px" /></div>
    </div>
  );
}

export function SlugField({ value, locked }: { value?: string; locked?: boolean }) {
  return (
    <label>Slug
      <input name="slug" defaultValue={value} maxLength={cmsLimits.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" required readOnly={locked} />
      <small>{locked ? "Адрес закреплён." : "Строчные латинские буквы, цифры и дефисы."}</small>
    </label>
  );
}

const messages: Record<string, string> = {
  saved: "Изменения сохранены.",
  created: "Раздел создан и скрыт с сайта.",
  draft: "Черновик сохранён.",
  published: "Материал опубликован.",
  unpublished: "Публикация снята с сайта и сохранена как приватный черновик.",
};

export function SaveConfirmation({ result }: { result?: string }) {
  if (!result || !Object.hasOwn(messages, result)) return null;
  return <p className="cms-message cms-success" role="status">{messages[result]}</p>;
}

export function FormFeedback({ error, dirty }: { error: string; dirty: boolean }) {
  return (
    <>
      {error && <p className="cms-message cms-warning" role="alert">{error}</p>}
      {dirty && <p className="cms-message" role="status">Есть несохранённые изменения.</p>}
    </>
  );
}
