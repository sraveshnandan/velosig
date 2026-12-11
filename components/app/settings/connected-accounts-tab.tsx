"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Link2, Unlink2, Loader2, CheckCircle2, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { SOCIAL_CONFIG, SOCIAL_PLATFORMS } from "@/lib/social-platforms";
import type { SocialPlatform, SocialStatus } from "@/db/schema";

type Connection = {
  platform: SocialPlatform;
  status: SocialStatus;
  accountHandle: string | null;
};

const STATUS_LABEL: Record<SocialStatus, string> = {
  connected: "Connected",
  connecting: "Connecting…",
  expired: "Reconnect needed",
  not_connected: "Not connected",
};

export function ConnectedAccountsTab() {
  const router = useRouter();
  const [connections, setConnections] = React.useState<Record<string, Connection>>({});
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/computer", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json() as Promise<{ connections?: Connection[] }>;
      })
      .then((data) => {
        if (cancelled) return;
        const map: Record<string, Connection> = {};
        for (const c of data.connections ?? []) map[c.platform] = c;
        setConnections(map);
      })
      .catch(() => {
        if (!cancelled) toast.add({ type: "error", title: "Could not load connected accounts" });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleConnect = (platform: SocialPlatform) => {
    // Signing in needs a human in the live cloud browser, so hand off to the Connect page.
    router.push(`/connect?platform=${platform}`);
  };

  const handleDisconnect = async (platform: SocialPlatform) => {
    const label = SOCIAL_CONFIG[platform].label;
    setBusy(platform);
    try {
      const res = await fetch("/api/computer/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform }),
      });
      if (!res.ok) throw new Error();
      setConnections((prev) => ({
        ...prev,
        [platform]: { platform, status: "not_connected", accountHandle: null },
      }));
      toast.add({ type: "success", title: `${label} disconnected` });
    } catch {
      toast.add({ type: "error", title: `Could not disconnect ${label}` });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {SOCIAL_PLATFORMS.map((platform) => {
          const connection = connections[platform];
          const status = connection?.status ?? "not_connected";
          const connected = status === "connected";
          const label = SOCIAL_CONFIG[platform].label;
          return (
            <div
              key={platform}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors",
                connected ? "border-primary/25 bg-primary/5" : "border-border/60 bg-background/40"
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-sm font-bold">
                  {label.charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{label}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {loading
                      ? "Checking…"
                      : connected && connection?.accountHandle
                        ? `@${connection.accountHandle}`
                        : STATUS_LABEL[status]}
                  </p>
                </div>
              </div>
              {connected || status === "expired" ? (
                <div className="flex items-center gap-1.5">
                  {connected && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <CheckCircle2 className="size-3.5" /> Live
                    </span>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={busy === platform}
                    onClick={() => handleDisconnect(platform)}
                  >
                    {busy === platform ? <Loader2 className="size-3.5 animate-spin" /> : <Unlink2 className="size-3.5" />}
                    Disconnect
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={busy === platform}
                  onClick={() => handleConnect(platform)}
                >
                  {busy === platform ? <Loader2 className="size-3.5 animate-spin" /> : <Link2 className="size-3.5" />}
                  {status === "connecting" ? "Resume" : "Connect"}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p className="inline-flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 text-primary" />
          Connections are read-only research. Scout never posts or DMs without your approval.
        </p>
        <Link href="/connect" className="font-medium text-primary hover:underline">
          Open the connections page
        </Link>
      </div>
    </div>
  );
}
