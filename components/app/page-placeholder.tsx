import { cn } from "@/lib/utils";

/** Page title row with optional actions on the right. */
export function PageHeader({
  title,
  description,
  eyebrow,
  children,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <span className="app-eyebrow mb-3">{eyebrow}</span>}
        <h1 className="text-3xl font-medium leading-[1.05] tracking-[-0.045em] sm:text-[2.5rem]">{title}</h1>
        {description && <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">{description}</p>}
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
    <section className={cn("app-panel overflow-hidden", className)}>
      {title && (
        <h2 className="border-b border-border px-5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          {title}
        </h2>
      )}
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
