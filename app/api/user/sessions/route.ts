import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionToken, revokeAllSessions } from "@/lib/auth";

export async function DELETE() {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await revokeAllSessions(token);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not sign out your sessions." },
      { status: 400 }
    );
  }

  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
