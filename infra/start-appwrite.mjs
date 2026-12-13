import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

export async function prepareAppwrite(env, tables, request = fetch) {
  for (const name of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT_ID", "APPWRITE_API_KEY", "APPWRITE_DATABASE_ID"]) {
    if (!env[name]?.trim()) throw new Error(`Set ${name} in .env.selfhost`);
  }
  if (env.APPWRITE_BOOTSTRAP === "false") return;
  if (env.APPWRITE_BOOTSTRAP !== "true") throw new Error("Set APPWRITE_BOOTSTRAP to true or false.");

  const endpoint = env.APPWRITE_ENDPOINT.replace(/\/+$/, "");
  const database = "/tablesdb/" + encodeURIComponent(env.APPWRITE_DATABASE_ID);
  const headers = {
    "content-type": "application/json",
    "x-appwrite-project": env.APPWRITE_PROJECT_ID,
    "x-appwrite-key": env.APPWRITE_API_KEY,
  };
  async function api(path, body) {
    const method = body ? "POST" : "GET";
    const response = await request(endpoint + path, {
      method, headers, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(30000),
    });
    if (!body && response.status === 404) return null;
    const result = await response.json();
    if (!response.ok) throw new Error(`Appwrite ${method} ${path} (${response.status}): ${result.message}`);
    return result;
  }

  if (!await api(database)) {
    await api("/tablesdb", { databaseId: env.APPWRITE_DATABASE_ID, name: "Velosig" });
  }
  for (const definition of tables) {
    const path = database + "/tables/" + definition.tableId;
    const current = await api(path);
    if (!current) await api(database + "/tables", definition);

    // Appwrite can provision columns and indexes asynchronously.
    const deadline = Date.now() + 120000;
    let table = current ?? await api(path);
    while (true) {
      const pending = ["columns", "indexes"].flatMap((kind) =>
        definition[kind].filter(({ key }) => {
          const field = table?.[kind]?.find((item) => item.key === key);
          if (current && !field) {
            throw new Error(`Missing ${definition.name}.${key}. Existing tables require a manual migration.`);
          }
          if (["failed", "stuck"].includes(field?.status)) {
            throw new Error(`Appwrite failed creating ${definition.name}.${key}: ${field.error}`);
          }
          return field?.status !== "available";
        })
      );
      if (!pending.length) break;
      if (Date.now() > deadline) {
        throw new Error(`Check Appwrite schema for ${definition.name}: ${pending.map(f => f.key).join(", ")}`);
      }
      await wait(1000);
      table = await api(path);
    }
  }
  const bucketId = env.APPWRITE_BUCKET_ID || "velosig_storage";
  if (!await api("/storage/buckets/" + encodeURIComponent(bucketId))) {
    await api("/storage/buckets", { bucketId, name: "Velosig", permissions: [], fileSecurity: false });
  }
  console.log(`Appwrite ready: ${tables.length} tables and storage bucket.`);
}

export async function loadSecret(path) {
  try {
    await writeFile(path, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const secret = (await readFile(path, "utf8")).trim();
  if (!secret) throw new Error("Empty key in app_state. Restore the volume from backup.");
  return secret;
}

if (import.meta.main) {
  // Existing deployments without the self-host template start Next.js as before.
  if (process.env.APPWRITE_BOOTSTRAP !== undefined) {
    const tables = JSON.parse(await readFile(new URL("./tables.json", import.meta.url), "utf8"));
    await prepareAppwrite(process.env, tables);
    process.env.AUTH_SECRET_KEY ||= await loadSecret("/app/state/auth-key");
    process.env.ADMIN_EMAILS ||= "none";
    if (!process.env.GEMINI_API_KEY) {
      console.warn("Set GEMINI_API_KEY in .env.selfhost before running AI searches.");
    }
  }
  await import("./server.js");
}
