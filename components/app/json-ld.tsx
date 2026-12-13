const BASE_URL = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://velosig.vercel.app";

export const VELOSIG_ORG_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${BASE_URL}#organization`,
  name: "Velosig",
  url: BASE_URL,
  logo: `${BASE_URL}/icon.svg`,
  description:
    "Autonomous AI intent discovery, B2B de-anonymization, and 90/10 human-approved outreach platform.",
  sameAs: ["https://github.com/sraveshnandan/velosig"],
};

export const VELOSIG_SOFTWARE_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${BASE_URL}#software`,
  name: "Velosig",
  operatingSystem: "Web",
  applicationCategory: "BusinessApplication",
  url: BASE_URL,
  image: `${BASE_URL}/opengraph-image.png`,
  publisher: { "@id": `${BASE_URL}#organization` },
  featureList: [
    "Public buying-intent discovery",
    "Intent scoring with source evidence",
    "B2B contact-path verification",
    "Competitor post engager monitoring",
    "Human-reviewed 90/10 outreach drafts",
    "Hosted and self-hosted deployment",
  ],
  description:
    "Monitors Reddit, X, Hacker News, GitHub, Bluesky, and competitor posts to qualify high-intent buyers, verify B2B emails, and draft 90/10 human-approved outreach.",
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "USD",
    lowPrice: "0",
    highPrice: "49",
    offerCount: "2",
  },
};

export const VELOSIG_FAQ_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Does Velosig auto-post comments or send cold DMs without my permission?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Velosig never auto-posts social replies or auto-sends X DMs. Social drafts and X DMs require explicit human review. Email pipelines can send only when the workspace owner enables and configures them.",
      },
    },
    {
      "@type": "Question",
      name: "Can I target companies and enterprises as well as individual buyers?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Switch between Individuals, Startups/Companies, and Enterprise focus modes so every scan matches your exact GTM motion.",
      },
    },
    {
      "@type": "Question",
      name: "How does Velosig verify emails without guessing?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Velosig extracts emails only from public bios, GitHub, and official /team or /contact pages, then runs MX, disposable-domain, and role checks.",
      },
    },
    {
      "@type": "Question",
      name: "Can I use my own AI provider API key (BYOK)?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Connect OpenAI, Google Gemini, Cerebras, Groq, or OpenRouter keys in Marketplace (encrypted with AES-256-GCM) with automatic platform fallback.",
      },
    },
  ],
};

export const VELOSIG_WEBSITE_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${BASE_URL}#website`,
  name: "Velosig",
  url: BASE_URL,
  description:
    "AI buyer-intent discovery and lead operations for teams that want evidence-backed, human-reviewed outreach.",
  publisher: { "@id": `${BASE_URL}#organization` },
  inLanguage: "en-US",
};

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
