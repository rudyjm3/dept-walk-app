"use client";

import { useState, type ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Shown on the tapped button while the action runs. */
  busy?: string;
  /** Asks first; cancelling does nothing. */
  confirm?: string;
  formAction?: (form: FormData) => void | Promise<void>;
};

export function SubmitButton({ busy = "Saving…", confirm, children, onClick, disabled, ...rest }: Props) {
  const { pending } = useFormStatus();
  // A form can have several buttons, so remember which one was tapped.
  const [tapped, setTapped] = useState(false);
  const [wasPending, setWasPending] = useState(pending);
  if (wasPending !== pending) {
    setWasPending(pending);
    if (!pending) setTapped(false);
  }

  return (
    <button {...rest} disabled={disabled || pending} aria-busy={pending && tapped}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) return e.preventDefault();
        const form = e.currentTarget.form;
        onClick?.(e);
        if (!e.defaultPrevented && (form?.checkValidity() ?? true)) setTapped(true);
      }}>
      {pending && tapped ? busy : children}
    </button>
  );
}
