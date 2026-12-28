"use client";

import { useState } from "react";

export function PasswordField() {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor="password">Password</label>
      <div className="relative">
        <input id="password" className="input pr-20" type={shown ? "text" : "password"} name="password"
          autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        <button type="button" className="absolute inset-y-0 right-0 cursor-pointer px-4 text-[15px] font-semibold text-brand"
          aria-controls="password" onClick={() => setShown(!shown)}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
