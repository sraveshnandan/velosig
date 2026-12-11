import "./globals.css";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/app/theme-provider";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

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
  },
  twitter: {
    card: "summary_large_image",
    title: "Velosig — Autonomous AI Intent & Lead Operations",
    description:
      "Detect live buying intent across Reddit, X, Hacker News, GitHub & competitor posts—with zero auto-spam.",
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
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark">
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
