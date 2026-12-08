import { NextResponse, type NextRequest } from "next/server";
import { exchangeOAuthToken, setSessionCookie, syncUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId");
  const secret = request.nextUrl.searchParams.get("secret");

  if (!userId || !secret) {
    return NextResponse.redirect(new URL("/sign-in?error=missing_token", request.nextUrl.origin));
  }

  try {
    const { token, user } = await exchangeOAuthToken(userId, secret);
    await syncUser(user, "google");
    await setSessionCookie(token);
    return NextResponse.redirect(new URL("/dashboard", request.nextUrl.origin));
  } catch (err) {
    console.error("[auth/callback] Appwrite OAuth exchange failed:", (err as Error).message);
    return NextResponse.redirect(new URL("/sign-in?error=oauth_failed", request.nextUrl.origin));
  }
}
