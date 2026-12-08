import { createHmac } from "node:crypto";

function signPayload(secret, rawBody) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

export default async function scheduledSweep({ req, res, log, error }) {
  const appUrl = (process.env.VELOSIG_APP_URL || process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const secret = process.env.APPWRITE_JOB_SECRET || "";

  if (!appUrl || !secret) {
    error("VELOSIG_APP_URL or APPWRITE_JOB_SECRET is not configured");
    return res.json({ ok: false, error: "Scheduled sweep not configured" }, 500);
  }

  const executionId = req.headers?.["x-appwrite-execution-id"] || "";
  const rawBody = req.bodyRaw && req.bodyRaw.trim() ? req.bodyRaw : JSON.stringify({ sweep: true });

  try {
    const response = await fetch(`${appUrl}/api/jobs/scheduled-run`, {
      method: "POST",
      signal: AbortSignal.timeout(25_000),
      headers: {
        "content-type": "application/json",
        "x-velosig-signature": signPayload(secret, rawBody),
        ...(executionId ? { "x-velosig-run-id": String(executionId) } : {}),
      },
      body: rawBody,
    });
    const payload = await response.json().catch(() => ({}));
    log(`Triggered scheduled-run (${response.status})`);
    return res.json({ ok: response.ok, status: response.status, payload });
  } catch (err) {
    error(`Scheduled sweep failed: ${err.message}`);
    return res.json({ ok: false, error: err.message }, 500);
  }
}
