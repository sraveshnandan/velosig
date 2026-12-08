import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";

function key() {
  const secret = process.env.AUTH_SECRET_KEY?.trim();
  if (!secret) throw new Error("AUTH_SECRET_KEY is required to store AI provider credentials securely.");
  return createHash("sha256").update(secret).digest();
}

/** AES-256-GCM; config JSON stores only authenticated ciphertext, never the submitted key. */
export function encryptProviderSecret(plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptProviderSecret(value: string) {
  if (!value.startsWith(PREFIX)) throw new Error("Unsupported encrypted AI credential format.");
  const [ivText, tagText, encryptedText] = value.slice(PREFIX.length).split(".");
  if (!ivText || !tagText || !encryptedText) throw new Error("Encrypted AI credential is malformed.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, "base64url")), decipher.final()]).toString("utf8");
}

export function redactIntegrationConfig(config: Record<string, unknown> | null | undefined) {
  if (!config) return {};
  const safe: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(config)) {
    if (/api.?key|secret|token|password|credential/i.test(name)) {
      if (value) safe[`${name}Configured`] = true;
      continue;
    }
    safe[name] = value;
  }
  return safe;
}
