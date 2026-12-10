"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Upload } from "lucide-react";
import { mediaTextLimit, mediaUploadBytes, mediaUrl, type MediaItem } from "@/content/media";

type MediaPage = { items: MediaItem[]; more: boolean };
const publicNotice = "Если изображение используется хотя бы в одном публичном материале, оно доступно всем посетителям.";

async function mediaRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Операция с изображением не выполнена.");
  return result as T;
}

function message(error: unknown) {
  return error instanceof TypeError ? "Соединение прервано. Проверьте сеть и повторите попытку."
    : error instanceof Error ? error.message : "Операция с изображением не выполнена.";
}

export function MediaPicker({ onChoose, onClose }: { onChoose: (asset: MediaItem) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  return createPortal(
    <dialog ref={dialog} className="media-picker account-panel" aria-labelledby={title}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onChange={event => event.stopPropagation()} onSubmit={event => event.stopPropagation()}>
      <header className="media-picker-header">
        <h2 id={title}>Выбор изображения</h2>
        <button type="button" className="button button-outline" onClick={onClose}>Закрыть</button>
      </header>
      <MediaLibrary onChoose={onChoose} />
    </dialog>, document.body);
}

export function MediaLibrary({ onChoose }: { onChoose?: (asset: MediaItem) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const uploading = useRef(false);
  const uploadRequest = useRef<AbortController | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [archive, setArchive] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<MediaPage | null>(null);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [mutating, setMutating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: search, page: String(page), archive: archive ? "1" : "0" });
    void mediaRequest<MediaPage>(`/api/admin/media?${params}`, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) {
        setResult(data);
        setLoadError("");
      }
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(message(error));
    });
    return () => controller.abort();
  }, [search, page, archive, refresh]);
  useEffect(() => () => uploadRequest.current?.abort(), []);

  function reload() {
    setResult(null);
    setLoadError("");
    setRefresh(value => value + 1);
  }

  async function upload(file?: File) {
    if (!file || uploading.current) return;
    setError("");
    if (file.size > mediaUploadBytes) {
      setError("Максимальный размер файла — 20 МиБ.");
      return;
    }
    const controller = new AbortController();
    uploadRequest.current = controller;
    uploading.current = true;
    setUploadingFile(true);
    setStatus("Загрузка и обработка изображения…");
    try {
      const item = await mediaRequest<MediaItem>("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name.toWellFormed()) },
        body: file, signal: controller.signal,
      });
      setQuery("");
      setSearch("");
      setArchive(false);
      setPage(1);
      setSelected(item);
      setStatus("Изображение загружено.");
      reload();
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error));
      setStatus("");
    } finally {
      uploading.current = false;
      uploadRequest.current = null;
      setUploadingFile(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (search === query.trim() && page === 1) return;
    setSelected(null);
    setResult(null);
    setLoadError("");
    setPage(1);
    setSearch(query.trim());
  }

  async function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await mutate("edit", Object.fromEntries(data));
  }

  async function mutate(action: "edit" | "archive", fields: Record<string, FormDataEntryValue> = {}) {
    if (!selected || mutating) return;
    setError("");
    setStatus("");
    setMutating(true);
    try {
      await mediaRequest("/api/admin/media", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, action, id: selected.id }),
      });
      if (action === "archive") {
        setSelected(null);
        setPage(1);
      } else {
        setSelected({
          ...selected,
          title: String(fields.title).trim(),
          alt: String(fields.alt).trim(),
        });
      }
      setStatus(action === "archive" ? "Изображение архивировано." : "Данные изображения сохранены.");
      reload();
    } catch (error) {
      setError(message(error));
    } finally {
      setMutating(false);
    }
  }

  function movePage(next: number) {
    setSelected(null);
    setResult(null);
    setPage(next);
  }

  return <section className={onChoose ? "media-library" : "media-library account-panel"} aria-label="Изображения медиатеки">
    {!archive && <div className="media-drop" aria-busy={uploadingFile} onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      if (event.dataTransfer.files.length > 1) { setError("Загружайте по одному файлу."); return; }
      void upload(event.dataTransfer.files[0]);
    }}>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={event => { event.stopPropagation(); void upload(event.target.files?.[0]); }} />
      <button className="button button-outline" type="button" disabled={uploadingFile} onClick={() => fileInput.current?.click()}>
        <Upload size={18} aria-hidden="true" /> Загрузить изображение
      </button>
      <p className="cms-muted">Или перетащите JPEG, PNG или WebP, до 20 МиБ и 40 Мп.</p>
    </div>}
    <p className="cms-muted">{publicNotice}</p>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert" className="cms-message cms-warning">{error}</p>}
    <form className="media-search" onSubmit={applySearch}>
      <label>Поиск по имени файла и названию<input type="search" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} /></label>
      <button type="submit" className="button button-outline">Найти</button>
      {!onChoose && <button type="button" className="button button-outline" aria-pressed={archive} disabled={uploadingFile}
        onClick={() => { setArchive(!archive); movePage(1); setLoadError(""); }}>
        {archive ? "К действующим изображениям" : "Архив"}
      </button>}
    </form>
    {loadError ? <p role="alert" className="cms-message cms-warning">{loadError} <button type="button" onClick={reload}>Повторить</button></p>
      : !result ? <p role="status">Загрузка списка…</p>
        : result.items.length === 0 && <p>{search ? "По вашему запросу ничего не найдено." : archive ? "В архиве пока нет изображений." : "В медиатеке пока нет изображений."}</p>}
    {result && result.items.length > 0 && <ul className="media-grid">
      {result.items.map(item => <li key={item.id}>
        <button type="button" aria-pressed={selected?.id === item.id} onClick={() => { setSelected(item); setError(""); }}>
          {item.state === "READY" && <span className="media-grid-thumb"><Image src={mediaUrl(item.id, "thumbnail")} alt="" fill sizes="160px" unoptimized /></span>}
          <span>{item.title}</span>
        </button>
      </li>)}
    </ul>}
    {(page > 1 || result?.more) && <nav className="cms-actions" aria-label="Страницы медиатеки">
      <button type="button" className="button button-outline" disabled={page === 1} onClick={() => movePage(page - 1)}>Назад</button>
      <span>Страница {page}</span>
      <button type="button" className="button button-outline" disabled={!result?.more} onClick={() => movePage(page + 1)}>Далее</button>
    </nav>}
    {selected && <section className="media-detail" aria-label="Выбранное изображение" key={selected.id}>
      <div>
        <h3>{selected.title}</h3>
        <dl>
          <div><dt>Файл</dt><dd>{selected.originalName}</dd></div>
          <div><dt>Размер</dt><dd>{new Intl.NumberFormat("ru", { maximumFractionDigits: 1 }).format(selected.size / 1024)} КиБ · {selected.width} × {selected.height} px</dd></div>
          <div><dt>Загружено</dt><dd>{new Date(selected.uploadedAt).toLocaleDateString("ru-RU")}</dd></div>
          <div><dt>Связанных материалов</dt><dd>{selected.useCount}</dd></div>
          <div><dt>Доступ</dt><dd>{selected.state === "ARCHIVED" ? "Архив" : selected.isPublic ? "Публичный" : "Владелец"}</dd></div>
        </dl>
      </div>
      {selected.state === "READY" && <>
        <a href={mediaUrl(selected.id)} target="_blank" rel="noopener noreferrer" aria-label="Открыть изображение в новой вкладке">
          <Image className="media-preview" src={mediaUrl(selected.id)} alt={selected.alt} width={selected.width} height={selected.height} unoptimized />
        </a>
        {!onChoose && <form className="media-edit" onSubmit={event => void edit(event)}>
            <label>Название<input name="title" defaultValue={selected.title} maxLength={mediaTextLimit} required /></label>
            <label>Альтернативный текст по умолчанию<textarea name="alt" rows={2} defaultValue={selected.alt} maxLength={mediaTextLimit} /></label>
            <div className="cms-actions">
              <button type="submit" className="button button-primary" disabled={mutating}>Сохранить данные</button>
              <button type="button" className="button button-outline" disabled={mutating || selected.useCount > 0}
                onClick={() => { if (window.confirm("Архивировать изображение? Сохранённые файлы останутся в хранилище.")) void mutate("archive"); }}>Архивировать</button>
            </div>
          </form>}
      </>}
    </section>}
    {onChoose && selected && <div className="media-picker-choice">
      <button type="button" className="button button-primary" onClick={() => onChoose(selected)}>Выбрать изображение</button>
    </div>}
  </section>;
}
