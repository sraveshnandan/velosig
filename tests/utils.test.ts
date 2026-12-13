import { describe, expect, it } from "vitest";
import { cn, displayPostUrl, externalUrl } from "@/lib/utils";

describe("cn", () => {
  it("joins classes and resolves conflicts", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("text-sm", undefined, false && "hidden", "font-medium")).toBe(
      "text-sm font-medium",
    );
  });
});

describe("externalUrl", () => {
  it("returns null for empty/invalid input", () => {
    expect(externalUrl(null)).toBeNull();
    expect(externalUrl(undefined)).toBeNull();
    expect(externalUrl("")).toBeNull();
    expect(externalUrl("   ")).toBeNull();
    expect(externalUrl("not a url")).toBeNull();
    expect(externalUrl("javascript:alert(1)")).toBeNull();
  });

  it("keeps absolute http(s) URLs", () => {
    expect(externalUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(externalUrl("http://example.com/a")).toBe("http://example.com/a");
  });

  it("adds https:// to bare host/path values", () => {
    expect(externalUrl("reddit.com/r/SaaS/comments/123")).toBe(
      "https://reddit.com/r/SaaS/comments/123",
    );
  });

  it("rejects values with whitespace", () => {
    expect(externalUrl("https://exa mple.com")).toBeNull();
  });
});

describe("displayPostUrl", () => {
  it("rewrites reddit.com to old.reddit.com", () => {
    expect(displayPostUrl("https://www.reddit.com/r/SaaS/comments/abc/title/")).toBe(
      "https://old.reddit.com/r/SaaS/comments/abc/title/",
    );
  });

  it("leaves non-reddit URLs unchanged", () => {
    expect(displayPostUrl("https://news.ycombinator.com/item?id=123")).toBe(
      "https://news.ycombinator.com/item?id=123",
    );
  });

  it("returns null for invalid input", () => {
    expect(displayPostUrl(null)).toBeNull();
    expect(displayPostUrl("garbage string")).toBeNull();
  });
});
