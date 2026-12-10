"use client";

import Link from "next/link";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
      <span className="grid size-12 place-items-center rounded-2xl border border-destructive/30 bg-destructive/10 text-destructive">
        <AlertCircle className="size-6" />
      </span>
      <h1 className="mt-5 text-2xl font-medium tracking-[-0.04em] sm:text-3xl">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        An unexpected error occurred while loading this page. Try refreshing or return home.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={reset} className="rounded-full">
          <RotateCcw className="mr-1.5 size-4" />
          Try again
        </Button>
        <Link href="/">
          <Button variant="outline" className="rounded-full">
            Back to Home
          </Button>
        </Link>
      </div>
    </div>
  );
}
