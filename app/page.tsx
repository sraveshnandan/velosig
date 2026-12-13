import type { Metadata } from "next";
import { LandingPage } from "@/components/app/landing-page";
import {
  JsonLd,
  VELOSIG_FAQ_SCHEMA,
  VELOSIG_ORG_SCHEMA,
  VELOSIG_SOFTWARE_SCHEMA,
  VELOSIG_WEBSITE_SCHEMA,
} from "@/components/app/json-ld";
import { getDbUser } from "@/lib/businesses";
import { getPlan, hasRequestedProAccess } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Velosig — Autonomous AI Intent & Lead Operations",
  description:
    "Detect high-intent buyers across Reddit, X, Hacker News, GitHub & competitor posts—de-anonymized and drafted 90/10 without auto-spam.",
  alternates: { canonical: "/" },
};

export default async function Home() {
  const user = await getDbUser();
  const isPro = user ? getPlan(user) === "pro" : false;
  const hasRequestedPro = user && !isPro ? await hasRequestedProAccess(user.id) : false;
  return (
    <>
      <JsonLd data={VELOSIG_ORG_SCHEMA} />
      <JsonLd data={VELOSIG_SOFTWARE_SCHEMA} />
      <JsonLd data={VELOSIG_FAQ_SCHEMA} />
      <JsonLd data={VELOSIG_WEBSITE_SCHEMA} />
      <LandingPage signedIn={Boolean(user)} isPro={isPro} hasRequestedPro={hasRequestedPro} />
    </>
  );
}
