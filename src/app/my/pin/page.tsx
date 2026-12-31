import { Notice } from "@/components/Notice";
import { SubmitButton } from "@/components/SubmitButton";
import { mine } from "@/lib/associate/session";
import type { Me } from "@/lib/associate/view";
import { associateSignOut, changePin } from "../actions";

export default async function NewPin({ searchParams }: PageProps<"/my/pin">) {
  const [me, { error }] = await Promise.all([mine<Me>("associate_me"), searchParams]);
  const field = (name: string, label: string) => (
    <label className="field">{label}
      <input className="input" type="password" name={name} inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} required />
    </label>
  );
  return (
    <main className="page">
      <header className="band"><div><h1>Choose your PIN</h1><p className="text-[#c6d5e4]">{me.name}</p></div></header>
      <Notice error={error} />
      <form action={changePin} className="card">
        <p>{me.temporary ? "Replace the temporary PIN with 4 digits only you know." : "Pick a new 4-digit PIN."}</p>
        {field("pin", "New PIN")}
        {field("confirm", "Type it again")}
        <SubmitButton className="btn">Save PIN</SubmitButton>
      </form>
      <form action={associateSignOut} className="grid">
        <SubmitButton busy="Signing out…" className="btn-light">Sign out</SubmitButton>
      </form>
    </main>
  );
}
