import { SubmitButton } from "@/components/SubmitButton";
import { lockNow, removePin, savePin, signOut } from "@/app/actions";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { requireUser } from "@/lib/supabase/server";

export default async function Settings({ searchParams }: PageProps<"/settings">) {
  const supabase = await requireUser();
  const { data: hasPin } = await supabase.rpc("has_pin");
  const { error } = await searchParams;
  const pin = (name: string, label: string) => (
    <label className="field">{label}
      <input className="input" type="password" name={name} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" required />
    </label>
  );
  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Sign-in and PIN</h1>
      </header>
      <Notice error={error} />
      <form action={savePin} className="card">
        <h2>{hasPin ? "Change your PIN" : "Set a 4-digit PIN"}</h2>
        <p className="muted">The app locks after 30 minutes without use, or when you lock it. Unlock with the PIN, or sign in with your password. 5 wrong PINs means password only.</p>
        {pin("pin", "New PIN")}
        {pin("confirm", "Type it again")}
        <SubmitButton className="btn">Save PIN</SubmitButton>
      </form>
      {hasPin && (
        <>
          <form action={lockNow}><button className="btn-light w-full">Lock now</button></form>
          <form action={removePin}><SubmitButton busy="Removing…" className="btn-light w-full">Remove PIN</SubmitButton></form>
        </>
      )}
      <form action={signOut}><button className="btn-light w-full">Sign out of this device</button></form>
    </main>
  );
}
