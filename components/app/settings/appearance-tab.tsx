"use client";

import { Separator } from "@/components/ui/separator";
import { Moon, Sun, Shield } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import * as React from "react";

export function AppearanceTab() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useThemeSync();

  if (!mounted) {
    return (
      <div className="app-panel p-6">
        <button disabled className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-card/60 opacity-60">
          <Moon className="size-4" />
        </button>
      </div>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <div className="app-panel p-6 space-y-6">
      <h2 className="text-lg font-medium tracking-[-0.02em] flex items-center gap-2">
        <Shield className="size-5" /> Appearance
      </h2>
      <Separator />

      <div className="grid gap-4 sm:grid-cols-2">
        <button
          onClick={() => setTheme("light")}
          className={cn(
            "relative flex flex-col items-center justify-center gap-3 rounded-xl border p-6 transition-all",
            !isDark ? "border-primary bg-primary/5" : "hover:bg-sidebar-accent/50"
          )}
        >
          <div className="size-12 rounded-lg bg-white p-2 shadow-sm">
            <Sun className="size-6 text-yellow-500" />
          </div>
          <span className="font-medium">Light</span>
          <span className="text-sm text-muted-foreground">Clean, bright interface</span>
          {!isDark && <div className="absolute -top-2 -right-2 size-5 rounded-full bg-primary flex items-center justify-center"><Sun className="size-3 text-primary-foreground" /></div>}
        </button>

        <button
          onClick={() => setTheme("dark")}
          className={cn(
            "relative flex flex-col items-center justify-center gap-3 rounded-xl border p-6 transition-all",
            isDark ? "border-primary bg-primary/5" : "hover:bg-sidebar-accent/50"
          )}
        >
          <div className="size-12 rounded-lg bg-gray-900 p-2 shadow-sm">
            <Moon className="size-6 text-gray-300" />
          </div>
          <span className="font-medium">Dark</span>
          <span className="text-sm text-muted-foreground">Easy on the eyes</span>
          {isDark && <div className="absolute -top-2 -right-2 size-5 rounded-full bg-primary flex items-center justify-center"><Moon className="size-3 text-primary-foreground" /></div>}
        </button>
      </div>
    </div>
  );
}

function useThemeSync() {
  const emptySubscribe = () => () => {};
  return React.useSyncExternalStore(emptySubscribe, () => true, () => false);
}