import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadSecret, prepareAppwrite } from "../infra/start-appwrite.mjs";

const env = {
  APPWRITE_ENDPOINT: "https://example.invalid/v1/",
  APPWRITE_API_KEY: "test",
  APPWRITE_PROJECT_ID: "demo",
  APPWRITE_DATABASE_ID: "velosig",
  APPWRITE_BOOTSTRAP: "true",
};

describe("Appwrite container startup", () => {
  it("checks configuration before touching a project and respects disabled setup", async () => {
    const request = vi.fn();
    await expect(prepareAppwrite({ ...env, APPWRITE_API_KEY: "" }, [], request)).rejects.toThrow("APPWRITE_API_KEY");
    await prepareAppwrite({ ...env, APPWRITE_BOOTSTRAP: "false" }, [], request);
    expect(request).not.toHaveBeenCalled();
  });

  it("creates only missing resources and reports failed columns", async () => {
    const table = { tableId: "users", name: "users", columns: [{ key: "id" }], indexes: [] };
    const created = new Map();
    const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const id = body.databaseId ?? body.tableId ?? body.bucketId;
        if (body.columns) body.columns[0].status = "available";
        created.set(path + "/" + id, body);
        return Response.json(body);
      }
      return created.has(path) ? Response.json(created.get(path)) : new Response(null, { status: 404 });
    });
    await prepareAppwrite(env, [table], request);
    expect([...created.keys()]).toEqual([
      "/v1/tablesdb/velosig", "/v1/tablesdb/velosig/tables/users", "/v1/storage/buckets/velosig_storage",
    ]);
    request.mockClear();
    await prepareAppwrite(env, [table], request);
    expect(request.mock.calls.every(([, init]) => init?.method === "GET")).toBe(true);
    const stored = created.get("/v1/tablesdb/velosig/tables/users");
    stored.columns[0].status = "failed";
    await expect(prepareAppwrite(env, [table], request)).rejects.toThrow("users.id");
    stored.columns = [];
    await expect(prepareAppwrite(env, [table], request)).rejects.toThrow("manual migration");
  });

  it("retains the same private key across restarts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "velosig-"));
    try {
      const key = join(dir, "key");
      const initial = await loadSecret(key);
      expect(initial).toHaveLength(64);
      expect(await loadSecret(key)).toBe(initial);
      expect((await stat(key)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
