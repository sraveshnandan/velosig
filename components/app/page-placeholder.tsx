import { cn } from "@/lib/utils";

/** Page title row with optional actions on the right. */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.04em] sm:text-[2rem]">{title}</h1>
        {description && <p className="mt-1 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  );
}

/** Bordered section with a title and an empty body. */
export function Section({
  title,
  className,
  children,
}: {
  title?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className={cn("app-panel", className)}>
      {title && <h2 className="border-b border-border/60 px-5 py-4 text-sm font-medium tracking-[-0.01em] text-foreground/90">{title}</h2>}
      {children}
    </section>
  );
}

/** Muted "nothing here yet" message used inside sections. */
export function EmptyState({ message, className }: { message: string; className?: string }) {
  return (
    <div className={cn("grid min-h-40 place-items-center p-6 text-sm text-muted-foreground", className)}>
      {message}
    </div>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return <div className="app-page">{children}</div>;
}
