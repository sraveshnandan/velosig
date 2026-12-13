import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Mail, ShieldCheck, Sparkles } from "lucide-react";
import AnimatedContent from "@/components/AnimatedContent";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { MarketingHero } from "@/components/app/marketing-hero";
import { ContactForm } from "@/components/app/contact-form";
import { VelosigSpotlightCard } from "@/components/app/velosig-bits";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Contact & Support",
  description:
    "Reach the Velosig team for Pro access, BYOK configuration, integrations, or enterprise security inquiries.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      <SaasNavbar signedIn={Boolean(user)} />

      <main className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 sm:py-24">
        <MarketingHero
          eyebrow="Contact & Support"
          title="Talk with the Velosig team."
          description="Questions about Pro access, BYOK setup, integrations, or enterprise security? Reach out anytime."
        />

        <div className="mx-auto mt-14 grid max-w-4xl gap-6 md:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-4">
            <AnimatedContent distance={16} duration={0.45}>
              <VelosigSpotlightCard className="p-5">
                <Mail className="size-4 text-primary" />
                <h2 className="mt-3 text-base font-medium">Direct Email</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Reach support &amp; onboarding directly at{" "}
                  <a href="mailto:kumarsravesh39@gmail.com" className="text-primary hover:underline">
                    kumarsravesh39@gmail.com
                  </a>
                </p>
              </VelosigSpotlightCard>
            </AnimatedContent>

            <AnimatedContent distance={16} duration={0.45} delay={0.05}>
              <VelosigSpotlightCard className="p-5">
                <Sparkles className="size-4 text-primary" />
                <h2 className="mt-3 text-base font-medium">Request Pro Access</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Already signed in? Submit a Pro upgrade request directly from your workspace.
                </p>
                <Link
                  href={user ? "/billing" : "/sign-up"}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {user ? "Go to Plans" : "Create an account"} <ArrowRight className="size-3" />
                </Link>
              </VelosigSpotlightCard>
            </AnimatedContent>

            <AnimatedContent distance={16} duration={0.45} delay={0.1}>
              <VelosigSpotlightCard className="p-5">
                <div className="flex items-center gap-4">
                  <Link href="/docs" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <BookOpen className="size-3.5 text-primary" /> Docs
                  </Link>
                  <Link href="/security" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <ShieldCheck className="size-3.5 text-primary" /> Security
                  </Link>
                </div>
              </VelosigSpotlightCard>
            </AnimatedContent>
          </div>

          <AnimatedContent distance={18} duration={0.5} delay={0.08}>
            <VelosigSpotlightCard className="p-6">
              <ContactForm />
            </VelosigSpotlightCard>
          </AnimatedContent>
        </div>
      </main>

      <SaasFooter />
    </div>
  );
}
