import "server-only";
import {
  BROWSER_UA,
  cached,
  clip,
  getJson,
  log,
  platformForUrl,
  type SourceResult,
  type ToolContext,
} from "@/lib/ai/tools/shared";

/**
 * web_search(query, site?) — free provider chain:
 *   Tavily (if TAVILY_API_KEY) → SearXNG (if SEARXNG_URL).
 * The next provider is tried only when the previous one fails or returns nothing.
 *
 * DuckDuckGo HTML was removed: from datacenter IPs it answers with a bot check
 * (HTTP 202 + "anomaly"/"captcha"), which cost ~0.8 s and a wasted round trip
 * on every run. The in-app browser agent still uses a real browser.
 */

/** A site argument like "linkedin.com/posts" → host + path prefix. */
type SiteTarget = { host: string; path: string };

function parseSite(site?: string | null): SiteTarget | null {
  const raw = site?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!raw) return null;
  const [host, ...rest] = raw.split("/");
  const cleanHost = host.replace(/^www\./, "").toLowerCase();
  if (!cleanHost || !cleanHost.includes(".")) return null;
  const path = rest.length ? `/${rest.join("/").toLowerCase()}` : "";
  return { host: cleanHost, path };
}

/** Event-shaped queries read better from the news index (it returns a publish date). */
const EVENT_QUERY_RE =
  /\b(release[ds]?|releasing|launch(?:ed|ing)?|ship(?:ped|ping)?|funding|raised|hiring|announc\w*|acqui\w*|expanding|merger|ipo|new (?:ceo|cro|cfo|cto|coo))\b/i;

export function webSearch(ctx: ToolContext, query: string, site?: string | null): Promise<SourceResult[]> {
  const target = parseSite(site);

  return cached(ctx, `web_search:${query.toLowerCase()}:${target?.host ?? ""}${target?.path ?? ""}`, [], async () => {
    if (ctx.webSearches >= ctx.maxWebSearches) {
      log("web_search", `budget of ${ctx.maxWebSearches} searches reached, skipping "${query}"`);
      return [];
    }
    ctx.webSearches++;
    // The first web search of a run gets the high-precision pass; the rest stay cheap.
    const precise = ctx.webSearches === 1;

    const providers: [string, () => Promise<SourceResult[]>][] = [];
    if (process.env.TAVILY_API_KEY) providers.push(["tavily", () => tavily(query, ctx, target, precise)]);
    if (process.env.SEARXNG_URL) providers.push(["searxng", () => searxng(query, ctx, target)]);

    for (const [name, run] of providers) {
      try {
        const results = await run();
        if (results.length) return results;
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("web_search", `${name} failed`, err);
      }
    }
    return [];
  });
}

function toResult(url: string, title: string, text: string, postedAt?: string | null): SourceResult {
  return {
    platform: platformForUrl(url),
    url,
    title: clip(title.trim(), 300),
    text: clip(text.trim(), 1500),
    ...(postedAt ? { postedAt } : {}),
  };
}

/** Keeps only results under the requested path (e.g. linkedin.com/posts). */
function filterByPath(results: SourceResult[], path: string) {
  if (!path) return results;
  const narrowed = results.filter((r) => {
    try {
      return new URL(r.url).pathname.toLowerCase().startsWith(path);
    } catch {
      return false;
    }
  });
  // A host with no results on that path is still better than no results at all.
  return narrowed.length ? narrowed : results;
}

async function tavily(
  query: string,
  ctx: ToolContext,
  target: SiteTarget | null,
  precise: boolean
): Promise<SourceResult[]> {
  const body: Record<string, unknown> = {
    query,
    max_results: 20,
    search_depth: precise ? "advanced" : "basic",
    time_range: "month",
  };
  if (precise) body.chunks_per_source = 3;
  if (EVENT_QUERY_RE.test(query)) body.topic = "news";
  // Real domain filter instead of a "site:" string the provider may ignore.
  if (target?.host) body.include_domains = [target.host];

  let data = await getJson<{
    results?: { url: string; title: string; content: string; published_date?: string }[];
  }>("https://api.tavily.com/search", {
    method: "POST",
    signal: ctx.signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
    body: JSON.stringify(body),
  });

  const results = (data.results ?? []).map((r) => toResult(r.url, r.title, r.content, r.published_date));

  // The hard domain filter can exclude everything (the provider's index may not
  // carry that path). Retry once without it, keeping the old text filter.
  if (results.length < 3 && target?.host) {
    log("web_search", `only ${results.length} results for ${target.host} — widening the filter`);
    const retry: Record<string, unknown> = { ...body };
    delete retry.include_domains;
    retry.query = target.path ? `${query} ${target.host}${target.path}` : `${query} ${target.host}`;
    data = await getJson<{
      results?: { url: string; title: string; content: string; published_date?: string }[];
    }>("https://api.tavily.com/search", {
      method: "POST",
      signal: ctx.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
      body: JSON.stringify(retry),
    });
    const widened = (data.results ?? []).map((r) => toResult(r.url, r.title, r.content, r.published_date));
    const seen = new Set(results.map((r) => r.url));
    for (const r of widened) {
      if (seen.has(r.url)) continue;
      seen.add(r.url);
      results.push(r);
    }
  }

  return filterByPath(results, target?.path ?? "");
}

async function searxng(query: string, ctx: ToolContext, target: SiteTarget | null): Promise<SourceResult[]> {
  const base = process.env.SEARXNG_URL!.replace(/\/+$/, "");
  const q = target?.host ? `${query} site:${target.host}${target.path}` : query;
  const data = await getJson<{ results?: { url: string; title: string; content?: string; publishedDate?: string }[] }>(
    `${base}/search?q=${encodeURIComponent(q)}&format=json&time_range=month`,
    { signal: ctx.signal, headers: { "user-agent": BROWSER_UA, accept: "application/json" } }
  );
  const results = (data.results ?? []).slice(0, 20).map((r) => toResult(r.url, r.title, r.content ?? "", r.publishedDate));
  return filterByPath(results, target?.path ?? "");
}
