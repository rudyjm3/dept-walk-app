import { redirect } from "next/navigation";
import { signOut, unlock } from "@/app/actions";
import { Notice } from "@/components/Notice";
import { createClient } from "@/lib/supabase/server";

export default async function Unlock({ searchParams }: PageProps<"/unlock">) {
  const supabase = await createClient();
  const { data: locked } = await supabase.rpc("session_locked");
  if (!locked) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="page">
      <h1>Enter your PIN</h1>
      <Notice error={error} />
      <form action={unlock} className="card">
        <label className="field">4-digit PIN
          <input className="input text-center !text-2xl tracking-[0.6em]" type="password" name="pin"
            inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" autoFocus required />
        </label>
        <button className="btn">Unlock</button>
      </form>
      <form action={signOut}><button className="btn-light w-full">Use password instead</button></form>
    </main>
  );
}
