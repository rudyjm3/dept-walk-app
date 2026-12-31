export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const configured = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Present while the app has been used recently. When it expires, the PIN is asked for. */
export const AWAKE_COOKIE = "awake";
export const AWAKE_OPTIONS = { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 60 } as const;

/** The email from a failed sign-in, to fill the box again. */
/** An associate's sign-in: their token, and whether this is their own phone ("1") or a shared device. */
export const ASSOCIATE_COOKIE = "associate";
export const ASSOCIATE_OWN_COOKIE = "associate_own";
export const associateCookie = (own: boolean) =>
  ({ httpOnly: true, sameSite: "lax", path: "/", maxAge: own ? 30 * 24 * 60 * 60 : 5 * 60 }) as const;
export const LOGIN_EMAIL_COOKIE = "login_email";
