import { redirect } from "next/navigation";

export const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** Only allow redirects to pages inside this app. */
export const safePath = (path: string, fallback = "/") =>
  /^\/(?![\/\\])[\w\-\/]*$/.test(path) ? path : fallback;

/** Where a form returns to: its `back` field when it is a page of this app, else `fallback`. */
export const backTo = (form: FormData, fallback: string) => safePath(text(form, "back"), fallback);

export function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}
