"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.replace("/");
    } catch {
      setError("Не удалось выйти. Попробуйте ещё раз.");
      setPending(false);
    }
  }

  return (
    <div className="sign-out">
      <button className="button button-outline" type="button" disabled={pending} onClick={signOut}>
        <LogOut size={18} aria-hidden="true" /> {pending ? "Выходим…" : "Выйти"}
      </button>
      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
  );
}
