import { NextRequest, NextResponse } from "next/server";
import { changePassword, getCurrentUser, getSessionToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const token = await getSessionToken();
  const user = await getCurrentUser();
  if (!token || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    currentPassword?: string;
    newPassword?: string;
  };
  const currentPassword = body.currentPassword ?? "";
  const newPassword = body.newPassword ?? "";

  if (currentPassword.length < 1) {
    return NextResponse.json({ error: "Enter your current password." }, { status: 400 });
  }
  if (newPassword.length < 8) {
    return NextResponse.json({ error: "New password must be at least 8 characters." }, { status: 400 });
  }

  try {
    await changePassword(token, currentPassword, newPassword);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not update your password." },
      { status: 400 }
    );
  }
}
