import { redirect } from "next/navigation";

export const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** Only allow redirects to pages inside this app, with a plain query such as "?aisle=1&week=2". */
export const safePath = (path: string, fallback = "/") =>
  /^\/(?![\/\\])[\w\-\/]*(\?[\w\-=&]*)?$/.test(path) ? path : fallback;

/** Where a form returns to: its `back` field when it is a page of this app, else `fallback`. */
export const backTo = (form: FormData, fallback: string) => safePath(text(form, "back"), fallback);

export function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}
