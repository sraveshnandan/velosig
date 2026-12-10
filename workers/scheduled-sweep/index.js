async function signPayload(secret, rawBody) {
  const t = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${rawBody}`));
  const v1 = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `t=${t},v1=${v1}`;
}

const worker = {
  async scheduled(event, env) {
    const appUrl = (env.VELOSIG_APP_URL || "").replace(/\/+$/, "");
    const secret = env.APPWRITE_JOB_SECRET || "";
    if (!appUrl || !secret) {
      console.error("Missing VELOSIG_APP_URL or APPWRITE_JOB_SECRET");
      return;
    }

    const rawBody = JSON.stringify({ sweep: true });
    const signature = await signPayload(secret, rawBody);

    const res = await fetch(`${appUrl}/api/jobs/scheduled-run`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-velosig-signature": signature,
        "x-velosig-run-id": `cf-${event.scheduledTime}`,
      },
      body: rawBody,
    });
    console.log("scheduled-run status:", res.status);
  },
};

export default worker;
