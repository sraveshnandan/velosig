import { getCurrentUser } from "@/lib/auth";
import { getDbUser } from "@/lib/businesses";
import { getBusinessSwitcherData } from "@/lib/businesses";
import { canCreateBusiness, getEffectivePlan } from "@/lib/feature-flags";
import { db, businesses } from "@/db";
import { v4 as uuidv4 } from "uuid";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await getDbUser();
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { businesses: userBusinesses } = await getBusinessSwitcherData(dbUser.id);
  const effectivePlan = getEffectivePlan(dbUser);

  if (!canCreateBusiness(effectivePlan, userBusinesses.length)) {
    const maxBusinesses = effectivePlan === "free" ? 3 : "unlimited";
    return NextResponse.json(
      { error: `Business limit reached. ${effectivePlan === "free" ? "Free" : "Pro"} plan allows ${maxBusinesses} businesses.` },
      { status: 403 }
    );
  }

  const body = await req.json();
  const { name, website, description } = body;

  if (!name?.trim() || !website?.trim()) {
    return NextResponse.json({ error: "Name and website are required" }, { status: 400 });
  }

  // Validate URL
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(website.trim());
  } catch {
    return NextResponse.json({ error: "Invalid website URL" }, { status: 400 });
  }

  const id = uuidv4();
  const favicon = `https://www.google.com/s2/favicons?sz=64&domain=${parsedUrl.hostname}`;

  await db.insert(businesses).values({
    id,
    userId: dbUser.id,
    name: name.trim(),
    website: website.trim(),
    description: description?.trim() || null,
    status: "pending",
    faviconUrl: favicon,
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ id, name: name.trim(), website: website.trim(), favicon }, { status: 201 });
}