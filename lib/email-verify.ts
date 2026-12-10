import "server-only";
import { resolveMx } from "node:dns/promises";

export type EmailVerifyStatus = "mx_valid" | "risky_role" | "disposable" | "invalid";

export type EmailVerifyResult = {
  status: EmailVerifyStatus;
  confidence: number;
  mxHost: string | null;
  label: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ROLE_PREFIXES = new Set([
  "admin",
  "billing",
  "careers",
  "contact",
  "hello",
  "help",
  "hr",
  "info",
  "jobs",
  "legal",
  "mail",
  "marketing",
  "no-reply",
  "noreply",
  "office",
  "press",
  "privacy",
  "sales",
  "security",
  "support",
  "team",
]);

const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "dispostable.com",
  "guerrillamail.com",
  "guerrillamail.org",
  "maildrop.cc",
  "mailinator.com",
  "mintemail.com",
  "sharklasers.com",
  "temp-mail.org",
  "tempmail.com",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
]);

export async function verifyEmail(rawEmail: string): Promise<EmailVerifyResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: "invalid", confidence: 0, mxHost: null, label: "Invalid syntax" };
  }

  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) {
    return { status: "invalid", confidence: 0, mxHost: null, label: "Invalid syntax" };
  }

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { status: "disposable", confidence: 10, mxHost: null, label: "Disposable" };
  }

  let mxHost: string | null = null;
  try {
    const records = await Promise.race([
      resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("DNS timeout")), 4_000)),
    ]);
    if (records.length > 0) {
      records.sort((a, b) => a.priority - b.priority);
      mxHost = records[0].exchange || null;
    }
  } catch {
    mxHost = null;
  }

  if (!mxHost) {
    return { status: "invalid", confidence: 15, mxHost: null, label: "No MX record" };
  }

  if (ROLE_PREFIXES.has(localPart)) {
    return { status: "risky_role", confidence: 65, mxHost, label: "Risky · Role" };
  }

  return { status: "mx_valid", confidence: 90, mxHost, label: "MX Verified" };
}
