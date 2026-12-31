import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ASSOCIATE_COOKIE, ASSOCIATE_OWN_COOKIE, associateCookie, AWAKE_COOKIE, AWAKE_OPTIONS, configured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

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

  const token = request.cookies.get(ASSOCIATE_COOKIE)?.value;
  const theirs = path === "/my" || path.startsWith("/my/");

  if (!data?.claims) {
    // An associate has their own pages under /my, which check the token with the database.
    if (token) {
      const own = request.cookies.get(ASSOCIATE_OWN_COOKIE)?.value === "1";
      if (theirs && path !== "/my/out") {
        response.cookies.set(ASSOCIATE_COOKIE, token, associateCookie(own));
        response.cookies.set(ASSOCIATE_OWN_COOKIE, own ? "1" : "0", associateCookie(own));
        return response;
      }
      return isPage && path !== "/login" && !theirs ? go("/my") : response;
    }
    return isPage && path !== "/login" ? go("/login") : response;
  }
  if (theirs && isPage) return go("/");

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
