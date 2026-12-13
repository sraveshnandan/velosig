import "./globals.css";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/app/theme-provider";

// Self-hosted Geist (latin variable woff2, same files next/font/google would
// fetch) so dev/builds never depend on reaching fonts.googleapis.com — that
// download intermittently stalls and falls back with warnings. SIL OFL 1.1.
const geist = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});
const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://velosig.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Velosig — Autonomous AI Intent & Lead Operations",
    template: "%s · Velosig",
  },
  description:
    "Your AI agent that understands your business, detects live buying intent across social & web, and drafts 90/10 human-approved outreach.",
  openGraph: {
    type: "website",
    siteName: "Velosig",
    title: "Velosig — Autonomous AI Intent & Lead Operations",
    description:
      "Detect live buying intent across Reddit, X, Hacker News, GitHub & competitor posts—with zero auto-spam.",
    url: APP_URL,
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Velosig finds public buying signals and prepares human-reviewed outreach",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Velosig — Autonomous AI Intent & Lead Operations",
    description:
      "Detect live buying intent across Reddit, X, Hacker News, GitHub & competitor posts—with zero auto-spam.",
    images: ["/opengraph-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`${geist.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark">
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
