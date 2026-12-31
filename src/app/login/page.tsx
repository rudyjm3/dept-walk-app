import { cookies } from "next/headers";
import { SignInForm } from "@/components/associate/SignInForm";
import { Notice } from "@/components/Notice";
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
          <SignInForm email={email} />
        </div>
      </div>
    </main>
  );
}
