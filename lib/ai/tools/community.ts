import "server-only";
import {
  BOT_UA,
  cached,
  claimExtraPage,
  clip,
  getJson,
  log,
  stripHtml,
  throttle,
  type SourceResult,
  type ToolContext,
} from "@/lib/ai/tools/shared";
import { webSearch } from "@/lib/ai/tools/web-search";

const DAY = 86_400;

/* ---------- reddit_search ---------- */

type RedditTimeframe = "hour" | "day" | "week" | "month" | "year" | "all";

type RedditPost = {
  title: string;
  selftext?: string;
  permalink: string;
  author: string;
  created_utc: number;
  subreddit: string;
  over_18?: boolean;
  stickied?: boolean;
  score?: number;
  num_comments?: number;
  preview?: { images?: { source?: { url?: string } }[] } | null;
  thumbnail?: string | null;
};

type RedditListing = {
  data?: {
    after?: string | null;
    children?: { data: RedditPost }[];
  };
};

/** Reddit's public API hangs from most datacenter IPs — probe it briefly, then fail fast. */
const REDDIT_PROBE_TIMEOUT_MS = 4_000;
/** How long the direct Reddit paths stay disabled after a failed probe. */
const REDDIT_COOLDOWN_MS = 10 * 60_000;
let redditDirectDownUntil = 0;

/** One Reddit page. Tries the public JSON API first, then app-only OAuth. */
async function redditPage(ctx: ToolContext, path: string, params: URLSearchParams): Promise<RedditListing | null> {
  // 1. Public JSON (Reddit blocks it from some IPs / hosting providers).
  try {
    await throttle("www.reddit.com", 6_000, ctx.signal);
    return await getJson<RedditListing>(`https://www.reddit.com${path}.json?${params}`, {
      signal: withTimeout(ctx.signal, REDDIT_PROBE_TIMEOUT_MS),
      headers: { "user-agent": BOT_UA, accept: "application/json" },
    });
  } catch (err) {
    if (ctx.signal?.aborted) throw err;
    log("reddit_search", "public JSON unavailable", err);
  }
  // 2. Optional app-only OAuth (read-only, no user login) when REDDIT_CLIENT_ID/SECRET are set.
  const token = await redditAppToken(withTimeout(ctx.signal, REDDIT_PROBE_TIMEOUT_MS)).catch((err) => {
    log("reddit_search", "app-only OAuth unavailable", err);
    return null;
  });
  if (!token) return null;
  try {
    await throttle("oauth.reddit.com", 1_000, ctx.signal);
    return await getJson<RedditListing>(`https://oauth.reddit.com${path}?${params}`, {
      signal: withTimeout(ctx.signal, REDDIT_PROBE_TIMEOUT_MS),
      headers: { "user-agent": BOT_UA, authorization: `Bearer ${token}`, accept: "application/json" },
    });
  } catch (err) {
    if (ctx.signal?.aborted) throw err;
    log("reddit_search", "app-only OAuth page failed", err);
    return null;
  }
}

