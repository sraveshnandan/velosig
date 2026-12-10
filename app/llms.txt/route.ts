export const dynamic = "force-static";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://velosig.vercel.app";

const CONTENT = `# Velosig
> Autonomous AI intent discovery, B2B de-anonymization, and 90/10 human-approved outreach for B2B growth teams.

Velosig monitors public social and developer communities (Reddit, X/Twitter, Hacker News, GitHub, Bluesky, and the open web) to detect high-intent buyers, target companies, and competitor post engagers—without auto-posting, auto-DMing, or guessing email addresses.

## Core Pages
- [Home](${BASE_URL}/): Product overview, 4-stage workflow, autonomous agents, and live AI FAQ.
- [Pricing](${BASE_URL}/pricing): Free Starter plan (2 searches/day, 5 leads/run) and Pro Growth plan (10 searches/day, up to 100 leads/run, Cloud Computer Deep Search, Competitor Engagers, 5 schedules).
- [Integrations](${BASE_URL}/integrations): Reddit, X, Hacker News, GitHub, Bluesky, Slack, Discord, Telegram, Resend, SendGrid, Smartlead, Instantly, HubSpot, and BYOK AI models (OpenAI, Google Gemini, Cerebras, Groq, OpenRouter).
- [Security](${BASE_URL}/security): Read-only Cloud Computer allowlist, human-in-the-loop outreach & X DM approval queue, AES-256-GCM BYOK encryption, and zero-guesswork MX/domain email verification.
- [Documentation](${BASE_URL}/docs): Quickstart, Quick vs. Deep Search, Competitor Engager Monitoring, 90/10 Anti-Shadowban formula, Pipelines & Step 2 Drip, BYOK AI, and Inbound Reply Webhooks.
- [Changelog](${BASE_URL}/changelog): Release history and platform updates.
- [Contact](${BASE_URL}/contact): Sales, Pro access, and support inquiries.

## Legal
- [Privacy Policy](${BASE_URL}/privacy)
- [Terms of Service](${BASE_URL}/terms)
`;

export function GET() {
  return new Response(CONTENT, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
