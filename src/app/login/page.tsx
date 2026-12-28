import { cookies } from "next/headers";
import { signIn } from "@/app/actions";
import { Notice } from "@/components/Notice";
import { PasswordField } from "@/components/PasswordField";
import { SubmitButton } from "@/components/SubmitButton";
import { WalkScene } from "@/components/WalkScene";
import { LOGIN_EMAIL_COOKIE } from "@/lib/env";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const email = (await cookies()).get(LOGIN_EMAIL_COOKIE)?.value;
  return (
    <main className="flex min-h-dvh flex-col bg-ink">
      <WalkScene />
      <div className="flex-1 bg-white">
        <div className="mx-auto flex w-full max-w-[520px] flex-col gap-5 px-6 py-7">
          <div>
            <h1 className="!text-[40px]">Department Walk</h1>
            <p className="mt-1 text-[17px] text-muted">Walk it. Flag it. Fix it.</p>
          </div>
          <Notice error={error} />
          <form action={signIn} className="flex flex-col gap-5">
            <label className="field">Email
              <input className="input" type="email" name="email" autoComplete="username" defaultValue={email} required />
            </label>
            <PasswordField />
            <SubmitButton className="btn !min-h-14 !text-lg" busy="Signing in…">Sign in</SubmitButton>
          </form>
          <p className="muted">With a PIN set, you only need your password once on each device.</p>
        </div>
      </div>
    </main>
  );
}
