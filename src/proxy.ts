import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AWAKE_COOKIE, AWAKE_OPTIONS, configured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

export async function proxy(request: NextRequest) {
  if (!configured) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  // Form posts are passed through: each action checks the sign-in and lock itself.
  const isPage = request.method === "GET" || request.method === "HEAD";

  const go = (to: string) => {
    const redirect = NextResponse.redirect(new URL(to, request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!data?.claims) return isPage && path !== "/login" ? go("/login") : response;

  const idle = !request.cookies.has(AWAKE_COOKIE);
  const { data: locked } = await supabase.rpc("check_lock", { p_idle: idle });
  if (locked) {
    return isPage && path !== "/unlock" && path !== "/login" ? go("/unlock") : response;
  }
  response.cookies.set(AWAKE_COOKIE, "1", AWAKE_OPTIONS);
  return response;
}

export const config = {
  // /api routes check the sign-in and lock themselves, so background syncing does not
  // count as activity and hold off the PIN lock.
  matcher: ["/((?!_next/static|_next/image|manifest.webmanifest|favicon.ico$|icon|apple-icon|api/|offline$|sw\\.js$).*)"],
};
