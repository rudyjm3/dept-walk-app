"use client";

import { useState } from "react";
import { signIn } from "@/app/actions";
import { associateSignIn } from "@/app/my/actions";
import { PasswordField } from "@/components/PasswordField";
import { PinPad } from "@/components/PinPad";
import { SubmitButton } from "@/components/SubmitButton";

/** One sign-in for everyone: an email asks for a password, anything else is an LDAP and asks for a PIN. */
export function SignInForm({ email }: { email?: string }) {
  const [who, setWho] = useState(email ?? "");
  const byEmail = who.includes("@");
  return (
    <form action={byEmail ? signIn : associateSignIn} className="flex flex-col gap-4">
      <label className="field">LDAP or email
        <input className="input" name={byEmail ? "email" : "ldap"} value={who} onChange={(e) => setWho(e.target.value)}
          autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus required />
      </label>
      {byEmail ? (
        <>
          <PasswordField />
          <SubmitButton className="btn !min-h-14 !text-lg" busy="Signing in…">Sign in</SubmitButton>
          <p className="muted">With a PIN set, you only need your password once on each device.</p>
        </>
      ) : (
        <>
          <label className="flex min-h-11 items-center gap-2.5 font-semibold">
            <input type="checkbox" name="own" className="size-5" />This is my own phone
          </label>
          <p className="muted -mt-3">Leave it off on a shared device. It signs you out after 5 idle minutes.</p>
          <span className="-mb-3 font-semibold">4-digit PIN</span>
          <PinPad light />
        </>
      )}
    </form>
  );
}
