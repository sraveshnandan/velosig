import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared marketing hero, mirroring the landing page's section headings:
 * mono eyebrow pill, tight medium-weight headline, and a measured lede.
 */
export function MarketingHero({
  eyebrow,
  title,
  description,
  align = "center",
  icon,
  className,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "center" | "left";
  icon?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const centered = align === "center";

  return (
    <section className={cn("relative", className)}>
      <div className={cn(centered ? "mx-auto max-w-2xl text-center" : "max-w-3xl text-left")}>
        <span className="app-eyebrow">
          {icon}
          {eyebrow}
        </span>
        <h1
          className={cn(
            "mt-5 text-4xl font-medium leading-[1.02] tracking-[-0.045em] text-foreground sm:text-5xl lg:text-[3.5rem]",
            centered ? "mx-auto max-w-[20ch]" : "max-w-[22ch]"
          )}
        >
          {title}
        </h1>
        {description && (
          <p
            className={cn(
              "mt-4 text-[17px] leading-relaxed text-pretty text-muted-foreground",
              centered ? "mx-auto max-w-[560px]" : "max-w-[560px]"
            )}
          >
            {description}
          </p>
        )}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}
