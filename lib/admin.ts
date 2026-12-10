const DEFAULT_ADMIN_EMAILS = ["kumarsravesh39@gmail.com"];

function parseAdminEmails(): string[] {
  const env = process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL;
  if (!env) return DEFAULT_ADMIN_EMAILS;
  return env
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function getAdminEmails(): string[] {
  return parseAdminEmails();
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return getAdminEmails().includes(normalized);
}
