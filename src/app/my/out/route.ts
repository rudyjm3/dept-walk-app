import { NextResponse } from "next/server";
import { endAssociate } from "@/lib/associate/session";

/** Where a sign-in that has run out lands: clears it from the device. */
export async function GET(request: Request) {
  await endAssociate();
  return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent("You were signed out. Sign in again.")}`, request.url));
}
