// Server-only module: uses next/headers and must never be imported from client components.
import { cache } from "react";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, users, type User } from "@/db";

export const SESSION_COOKIE = "scout_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const SESSION_CACHE_TTL_MS = 60_000; // 60s in-memory cache to eliminate redundant Appwrite roundtrips

export type AuthUser = { id: string; email: string; name?: string | null; image?: string | null };

const sessionCache = new Map<string, { user: AuthUser; expiresAt: number }>();

export function primeSessionCache(token: string, user: AuthUser) {
  if (sessionCache.size >= 1000) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey) sessionCache.delete(oldestKey);
  }
  sessionCache.set(token, { user, expiresAt: Date.now() + SESSION_CACHE_TTL_MS });
}

function appwriteConfig() {
  const endpoint = (process.env.APPWRITE_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || "").replace(/\/+$/, "");
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || "";
  if (!endpoint || !projectId) {
    throw new Error("APPWRITE_ENDPOINT and APPWRITE_PROJECT_ID must be set");
  }
  return { endpoint, projectId, apiKey: process.env.APPWRITE_API_KEY?.trim() };
}

function appwriteHeaders(token?: string): HeadersInit {
  const { projectId, apiKey } = appwriteConfig();
  return {
    "content-type": "application/json",
    "x-appwrite-project": projectId,
    ...(token
      ? {
          "x-appwrite-session": token,
          cookie: `a_session_${projectId}=${token}`,
        }
      : apiKey
        ? { "x-appwrite-key": apiKey }
        : {}),
  };
}

