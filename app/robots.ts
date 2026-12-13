import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://velosig.vercel.app";

const PUBLIC_ALLOW = [
  "/",
  "/pricing",
  "/integrations",
  "/security",
  "/docs",
  "/changelog",
  "/contact",
  "/privacy",
  "/terms",
  "/llms.txt",
];

const PRIVATE_DISALLOW = [
  "/api/",
  "/admin",
  "/dashboard",
  "/assistant",
  "/leads",
  "/pipelines",
  "/marketplace",
  "/alerts",
  "/schedules",
  "/plans",
  "/billing",
  "/connect",
  "/auth/",
  "/preview-redesign",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: [
          "OAI-SearchBot",
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "Perplexity-User",
          "ClaudeBot",
          "Claude-SearchBot",
          "Claude-User",
          "Google-Extended",
        ],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
