import { removeLogin, saveLogin, unlockLogin } from "@/app/setup/actions";
import { SubmitButton } from "@/components/SubmitButton";

export type Login = { associate_id: string; ldap: string; temporary: boolean; locked: boolean };

export const loginSummary = (l?: Login) =>
  !l ? "No login yet" : `LDAP ${l.ldap.toUpperCase()}${l.locked ? " · Locked" : l.temporary ? " · Temporary PIN" : ""}`;

/** Where the supervisor gives an associate their sign-in, and unlocks it. */
export function LoginCard({ id, login }: { id: string; login?: Login }) {
  return (
    <section className="card">
      <h2>Login</h2>
      <p className={login?.locked ? "font-bold text-danger" : "muted"}>
        {login?.locked ? "Locked after 5 wrong PINs." : loginSummary(login)}
      </p>
      {login?.locked && (
        <form action={unlockLogin} className="grid">
          <input type="hidden" name="id" value={id} />
          <SubmitButton className="btn">Unlock</SubmitButton>
        </form>
      )}
      <form action={saveLogin} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <label className="field">LDAP
          <input className="input" name="ldap" defaultValue={login?.ldap.toUpperCase()} maxLength={32} autoCapitalize="characters" autoComplete="off" required />
        </label>
        <label className="field">Temporary PIN (4 digits)
          <input className="input" name="pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" required />
        </label>
        <SubmitButton className="btn-light">{login ? "Reset PIN" : "Add login"}</SubmitButton>
        <p className="muted">They choose their own PIN the first time they sign in.{login && " Resetting signs them out."}</p>
      </form>
      {login && (
        <form action={removeLogin} className="grid">
          <input type="hidden" name="id" value={id} />
          <SubmitButton busy="Removing…" className="btn-light" confirm="Remove this login? They will not be able to sign in.">Remove login</SubmitButton>
        </form>
      )}
    </section>
  );
}
