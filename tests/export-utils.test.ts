import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportCsv, exportJson } from "@/lib/export-utils";

let capturedBlob: Blob | null = null;
const realCreateObjectURL = URL.createObjectURL;
const realRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  capturedBlob = null;
  vi.stubGlobal("document", {
    createElement: () => ({ href: "", download: "", click: () => {} }),
  });
  URL.createObjectURL = (blob: Blob) => {
    capturedBlob = blob;
    return "blob:mock";
  };
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  vi.unstubAllGlobals();
  URL.createObjectURL = realCreateObjectURL;
  URL.revokeObjectURL = realRevokeObjectURL;
});

const sampleData = {
  exportedAt: "2026-12-11T00:00:00.000Z",
  pipeline: { outreached: 3, replies: 1, responseRate: 33, step2Sent: 0 },
  stats: { leadsFound: 2, hotLeads: 1, emailsFound: 1, contacted: 3 },
  perDay: [],
  perPlatform: [],
  recent: [
    {
      id: "lead-1",
      platform: "reddit",
      personName: "Ada Lovelace",
      username: "ada_dev",
      role: "Founder",
      company: "Analytical Engines",
      reason: "Asking for churn tool",
      score: 92,
      email: "ada@example.com",
      status: "new",
      postUrl: "https://www.reddit.com/r/SaaS/comments/abc/title/",
      profileUrl: "https://www.reddit.com/user/ada_dev",
    },
    {
      id: "lead-2",
      platform: "hackernews",
      personName: null,
      username: "anon",
      role: null,
      company: null,
      reason: null,
      score: 40,
      email: null,
      status: null,
      postUrl: "news.ycombinator.com/item?id=123",
      profileUrl: null,
    },
  ],
};

describe("exportCsv", () => {
  it("includes Post URL and Profile URL columns", async () => {
    exportCsv(sampleData);
    expect(capturedBlob).not.toBeNull();
    const csv = await capturedBlob!.text();
    const [header, firstRow] = csv.split("\n");
    expect(header).toContain('"Post URL"');
    expect(header).toContain('"Profile URL"');
    expect(firstRow).toContain("https://www.reddit.com/r/SaaS/comments/abc/title/");
    expect(firstRow).toContain("https://www.reddit.com/user/ada_dev");
  });

  it("escapes embedded quotes and falls back to Anonymous", async () => {
    exportCsv({
      ...sampleData,
      recent: [
        {
          ...sampleData.recent[0],
          personName: 'Ada "Countess" Lovelace',
          username: null,
        },
      ],
    });
    const csv = await capturedBlob!.text();
    expect(csv).toContain('"Ada ""Countess"" Lovelace"');
  });
});

describe("exportJson", () => {
  it("normalizes postUrl/profileUrl via externalUrl", async () => {
    exportJson(sampleData);
    const parsed = JSON.parse(await capturedBlob!.text());
    expect(parsed.recent[0].postUrl).toBe(
      "https://www.reddit.com/r/SaaS/comments/abc/title/",
    );
    expect(parsed.recent[0].profileUrl).toBe("https://www.reddit.com/user/ada_dev");
    expect(parsed.recent[1].postUrl).toBe("https://news.ycombinator.com/item?id=123");
    expect(parsed.recent[1].profileUrl).toBeNull();
    expect(parsed.stats.leadsFound).toBe(2);
  });
});
