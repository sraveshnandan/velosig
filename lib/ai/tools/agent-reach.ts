import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { LeadPlatform } from "@/db/schema";
import { cached, type SourceResult, type ToolContext } from "@/lib/ai/tools/shared";

const execFileAsync = promisify(execFile);
const COMMAND_TIMEOUT_MS = 20_000;
export const AGENT_REACH_CHANNELS = ["reddit", "github", "youtube", "web"] as const;
type AgentReachChannel = (typeof AGENT_REACH_CHANNELS)[number];

const BACKEND_BY_CHANNEL: Record<AgentReachChannel, string> = {
  reddit: "opencli",
  github: "github-api",
  youtube: "yt-dlp",
  web: "exa",
};

function platformFor(channel: AgentReachChannel): LeadPlatform {
  return channel === "github" ? "github" : channel === "reddit" ? "reddit" : "web";
}

/** Optional, read-only Agent-Reach bridge. Missing binaries fail soft so native sources continue. */
export function agentReachSearch(ctx: ToolContext, channel: AgentReachChannel, query: string): Promise<SourceResult[]> {
  return cached(ctx, `agent-reach:${channel}:${query.toLowerCase()}`, [], async () => {
    const binary = process.env.AGENT_REACH_BIN || "agent-reach";
    const stateHome = process.env.AGENT_REACH_HOME;
    // Never let a hosted request fall back to the app user's home directory.
    if (!stateHome) return [];
    try {
      const { stdout } = await execFileAsync(binary, [channel, "search", query, "--backend", BACKEND_BY_CHANNEL[channel], "--timeout", "18"], {
        cwd: process.env.AGENT_REACH_WORKDIR || process.cwd(),
        env: { ...process.env, AGENT_REACH_HOME: stateHome },
        timeout: COMMAND_TIMEOUT_MS,
        maxBuffer: 1_500_000,
        windowsHide: true,
      });
      const payload = JSON.parse(stdout.trim()) as { ok?: boolean; items?: Array<Record<string, unknown>> };
      if (!payload.ok || !Array.isArray(payload.items)) return [];
      return payload.items.slice(0, 25).flatMap((item): SourceResult[] => {
        const url = typeof item.url === "string" ? item.url : "";
        if (!/^https?:\/\//i.test(url)) return [];
        return [{
          platform: platformFor(channel),
          url,
          title: typeof item.title === "string" ? item.title.slice(0, 300) : url,
          text: typeof item.text === "string" ? item.text.slice(0, 4_000) : "",
          author: typeof item.author === "string" ? item.author.slice(0, 200) : undefined,
          postedAt: typeof item.published_at === "string" ? item.published_at : undefined,
        }];
      });
    } catch {
      return [];
    }
  });
}
