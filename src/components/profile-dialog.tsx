"use client";

import { ArrowRight, Eye, EyeOff, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type RefObject } from "react";
import { roleProfiles, type ProfileRole } from "@/lib/profile";
import { SignOutButton } from "./sign-out-button";

export function ProfileDialog({ dialog, role }: {
  dialog: RefObject<HTMLDialogElement | null>;
  role: ProfileRole | null;
}) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      const result = await response.json();
      if (response.ok && Object.values(roleProfiles).some(({ path }) => path === result.next)) {
        form.reset();
        window.location.replace(result.next);
        return;
      }
      setError(typeof result.error === "string" ? result.error : "Не удалось войти. Попробуйте ещё раз.");
    } catch {
      setError("Не удалось связаться с сайтом. Проверьте подключение и повторите попытку.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="profile-dialog"
      aria-labelledby="profile-title"
      onClose={(event) => {
        event.currentTarget.querySelector("form")?.reset();
        setVisible(false);
        setError("");
      }}
    >
      <button className="icon-control dialog-close" aria-label="Закрыть" type="button" onClick={() => dialog.current?.close()}>
        <X aria-hidden="true" />
      </button>
      <UserRound size={32} strokeWidth={1.4} aria-hidden="true" />
      <h2 id="profile-title">{role ? "Профиль" : "Вход в аккаунт"}</h2>
      {role ? (
        <div className="profile-menu">
          <p>{roleProfiles[role].label}</p>
          <Link className="button button-outline" href={roleProfiles[role].path} onClick={() => dialog.current?.close()}>
            {roleProfiles[role].destination} <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <SignOutButton />
        </div>
      ) : (
        <form className="profile-form" method="post" action="/api/auth/sign-in" onSubmit={signIn} aria-busy={pending}>
          <label htmlFor="profile-email">Email</label>
          <input id="profile-email" name="email" type="email" autoComplete="username" maxLength={254} required />
          <label htmlFor="profile-password">Пароль</label>
          <div className="profile-password">
            <input id="profile-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" maxLength={128} required />
            <button
              type="button"
              className="icon-control"
              aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
              onClick={() => setVisible((previous) => !previous)}
            >
              {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          </div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-primary" type="submit" disabled={pending}>
            {pending ? "Входим…" : "Войти"} <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
      )}
    </dialog>
  );
}