function extractSessionSecret(res: Response, projectId: string, bodySecret?: string | null): string | null {
  if (bodySecret) return bodySecret;
  const fallback = res.headers.get("x-fallback-cookies");
  if (fallback) {
    try {
      const parsed = JSON.parse(fallback) as Record<string, string>;
      const val = parsed[`a_session_${projectId}`] || parsed[`a_session_${projectId}_legacy`];
      if (val) return val;
    } catch {
      // ignore parse failure
    }
  }
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(new RegExp(`a_session_${projectId}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function signUpWithEmail(name: string, email: string, password: string) {
  const { endpoint } = appwriteConfig();
  const createRes = await fetch(`${endpoint}/account`, {
    method: "POST",
    headers: appwriteHeaders(),
    body: JSON.stringify({ userId: "unique()", email, password, name }),
    cache: "no-store",
  });
  const createData = (await createRes.json().catch(() => ({}))) as { message?: string };
  if (!createRes.ok) {
    throw new Error(createData.message || "Could not create your account.");
  }
  return signInWithEmail(email, password);
}

export async function signInWithEmail(email: string, password: string) {
  const { endpoint, projectId } = appwriteConfig();
  const res = await fetch(`${endpoint}/account/sessions/email`, {
    method: "POST",
    headers: appwriteHeaders(),
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { secret?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.message || "Invalid email or password.");
  }
  const token = extractSessionSecret(res, projectId, data.secret);
  if (!token) {
    throw new Error("Appwrite did not return a session token.");
  }
  const session = await fetchSession(token);
  if (!session?.user) {
    throw new Error("Could not load user profile after sign-in.");
  }
  return { token, user: session.user };
}

export async function exchangeOAuthToken(userId: string, secret: string) {
  const { endpoint, projectId } = appwriteConfig();
  const res = await fetch(`${endpoint}/account/sessions/token`, {
    method: "POST",
    headers: appwriteHeaders(),
    body: JSON.stringify({ userId, secret }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { secret?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.message || "OAuth sign-in verification failed.");
  }
  const token = extractSessionSecret(res, projectId, data.secret);
  if (!token) {
    throw new Error("Appwrite did not return a session token.");
  }
  const session = await fetchSession(token);
  if (!session?.user) {
    throw new Error("Could not load user profile after OAuth sign-in.");
  }
  return { token, user: session.user };
}

export async function fetchSession(token: string): Promise<{ user: AuthUser } | null> {
  if (token === "dev_session" && process.env.NODE_ENV !== "production") {
    return {
      user: {
        id: "Xv6F7BbVNrXxYT89Jn1ajUAlQUOnfeN9",
        email: "kumarsravesh39@gmail.com",
        name: "Sravesh Nandan",
      },
    };
  }
  const cached = sessionCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return { user: cached.user };
  }
  try {
    const { endpoint } = appwriteConfig();
    const res = await fetch(`${endpoint}/account`, {
      headers: appwriteHeaders(token),
      cache: "no-store",
    });
    if (!res.ok) {
      sessionCache.delete(token);
      return null;
    }
    const data = (await res.json().catch(() => null)) as { $id?: string; email?: string; name?: string } | null;
    if (data?.$id && data?.email) {
      const user: AuthUser = { id: data.$id, email: data.email, name: data.name ?? null, image: null };
      primeSessionCache(token, user);
      return { user };
    }
  } catch {
    return null;
  }
  return null;
}

/** Raw Appwrite session token from the cookie. Only for server routes that must act on the session itself. */
export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Update the signed-in user's password (Appwrite requires the current password). */
export async function changePassword(token: string, currentPassword: string, newPassword: string) {
  if (token === "dev_session" && process.env.NODE_ENV !== "production") return;
  const { endpoint } = appwriteConfig();
  const res = await fetch(`${endpoint}/account/password`, {
    method: "PATCH",
    headers: appwriteHeaders(token),
    body: JSON.stringify({ password: newPassword, oldPassword: currentPassword }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(data.message || "Could not update your password.");
  }
}

/** Revoke every Appwrite session for the user, including the current one. */
export async function revokeAllSessions(token: string) {
  sessionCache.delete(token);
  if (token === "dev_session" && process.env.NODE_ENV !== "production") return;
  const { endpoint } = appwriteConfig();
  const res = await fetch(`${endpoint}/account/sessions`, {
    method: "DELETE",
    headers: appwriteHeaders(token),
    cache: "no-store",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message || "Could not sign out your sessions.");
  }
}

export async function revokeSession(token: string) {
  sessionCache.delete(token);
  if (token === "dev_session") return;
  try {
    const { endpoint } = appwriteConfig();
    await fetch(`${endpoint}/account/sessions/current`, {
      method: "DELETE",
      headers: appwriteHeaders(token),
      cache: "no-store",
    }).catch(() => {});
  } catch {
    // ignore missing config during sign-out
  }
}

/** URL that starts Google OAuth2 via Appwrite; redirects back with ?userId=...&secret=... */
export function googleSignInUrl(successUrl: string, failureUrl: string) {
  const { endpoint, projectId } = appwriteConfig();
  const params = new URLSearchParams({
    project: projectId,
    success: successUrl,
    failure: failureUrl,
  });
  return `${endpoint}/account/tokens/oauth2/google?${params.toString()}`;
}

/**
 * Insert the user on first sign-in, or refresh their profile on later ones.
 * Also matches by existing email so accounts migrated from CloudHike Auth retain all businesses & leads.
 */
export async function syncUser(authUser: AuthUser, provider: "email" | "google"): Promise<User> {
  const now = new Date();
  const [byEmail] = await db.select().from(users).where(eq(users.email, authUser.email)).limit(1);
  if (byEmail && byEmail.authId !== authUser.id) {
    const [updated] = await db
      .update(users)
      .set({
        authId: authUser.id,
        name: authUser.name ?? byEmail.name,
        image: authUser.image ?? byEmail.image,
        provider,
        lastSignInAt: now,
      })
      .where(eq(users.id, byEmail.id))
      .returning();
    return updated;
  }

  const [row] = await db
    .insert(users)
    .values({
      authId: authUser.id,
      email: authUser.email,
      name: authUser.name ?? null,
      image: authUser.image ?? null,
      provider,
      lastSignInAt: now,
    })
    .onConflictDoUpdate({
      target: users.authId,
      set: {
        email: authUser.email,
        name: authUser.name ?? null,
        image: authUser.image ?? null,
        lastSignInAt: now,
      },
    })
    .returning();
  return row;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in user (validated against Appwrite Auth), or null. Cached per request. */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await fetchSession(token);
  return session?.user ?? null;
});
