import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Returns a safe absolute URL for external links, or null when the stored
 * value can't be one. Values saved without a scheme ("reddit.com/r/...")
 * would otherwise resolve relative to this app and land on its 404 page,
 * so a bare host/path gets an https:// prefix before validation.
 */
export function externalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)
      ? `https://${trimmed}`
      : null;
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Display variant of a post URL for "Open post" links. Reddit's www host
 * frequently bot-blocks or login-walls logged-out visits; old.reddit.com
 * serves the identical permalink (including comment anchors) and opens
 * without an account. Storage and exports keep the canonical URL.
 */
export function displayPostUrl(raw: string | null | undefined): string | null {
  const safe = externalUrl(raw);
  if (!safe) return null;
  try {
    const url = new URL(safe);
    if (/(^|\.)reddit\.com$/i.test(url.hostname)) url.hostname = "old.reddit.com";
    return url.toString();
  } catch {
    return safe;
  }
}
