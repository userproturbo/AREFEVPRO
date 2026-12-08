import { roleProfiles } from "@/lib/profile";
import type { Principal } from "@/server/auth/session";
import { SignOutButton } from "./sign-out-button";

export function AccountDetails({ principal }: { principal: Principal }) {
  return (
    <section className="account-panel" id="account-details" aria-labelledby="account-details-title">
      <h2 id="account-details-title">Учётная запись</h2>
      <dl className="account-details">
        <div><dt>Имя</dt><dd>{principal.name}</dd></div>
        <div><dt>Email</dt><dd>{principal.email}</dd></div>
        <div><dt>Роль</dt><dd>{roleProfiles[principal.role].label}</dd></div>
      </dl>
      <SignOutButton />
    </section>
  );
}