/** Aborts the request after `ms`, and also when the run is aborted. */
function withTimeout(signal: AbortSignal | undefined, ms: number) {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function mapRedditPosts(data: RedditListing): SourceResult[] {
  return (data.data?.children ?? [])
    .map((c) => c.data)
    .filter((p) => !p.over_18 && !p.stickied && p.author && !["[deleted]", "AutoModerator"].includes(p.author))
    .map((p) => {
      const previewUrl = p.preview?.images?.[0]?.source?.url?.replace(/&amp;/g, "&");
      const thumb = p.thumbnail && /^https?:\/\//.test(p.thumbnail) ? p.thumbnail : undefined;
      return {
        platform: "reddit" as const,
        url: `https://www.reddit.com${p.permalink}`,
        title: `r/${p.subreddit}: ${p.title}`,
        text: clip(p.selftext?.trim() || p.title, 2000),
        author: p.author,
        authorUrl: `https://www.reddit.com/user/${p.author}`,
        postImageUrl: previewUrl || thumb,
        postedAt: new Date(p.created_utc * 1000).toISOString(),
        engagement: p.score,
        commentCount: p.num_comments,
      };
    });
}

export function redditSearch(
  ctx: ToolContext,
  query: string,
  timeframe: RedditTimeframe = "month",
  subreddit?: string | null
): Promise<SourceResult[]> {
  const sub = subreddit?.replace(/^\/?r\//i, "").replace(/[^A-Za-z0-9_]/g, "") || null;
  const t = (["hour", "day", "week", "month", "year", "all"] as const).includes(timeframe) ? timeframe : "month";

  return cached(ctx, `reddit_search:${sub ?? ""}:${t}:${query.toLowerCase()}`, [], async () => {
    // Relevance (not "new") and the largest page Reddit allows: one request, 4x the recall.
    const base = new URLSearchParams({ q: query, sort: "relevance", t, limit: "100", raw_json: "1" });
    if (sub) base.set("restrict_sr", "1");
    const path = sub ? `/r/${sub}/search` : "/search";

    // Known-dead direct API? Skip straight to the web fallback (saves ~10 s per query).
    const directDown = Date.now() < redditDirectDownUntil;
    const data = directDown ? null : await redditPage(ctx, path, base);
    if (!data) {
      // The direct API is unreachable from this host: stop paying the timeout on every query.
      redditDirectDownUntil = Date.now() + REDDIT_COOLDOWN_MS;
      // 3. Last resort: a site:reddit.com web search (snippets only, counts toward the web budget).
      const results = await webSearch(ctx, query, sub ? `reddit.com/r/${sub}` : "reddit.com");
      return results.filter((r) => r.platform === "reddit" && /\/comments\//.test(r.url));
    }

    const posts = mapRedditPosts(data);
    // One extra page when the first was full and the run still has pagination budget.
    const after = data.data?.after;
    if (posts.length >= 100 && after && claimExtraPage(ctx)) {
      const next = new URLSearchParams(base);
      next.set("after", after);
      const page2 = await redditPage(ctx, path, next);
      if (page2) {
        const seen = new Set(posts.map((p) => p.url));
        for (const post of mapRedditPosts(page2)) {
          if (seen.has(post.url)) continue;
          seen.add(post.url);
          posts.push(post);
        }
      }
    }
    return posts;
  });
}

let redditToken: { value: string; expires: number } | null = null;

async function redditAppToken(signal?: AbortSignal) {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (redditToken && redditToken.expires > Date.now() + 60_000) return redditToken.value;
  const data = await getJson<{ access_token?: string; expires_in?: number }>("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    signal,
    headers: {
      "user-agent": BOT_UA,
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!data.access_token) return null;
  redditToken = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return redditToken.value;
}

/* ---------- hn_search (Algolia, last 30 days) ---------- */

type HnHits = {
  hits?: {
    objectID: string;
    title?: string | null;
    story_title?: string | null;
    story_text?: string | null;
    comment_text?: string | null;
    author: string;
    created_at: string;
    points?: number | null;
    num_comments?: number | null;
  }[];
  nbPages?: number;
};

function mapHnHits(data: HnHits): SourceResult[] {
  return (data.hits ?? []).map((h) => {
    const body = stripHtml(h.comment_text ?? h.story_text ?? "");
    return {
      platform: "hackernews" as const,
      url: `https://news.ycombinator.com/item?id=${h.objectID}`,
      title: h.title ?? (h.story_title ? `Comment on: ${h.story_title}` : "Hacker News comment"),
      text: clip(body || h.title || "", 2000),
      author: h.author,
      authorUrl: `https://news.ycombinator.com/user?id=${encodeURIComponent(h.author)}`,
      postedAt: h.created_at,
      engagement: h.points ?? undefined,
      commentCount: h.num_comments ?? undefined,
    };
  });
}

export function hnSearch(ctx: ToolContext, query: string): Promise<SourceResult[]> {
  return cached(ctx, `hn_search:${query.toLowerCase()}`, [], async () => {
    await throttle("hn.algolia.com", 500, ctx.signal);
    const since = Math.floor(Date.now() / 1000) - 30 * DAY;
    const params = new URLSearchParams({
      query,
      tags: "(story,comment)",
      numericFilters: `created_at_i>${since}`,
      hitsPerPage: "50",
    });
    // /search ranks by relevance inside the 30-day window; /search_by_date (the old
    // behaviour) only ever returned the newest match, however loosely related.
    const data = await getJson<HnHits>(`https://hn.algolia.com/api/v1/search?${params}`, {
      signal: ctx.signal,
    });
    const hits = mapHnHits(data);
    if (hits.length >= 50 && (data.nbPages ?? 1) > 1 && claimExtraPage(ctx)) {
      const next = new URLSearchParams(params);
      next.set("page", "2");
      const page2 = await getJson<HnHits>(`https://hn.algolia.com/api/v1/search?${next}`, { signal: ctx.signal });
      const seen = new Set(hits.map((h) => h.url));
      for (const hit of mapHnHits(page2)) {
        if (seen.has(hit.url)) continue;
        seen.add(hit.url);
        hits.push(hit);
      }
    }
    return hits;
  });
}

/* ---------- bluesky_search (public AppView, no auth) ---------- */

type BskyPosts = {
  posts?: {
    uri: string;
    author: { handle: string; displayName?: string; description?: string; avatar?: string };
    record: { text?: string; createdAt?: string };
    embed?: {
      images?: { image: string }[];
      media?: { images?: { image: string }[] };
    };
    indexedAt?: string;
    likeCount?: number;
    replyCount?: number;
  }[];
  cursor?: string;
};

function mapBskyPosts(data: BskyPosts): SourceResult[] {
  return (data.posts ?? []).map((p) => {
    const rkey = p.uri.split("/").pop();
    const profile = `https://bsky.app/profile/${p.author.handle}`;
    const name = p.author.displayName?.trim();
    return {
      platform: "bluesky" as const,
      url: `${profile}/post/${rkey}`,
      title: `${name || p.author.handle} on Bluesky`,
      // Include the bio: find_email checks it for a publicly written address.
      text: clip(
        [p.record.text ?? "", p.author.description ? `\n\nAuthor bio: ${p.author.description}` : ""].join(""),
        2000
      ),
      author: name ? `${name} (@${p.author.handle})` : `@${p.author.handle}`,
      authorUrl: profile,
      authorImageUrl: p.author.avatar,
      postImageUrl: p.embed?.images?.[0]?.image ?? p.embed?.media?.images?.[0]?.image,
      postedAt: p.record.createdAt ?? p.indexedAt,
      engagement: p.likeCount,
      commentCount: p.replyCount,
    };
  });
}

export function blueskySearch(ctx: ToolContext, query: string): Promise<SourceResult[]> {
  return cached(ctx, `bluesky_search:${query.toLowerCase()}`, [], async () => {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const base = new URLSearchParams({ q: query, limit: "50", since });

    // public.api.bsky.app is often 403 for search; api.bsky.app serves the same public AppView.
    let data: BskyPosts | null = null;
    for (const host of ["api.bsky.app", "public.api.bsky.app"]) {
      try {
        await throttle(host, 1_000, ctx.signal);
        // "top" = most engaged posts in the window (relevance), not just the newest.
        const params = new URLSearchParams(base);
        params.set("sort", "top");
        data = await getJson<BskyPosts>(`https://${host}/xrpc/app.bsky.feed.searchPosts?${params}`, {
          signal: ctx.signal,
          headers: { "user-agent": BOT_UA, accept: "application/json" },
        });
        break;
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("bluesky_search", `${host} failed`, err);
      }
    }
    if (!data) return [];

    const posts = mapBskyPosts(data);
    // Low-engagement queries can come back thin — top up with the newest matches.
    if (posts.length < 8) {
      try {
        await throttle("api.bsky.app", 1_000, ctx.signal);
        const latest = new URLSearchParams(base);
        latest.set("sort", "latest");
        const extra = await getJson<BskyPosts>(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?${latest}`, {
          signal: ctx.signal,
          headers: { "user-agent": BOT_UA, accept: "application/json" },
        });
        const seen = new Set(posts.map((p) => p.url));
        for (const post of mapBskyPosts(extra)) {
          if (seen.has(post.url)) continue;
          seen.add(post.url);
          posts.push(post);
        }
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("bluesky_search", "latest top-up failed", err);
      }
    }

    if (posts.length >= 50 && data.cursor && claimExtraPage(ctx)) {
      const next = new URLSearchParams(base);
      next.set("sort", "top");
      next.set("cursor", data.cursor);
      try {
        await throttle("api.bsky.app", 1_000, ctx.signal);
        const page2 = await getJson<BskyPosts>(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?${next}`, {
          signal: ctx.signal,
          headers: { "user-agent": BOT_UA, accept: "application/json" },
        });
        const seen = new Set(posts.map((p) => p.url));
        for (const post of mapBskyPosts(page2)) {
          if (seen.has(post.url)) continue;
          seen.add(post.url);
          posts.push(post);
        }
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("bluesky_search", "cursor page failed", err);
      }
    }
    return posts;
  });
}

/* ---------- github_search (issues: "alternative to X", feature requests) ---------- */

type GhIssues = {
  items?: {
    html_url: string;
    title: string;
    body?: string | null;
    user?: { login: string; html_url: string; avatar_url?: string };
    created_at: string;
    comments?: number;
    reactions?: { total_count?: number };
  }[];
  total_count?: number;
};

export function githubSearch(ctx: ToolContext, query: string): Promise<SourceResult[]> {
  return cached(ctx, `github_search:${query.toLowerCase()}`, [], async () => {
    const token = process.env.GITHUB_TOKEN;
    // Unauthenticated search allows 10 requests/minute.
    await throttle("api.github.com", token ? 2_000 : 6_000, ctx.signal);
    const since = new Date(Date.now() - 30 * DAY * 1000).toISOString().slice(0, 10);
    // No `sort` parameter: GitHub then returns best matches. The old `sort=created`
    // threw relevance away and only ever showed the newest issue with the words.
    const params = new URLSearchParams({ q: `${query} is:issue created:>${since}`, per_page: "30" });
    const headers = {
      accept: "application/vnd.github+json",
      "user-agent": BOT_UA,
      "x-github-api-version": "2022-11-28",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };

    const data = await getJson<GhIssues>(`https://api.github.com/search/issues?${params}`, {
      signal: ctx.signal,
      headers,
    });
    const items = (data.items ?? []).map((i) => ({
      platform: "github" as const,
      url: i.html_url,
      title: i.title,
      text: clip((i.body ?? i.title).trim(), 2000),
      author: i.user?.login,
      authorUrl: i.user?.html_url,
      authorImageUrl: i.user?.avatar_url,
      postedAt: i.created_at,
      engagement: i.reactions?.total_count ?? undefined,
      commentCount: i.comments ?? undefined,
    }));

    const perPage = Number(params.get("per_page") ?? 30);
    if (items.length >= perPage && (data.total_count ?? 0) > items.length && claimExtraPage(ctx)) {
      const next = new URLSearchParams(params);
      next.set("page", "2");
      try {
        const page2 = await getJson<GhIssues>(`https://api.github.com/search/issues?${next}`, { signal: ctx.signal, headers });
        const seen = new Set(items.map((i) => i.url));
        for (const i of page2.items ?? []) {
          const url = i.html_url;
          if (seen.has(url)) continue;
          seen.add(url);
          items.push({
            platform: "github" as const,
            url,
            title: i.title,
            text: clip((i.body ?? i.title).trim(), 2000),
            author: i.user?.login,
            authorUrl: i.user?.html_url,
            authorImageUrl: i.user?.avatar_url,
            postedAt: i.created_at,
            engagement: i.reactions?.total_count ?? undefined,
            commentCount: i.comments ?? undefined,
          });
        }
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("github_search", "page 2 failed", err);
      }
    }
    return items;
  });
}
