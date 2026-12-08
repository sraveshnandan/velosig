import { NextResponse, type NextRequest } from "next/server";
import { googleSignInUrl } from "@/lib/auth";

export function GET(request: NextRequest) {
  const successUrl = new URL("/auth/callback", request.nextUrl.origin).toString();
  const failureUrl = new URL("/sign-in?error=oauth", request.nextUrl.origin).toString();
  return NextResponse.redirect(googleSignInUrl(successUrl, failureUrl));
}
