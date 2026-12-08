import { createHmac } from "node:crypto";

function signPayload(secret, rawBody) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

export default async function jobDispatcher({ req, res, log, error }) {
  const appUrl = (process.env.VELOSIG_APP_URL || process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const secret = process.env.APPWRITE_JOB_SECRET || "";

  if (!appUrl || !secret) {
    error("VELOSIG_APP_URL or APPWRITE_JOB_SECRET is missing");
    return res.json({ ok: false, error: "Dispatcher not configured" }, 500);
  }

  let payload;
  try {
    payload = JSON.parse(req.bodyRaw || "{}");
  } catch {
    return res.json({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const path = typeof payload.path === "string" ? payload.path : "";
  if (!path.startsWith("/api/jobs/")) {
    return res.json({ ok: false, error: "Invalid job path" }, 400);
  }

  const executionId = req.headers?.["x-appwrite-execution-id"] || "";
  const rawBody = JSON.stringify(payload.body ?? {});
  const signature = signPayload(secret, rawBody);

  try {
    const response = await fetch(`${appUrl}${path}`, {
      method: "POST",
      signal: AbortSignal.timeout(880_000),
      headers: {
        "content-type": "application/json",
        "x-velosig-signature": signature,
        ...(executionId ? { "x-velosig-run-id": String(executionId) } : {}),
      },
      body: rawBody,
    });

    const text = await response.text().catch(() => "");
    log(`Dispatched ${path} (${response.status})`);

    if (typeof payload.webhookPath === "string" && payload.webhookPath.startsWith("/api/jobs/")) {
      const hookBody = JSON.stringify({
        id: executionId || undefined,
        status: response.ok ? "succeeded" : "failed",
        error: response.ok ? null : `Worker returned ${response.status}: ${text.slice(0, 200)}`,
      });
      await fetch(`${appUrl}${payload.webhookPath}`, {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        headers: {
          "content-type": "application/json",
          "x-velosig-signature": signPayload(secret, hookBody),
          ...(executionId ? { "x-velosig-run-id": String(executionId) } : {}),
        },
        body: hookBody,
      }).catch((err) => error(`Webhook callback failed: ${err.message}`));
    }

    return res.json({ ok: response.ok, status: response.status });
  } catch (err) {
    error(`Job dispatch failed for ${path}: ${err.message}`);

    if (typeof payload.webhookPath === "string" && payload.webhookPath.startsWith("/api/jobs/")) {
      const hookBody = JSON.stringify({
        id: executionId || undefined,
        status: "failed",
        error: err.message,
      });
      await fetch(`${appUrl}${payload.webhookPath}`, {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        headers: {
          "content-type": "application/json",
          "x-velosig-signature": signPayload(secret, hookBody),
          ...(executionId ? { "x-velosig-run-id": String(executionId) } : {}),
        },
        body: hookBody,
      }).catch(() => {});
    }

    return res.json({ ok: false, error: err.message }, 500);
  }
}
