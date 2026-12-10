import type { Metadata } from "next";
import { PricingView } from "@/components/app/pricing-view";
import { JsonLd, VELOSIG_SOFTWARE_SCHEMA } from "@/components/app/json-ld";
import { getDbUser } from "@/lib/businesses";
import { getPlan, hasRequestedProAccess } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Start discovering high-intent leads for free. Request Pro access for 10 daily scans, 100 leads per run, Cloud Computer Deep Search, and Competitor Engagers.",
  alternates: { canonical: "/pricing" },
};

export default async function PricingPage() {
  const user = await getDbUser();
  const isPro = user ? getPlan(user) === "pro" : false;
  const hasRequestedPro = user && !isPro ? await hasRequestedProAccess(user.id) : false;
  return (
    <>
      <JsonLd data={VELOSIG_SOFTWARE_SCHEMA} />
      <PricingView signedIn={Boolean(user)} isPro={isPro} hasRequestedPro={hasRequestedPro} />
    </>
  );
}
