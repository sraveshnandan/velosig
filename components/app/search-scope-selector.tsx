"use client";

import { Building2, Landmark, Layers, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SEARCH_SCOPES, SEARCH_SCOPE_MAP, type SearchScope } from "@/lib/search-scope";
import { cn } from "@/lib/utils";

const SCOPE_ICON: Record<SearchScope, React.ComponentType<{ className?: string }>> = {
  all: Layers,
  individual: User,
  company: Building2,
  enterprise: Landmark,
};

export function SearchScopeSelector({
  value,
  onChange,
  compact = false,
  className,
}: {
  value: SearchScope;
  onChange: (scope: SearchScope) => void;
  compact?: boolean;
  className?: string;
}) {
  const activeMeta = SEARCH_SCOPE_MAP[value] ?? SEARCH_SCOPE_MAP.all;

  return (
    <div className={cn("space-y-1.5", className)} onClick={(e) => e.stopPropagation()}>
      <div
        role="radiogroup"
        aria-label="Target audience"
        className={cn(
          "grid grid-cols-4 gap-1 rounded-lg border bg-muted/40 p-1",
          compact ? "text-[11px]" : "text-xs"
        )}
      >
        {SEARCH_SCOPES.map((item) => {
          const Icon = SCOPE_ICON[item.value];
          const selected = value === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onChange(item.value);
              }}
              className={cn(
                "flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 font-medium transition-colors",
                selected
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/70"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3 shrink-0" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
      <p className={cn("leading-snug text-muted-foreground", compact ? "text-[11px] px-0.5" : "text-xs")}>
        {activeMeta.description}
      </p>
    </div>
  );
}

export function SearchScopeBadge({ scope }: { scope?: SearchScope | string | null }) {
  if (!scope || scope === "all") return null;
  const meta = SEARCH_SCOPE_MAP[scope as SearchScope];
  if (!meta) return null;
  const Icon = SCOPE_ICON[meta.value];
  return (
    <Badge variant="outline" className="gap-1 px-1.5 py-0 text-[10px] font-medium">
      <Icon className="size-2.5" />
      {meta.shortLabel}
    </Badge>
  );
}
