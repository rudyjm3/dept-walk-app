"use client";

import { useState } from "react";

export function PasswordField() {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor="password">Password</label>
      <div className="flex gap-2">
        <input id="password" className="input min-w-0 flex-1" type={shown ? "text" : "password"} name="password"
          autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        <button type="button" className="btn-light min-w-[68px] !border-[#d9ddd6] text-sm"
          aria-controls="password" onClick={() => setShown(!shown)}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
