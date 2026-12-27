import { cookies } from "next/headers";
import { signIn } from "@/app/actions";
import { AuthHeader } from "@/components/AuthHeader";
import { Notice } from "@/components/Notice";
import { PasswordField } from "@/components/PasswordField";
import { SubmitButton } from "@/components/SubmitButton";
import { LOGIN_EMAIL_COOKIE } from "@/lib/env";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const email = (await cookies()).get(LOGIN_EMAIL_COOKIE)?.value;
  return (
    <main className="page min-h-dvh justify-center !gap-6">
      <AuthHeader />
      <Notice error={error} />
      <form action={signIn} className="card !gap-3.5 !p-[18px]">
        <label className="field">Email
          <input className="input" type="email" name="email" autoComplete="username" defaultValue={email} required />
        </label>
        <PasswordField />
        <SubmitButton className="btn" busy="Signing in…">Sign in</SubmitButton>
      </form>
      <p className="text-center text-[13px] text-[#4f5b66]">With a PIN set, you only need your password once on each device.</p>
    </main>
  );
}
