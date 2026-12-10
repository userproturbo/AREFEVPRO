"use client";

import Image from "next/image";
import { useState } from "react";
import { MediaPicker } from "./media-library";
import { coverMediaId, mediaTextLimit, mediaUrl } from "@/content/media";
import { artworkOptions, cmsLimits } from "@/content/cms-options";

export function ArtworkField({
  name, label, initial = "/art/travel.svg", altName, altInitial = "", onMediaChange,
}: {
  name: string; label: string; initial?: string; altName: "coverAlt" | "artworkAlt";
  altInitial?: string; onMediaChange: () => void;
}) {
  const [source, setSource] = useState(initial);
  const [alt, setAlt] = useState(altInitial);
  const [picking, setPicking] = useState(false);
  const fromLibrary = Boolean(coverMediaId(source));
  const options = Object.entries(artworkOptions);
  return (
    <>
      <div className="cms-artwork">
        <label>{label}
          <select name={name} value={source} onChange={event => setSource(event.target.value)} required>
            {!Object.hasOwn(artworkOptions, source) && <option value={source}>{fromLibrary ? "Из медиатеки" : "Текущее изображение"}</option>}
            {options.map(([path, title]) => <option key={path} value={path}>{title}</option>)}
          </select>
        </label>
        <div className="cms-artwork-thumb"><Image src={source} alt="" fill sizes="160px" unoptimized={fromLibrary} /></div>
        <button type="button" className="button button-outline" onClick={() => setPicking(true)}>
          {fromLibrary ? "Заменить из медиатеки" : "Выбрать из медиатеки"}
        </button>
        {picking && <MediaPicker onClose={() => setPicking(false)} onChoose={asset => {
          setSource(mediaUrl(asset.id));
          if (!alt.trim()) setAlt(asset.alt);
          setPicking(false);
          onMediaChange();
        }} />}
      </div>
      <label>{altName === "coverAlt" ? "Альтернативный текст обложки" : "Альтернативный текст иллюстрации"}
        <textarea name={altName} value={alt} onChange={event => setAlt(event.target.value)} rows={3}
          maxLength={altName === "coverAlt" ? cmsLimits.coverAlt : mediaTextLimit} />
        {altName === "coverAlt" && <small>Кратко опишите то, что видно на обложке. Текст нужен для публикации.</small>}
      </label>
    </>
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
