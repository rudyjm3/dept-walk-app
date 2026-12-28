import { redirect } from "next/navigation";
import { signOut, unlock } from "@/app/actions";
import { Notice } from "@/components/Notice";
import { PinPad } from "@/components/PinPad";
import { createClient } from "@/lib/supabase/server";

export default async function Unlock({ searchParams }: PageProps<"/unlock">) {
  const supabase = await createClient();
  const { data: locked } = await supabase.rpc("session_locked");
  if (!locked) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 bg-ink px-8 pb-7 pt-12 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon, already the right file */}
      <img src="/icon.png" alt="" width={76} height={76} className="rounded-[17px] ring-1 ring-white/30" />
      <h1 className="text-center !text-[34px]">Enter your 4-digit PIN</h1>
      <Notice error={error} />
      <form action={unlock} className="w-full"><PinPad /></form>
      <form action={signOut} className="mt-auto"><button className="min-h-11 cursor-pointer text-[17px] font-semibold underline underline-offset-4">Use password instead</button></form>
    </main>
  );
}
