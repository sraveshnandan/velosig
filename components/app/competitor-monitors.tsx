"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Plus, Radar, Swords, Trash2 } from "lucide-react";
import { PlatformIcon } from "@/components/app/brand";
import { ProLockPanel } from "@/components/app/pro-lock-panel";
import { useLeadRun } from "@/components/app/lead-run-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { CompetitorMonitor } from "@/db/schema";

const PLACEHOLDER_URL: Record<CompetitorMonitor["platform"], string> = {
  linkedin: "https://www.linkedin.com/company/competitor/posts/",
  x: "https://x.com/competitor",
  reddit: "https://www.reddit.com/r/SaaS/",
};

export function CompetitorMonitors({
  businessId,
  competitors,
  initialMonitors,
}: {
  businessId: string;
  competitors: string[];
  initialMonitors: CompetitorMonitor[];
}) {
  const { active, starting, startRun, plan } = useLeadRun();
  const [monitors, setMonitors] = useState<CompetitorMonitor[]>(initialMonitors);
  const [open, setOpen] = useState(initialMonitors.length > 0);
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<CompetitorMonitor["platform"]>("linkedin");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (() => {
      setMonitors(initialMonitors);
      setOpen(initialMonitors.length > 0);
      setName("");
      setUrl("");
      setError(null);
    })();
  }, [businessId, initialMonitors]);

  const enabledCount = monitors.filter((m) => m.enabled).length;

  async function addMonitor(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/competitors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ businessId, name, platform, url }),
      });
      const data = (await res.json().catch(() => ({}))) as { monitors?: CompetitorMonitor[]; error?: string };
      if (!res.ok || !data.monitors) {
        setError(data.error || "Could not add competitor monitor.");
        return;
      }
      setMonitors(data.monitors);
      setName("");
      setUrl("");
    } finally {
      setSaving(false);
    }
  }

  async function toggleMonitor(id: string, enabled: boolean) {
    const prev = monitors;
    setMonitors((cur) => cur.map((m) => (m.id === id ? { ...m, enabled } : m)));
    const res = await fetch("/api/competitors", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ businessId, id, enabled }),
    });
    if (!res.ok) setMonitors(prev);
  }

  async function deleteMonitor(id: string) {
    const prev = monitors;
    setMonitors((cur) => cur.filter((m) => m.id !== id));
    const res = await fetch("/api/competitors", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ businessId, id }),
    });
    if (!res.ok) setMonitors(prev);
  }

  if (plan === "free") {
    return (
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium hover:bg-secondary/40">
          <Swords className="size-4 shrink-0 text-primary" />
          Competitor tracking
          <Badge variant="outline">Pro</Badge>
          <ChevronDown className="ml-auto size-4 shrink-0 group-open:rotate-180" />
        </summary>
        <ProLockPanel feature="competitorTracking" variant="inline" className="border-t" />
      </details>
    );
  }

  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2.5 text-left"
        >
          <Swords className="size-4 text-primary" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-sm">Competitor Post-Engager Monitoring</span>
              <Badge variant="secondary" className="text-[11px]">
                {enabledCount} active
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Track people commenting on or asking pricing/alternative questions under competitor posts.
            </p>
          </div>
          {open ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
        </button>

        {enabledCount > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={active || starting}
            onClick={() => startRun("deep", "all")}
            className="gap-1.5"
          >
            <Radar className="size-3.5" />
            Scan engagers (Deep)
          </Button>
        )}
      </div>

      {open && (
        <div className="mt-4 space-y-4 border-t pt-4">
          {competitors.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Detected competitors:</span>
              {competitors.slice(0, 6).map((comp) => (
                <button
                  key={comp}
                  type="button"
                  onClick={() => setName(comp)}
                  className="rounded-md border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  + {comp}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={addMonitor} className="grid gap-2 sm:grid-cols-[1fr_130px_1.5fr_auto]">
            <Input
              placeholder="Competitor name (e.g. Apollo)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <select
              aria-label="Competitor platform"
              value={platform}
              onChange={(e) => setPlatform(e.target.value as CompetitorMonitor["platform"])}
              className="h-9 rounded-md border bg-background px-2.5 text-sm text-foreground"
            >
              <option value="linkedin">LinkedIn</option>
              <option value="x">X / Twitter</option>
              <option value="reddit">Reddit</option>
            </select>
            <Input
              type="url"
              placeholder={PLACEHOLDER_URL[platform]}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
            <Button type="submit" size="sm" disabled={saving} className="h-9 gap-1.5">
              <Plus className="size-3.5" />
              {saving ? "Adding…" : "Add"}
            </Button>
          </form>

          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

          {monitors.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No competitor URLs added yet. Add a competitor&apos;s LinkedIn company posts URL, X profile, or Reddit community above.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {monitors.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlatformIcon platform={m.platform} />
                    <div className="min-w-0">
                      <p className="font-medium truncate">{m.name}</p>
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-md items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground"
                      >
                        <span className="truncate">{m.url}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={m.enabled}
                      aria-label={`Toggle ${m.name} monitor`}
                      onCheckedChange={(checked) => toggleMonitor(m.id, checked)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${m.name} monitor`}
                      onClick={() => deleteMonitor(m.id)}
                    >
                      <Trash2 className="size-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
