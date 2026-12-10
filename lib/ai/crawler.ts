import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { normalizeWebsite } from "@/lib/business-schema";

export const PAGE_TIMEOUT_MS = 10_000;
export const MAX_TEXT_CHARS = 15_000;
const MAX_HTML_BYTES = 3_000_000;
const MAX_LINKS = 80;
const MAX_REDIRECTS = 5;

/** Browser-rendered fallback used when the raw HTML is an empty JS shell or blocked. */
const READER_TIMEOUT_MS = 25_000;
const READER_MIN_GAP_MS = 3_000;
const READER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 ScoutBot/1.0";
let nextReaderAt = 0;

export type FetchedPage = {
  url: string;
  title: string;
  description: string;
  text: string;
  links: { url: string; text: string }[];
  socials: { x: string | null; linkedin: string | null; instagram: string | null };
  iconUrl: string | null;
};

export class CrawlError extends Error {}

/* ---------- SSRF guard: only public http(s) hosts ---------- */

function isPrivateIp(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  const normalized = normalizeWebsite(raw);
  if (!normalized) throw new CrawlError(`Not a public http(s) URL: ${raw}`);
  const url = new URL(normalized);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new CrawlError(`Could not resolve ${url.hostname}`);
  if (addrs.some((a) => isPrivateIp(a.address))) throw new CrawlError(`Refusing to fetch private address ${url.hostname}`);
  return url;
}

/* ---------- Fetch with timeout + manual, re-validated redirects ---------- */

export async function fetchHtml(rawUrl: string, signal?: AbortSignal) {
  let url = await assertPublicUrl(rawUrl);
  const timeout = AbortSignal.timeout(PAGE_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(url, {
        redirect: "manual",
        signal: combined,
        cache: "no-store",
        headers: {
          "user-agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 ScoutBot/1.0",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "accept-language": "en-US,en;q=0.9",
        },
      });

      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = await assertPublicUrl(new URL(res.headers.get("location")!, url).toString());
        continue;
      }
      if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 503) {
        throw new CrawlError(`The site blocked automated access (HTTP ${res.status})`);
      }
      if (!res.ok) throw new CrawlError(`HTTP ${res.status}`);

      const type = res.headers.get("content-type") || "";
      if (type && !/html|text\/plain|xml/i.test(type)) throw new CrawlError(`Not an HTML page (${type.split(";")[0]})`);

      return { url: url.toString(), html: await readCapped(res) };
    }
    throw new CrawlError("Too many redirects");
  } catch (err) {
    if (timeout.aborted) throw new CrawlError(`Timed out after ${PAGE_TIMEOUT_MS / 1000}s`);
    if (signal?.aborted) throw err;
    if (err instanceof CrawlError) throw err;
    throw new CrawlError(`Could not load page: ${(err as Error).message}`);
  }
}

async function readCapped(res: Response) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_HTML_BYTES) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/* ---------- HTML → text ---------- */

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–",
  hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", copy: "©", reg: "®", trade: "™",
};

function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(1).find((v) => v != null);

function meta(html: string, key: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if ((attr(tag, "property") ?? attr(tag, "name"))?.toLowerCase() === key) return decode(attr(tag, "content") ?? "").trim();
  }
  return "";
}

function htmlToText(html: string) {
  return decode(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<head\b[\s\S]*?<\/head>/gi, " ")
      .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|form|select|button)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|hr)\b[^>]*>/gi, "\n")
      .replace(/<\/?(p|div|section|article|main|header|aside|li|ul|ol|tr|table|h[1-6]|blockquote|dd|dt)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n[\s]*/g, "\n")
    .trim();
}

const sameSite = (a: string, b: string) => a.replace(/^www\./, "") === b.replace(/^www\./, "");
const ASSET = /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|mp4|mp3|css|js|json|xml|woff2?)$/i;

