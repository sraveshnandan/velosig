import Link from "next/link";
import { ArrowLeft, Radar } from "lucide-react";
import { SaasNavbar, SaasFooter } from "@/components/app/saas-shell";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SaasNavbar />
      <main className="mx-auto flex flex-1 max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
        <span className="app-eyebrow mt-6">
          <Radar className="size-3.5" />
          404 · Not Found
        </span>
        <h1 className="mt-5 max-w-[22ch] text-3xl font-medium leading-[1.05] tracking-[-0.045em] sm:text-4xl">
          We couldn&apos;t find that page.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The page you requested may have moved or no longer exists.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/">
            <Button className="rounded-full">
              <ArrowLeft className="mr-1.5 size-4" />
              Back to Home
            </Button>
          </Link>
          <Link href="/dashboard">
            <Button variant="outline" className="rounded-full">
              Open Dashboard
            </Button>
          </Link>
        </div>
      </main>
      <SaasFooter />
    </div>
  );
}
