import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";

export default function AppNotFound() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="404"
        title="We couldn't find that."
        description="The page, search, or lead you're looking for may have been removed, or it belongs to another workspace."
      />
      <Section title="Nothing here">
        <div className="flex min-h-44 flex-col items-center justify-center gap-4 p-8 text-center">
          <span className="grid size-12 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
            <SearchX className="size-5" />
          </span>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            Check the link, or head back to your leads to pick up where you left off.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link
              href="/leads"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <ArrowLeft className="size-4" />
              Back to leads
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center rounded-full border border-border px-5 text-sm font-medium transition-colors hover:bg-secondary"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </Section>
    </PageShell>
  );
}