function parse(html: string, pageUrl: string): FetchedPage {
  const base = new URL(pageUrl);
  const links = new Map<string, string>();
  const socials: FetchedPage["socials"] = { x: null, linkedin: null, instagram: null };

  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[1], "href");
    if (!href || /^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
    let u: URL;
    try {
      u = new URL(decode(href), base);
    } catch {
      continue;
    }
    const host = u.hostname.replace(/^www\./, "");
    if (!socials.x && /^(x|twitter)\.com$/.test(host) && /^\/[^/]+\/?$/.test(u.pathname) && !/\/(intent|share|home)/.test(u.pathname)) socials.x = u.toString();
    if (!socials.linkedin && /(^|\.)linkedin\.com$/.test(host) && /^\/(company|in|showcase)\//.test(u.pathname)) socials.linkedin = u.toString();
    if (!socials.instagram && /(^|\.)instagram\.com$/.test(host) && /^\/[^/]+\/?$/.test(u.pathname) && !/^\/(p|explore)\//.test(u.pathname)) socials.instagram = u.toString();

    if (!/^https?:$/.test(u.protocol) || !sameSite(u.hostname, base.hostname) || ASSET.test(u.pathname)) continue;
    u.hash = "";
    const key = u.toString().replace(/\/$/, "");
    if (key === pageUrl.replace(/\/$/, "") || links.has(key)) continue;
    const text = htmlToText(m[2]).replace(/\s+/g, " ").slice(0, 60);
    links.set(key, text);
    if (links.size >= MAX_LINKS) break;
  }

  let iconUrl: string | null = null;
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = (attr(tag, "rel") ?? "").toLowerCase();
    const href = attr(tag, "href");
    if (!href || !/icon/.test(rel)) continue;
    try {
      const resolved = new URL(decode(href), base).toString();
      if (rel.includes("apple-touch-icon") || !iconUrl) iconUrl = resolved;
    } catch {}
  }

  const title = decode(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim() || meta(html, "og:title");
  const description = meta(html, "description") || meta(html, "og:description");
  const body = htmlToText(html);
  const text = [description && `Meta description: ${description}`, body].filter(Boolean).join("\n\n").slice(0, MAX_TEXT_CHARS);

  return {
    url: pageUrl,
    title,
    description,
    text,
    links: [...links].map(([url, text]) => ({ url, text })),
    socials,
    iconUrl,
  };
}

export async function fetchPage(url: string, signal?: AbortSignal): Promise<FetchedPage> {
  const res = await fetchHtml(url, signal);
  return parse(res.html, res.url);
}

/* ---------- Browser-rendered fallback (r.jina.ai) ---------- */

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new CrawlError("Cancelled"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new CrawlError("Cancelled"));
      },
      { once: true }
    );
  });
}

/** r.jina.ai renders JS apps in a browser and returns readable Markdown (free tier: ~20 req/min). */
export async function fetchRenderedPage(rawUrl: string, signal?: AbortSignal): Promise<FetchedPage> {
  const url = await assertPublicUrl(rawUrl);

  const wait = nextReaderAt - Date.now();
  if (wait > 0) await sleep(wait, signal);
  nextReaderAt = Date.now() + READER_MIN_GAP_MS;

  const timeout = AbortSignal.timeout(READER_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`https://r.jina.ai/${url.toString()}`, {
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { "user-agent": READER_UA, accept: "text/plain" },
    });
  } catch (err) {
    if (timeout.aborted) throw new CrawlError(`The reader timed out after ${READER_TIMEOUT_MS / 1000}s`);
    if (signal?.aborted) throw err;
    throw new CrawlError(`The reader could not load the page: ${(err as Error).message}`);
  }
  if (!res.ok) throw new CrawlError(`The reader could not render the page (HTTP ${res.status})`);

  const raw = (await res.text()).trim();
  const marker = raw.indexOf("Markdown Content:");
  const body = (marker === -1 ? raw : raw.slice(marker + "Markdown Content:".length)).trim();
  if (!body) throw new CrawlError("The reader returned an empty page");

  const title = raw.match(/^Title:\s*(.+)$/m)?.[1]?.trim() ?? "";
  const base = new URL(url);
  const links = new Map<string, string>();
  const socials: FetchedPage["socials"] = { x: null, linkedin: null, instagram: null };

  for (const m of body.matchAll(/\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g)) {
    let link: URL;
    try {
      link = new URL(m[2]);
    } catch {
      continue;
    }
    const host = link.hostname.replace(/^www\./, "");
    if (!socials.x && /^(x|twitter)\.com$/.test(host) && /^\/[^/]+\/?$/.test(link.pathname) && !/\/(intent|share|home)/.test(link.pathname)) socials.x = link.toString();
    if (!socials.linkedin && /(^|\.)linkedin\.com$/.test(host) && /^\/(company|in|showcase)\//.test(link.pathname)) socials.linkedin = link.toString();
    if (!socials.instagram && /(^|\.)instagram\.com$/.test(host) && /^\/[^/]+\/?$/.test(link.pathname) && !/^\/(p|explore)\//.test(link.pathname)) socials.instagram = link.toString();
    if (!sameSite(link.hostname, base.hostname) || ASSET.test(link.pathname)) continue;
    link.hash = "";
    const key = link.toString().replace(/\/$/, "");
    if (key === url.toString().replace(/\/$/, "") || links.has(key)) continue;
    links.set(key, m[1].replace(/\s+/g, " ").trim().slice(0, 60));
    if (links.size >= MAX_LINKS) break;
  }

  const text = body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n\s*\n\s*/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);

  return {
    url: url.toString(),
    title,
    description: "",
    text,
    links: [...links].map(([linkUrl, linkText]) => ({ url: linkUrl, text: linkText })),
    socials,
    iconUrl: null,
  };
}

/** Only allow the agent to crawl the business's own site (any subdomain of it). */
export function isOnSite(url: string, siteHost: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const root = siteHost.replace(/^www\./, "");
    return host === root || host.endsWith(`.${root}`);
  } catch {
    return false;
  }
}
