"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Download, ExternalLink, FileJson, FileSpreadsheet, Loader2, Play, Radar, Send, Sparkles } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { executeAssistantAction } from "@/app/actions/assistant";
import { updateLeadStatusAction } from "@/app/actions/leads";
import type { ActivityItem, AssistantLeadRow, FormField, UiBlock } from "@/lib/ai/assistant/types";
import { LeadAvatar, PostImage } from "@/components/app/lead-media";
import { displayPostUrl, externalUrl } from "@/lib/utils";

const STATUS_TONE: Record<string, string> = {
  new: "bg-primary/10 text-primary",
  contacted: "bg-primary/10 text-primary",
  replied: "bg-emerald-500/10 text-emerald-600",
  ignored: "bg-muted text-muted-foreground",
};

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[status] ?? "bg-muted text-muted-foreground"}`}>
      {status}
    </span>
  );
}

function LeadTable({ title, leads }: { title?: string; leads: AssistantLeadRow[] }) {
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  if (!leads.length) return <p className="text-xs text-muted-foreground">No leads matched.</p>;

  async function cycleStatus(lead: AssistantLeadRow) {
    const order = ["new", "contacted", "replied", "ignored"] as const;
    const current = statuses[lead.id] ?? lead.status;
    const next = order[(order.indexOf(current as (typeof order)[number]) + 1) % order.length];
    setStatuses((prev) => ({ ...prev, [lead.id]: next }));
    const res = await updateLeadStatusAction(lead.id, next);
    if (res?.error) {
      setStatuses((prev) => ({ ...prev, [lead.id]: current }));
      toast.add({ title: "Could not update status", description: res.error, type: "error" });
    } else {
      toast.add({ title: `Marked as ${next}`, description: lead.name, type: "success" });
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      {title && <div className="border-b border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground">{title}</div>}
      <div className="divide-y divide-border/60">
        {leads.map((l) => {
          const st = statuses[l.id] ?? l.status;
          return (
            <div key={l.id} className="flex items-center gap-2 px-2 py-2.5 text-xs sm:gap-3 sm:px-3">
              <LeadAvatar name={l.name} imageUrl={l.authorImageUrl} platform={l.platform} resetKey={l.id} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate font-medium text-foreground">{l.name}</span>
                  <button
                    type="button"
                    onClick={() => void cycleStatus(l)}
                    title="Click to cycle lead status"
                    className="cursor-pointer transition-opacity hover:opacity-80"
                  >
                    <StatusPill status={st} />
                  </button>
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {l.company ? `${l.company} · ` : ""}
                  {l.businessName} · {l.platform}
                  {l.email ? ` · ${l.email}` : ""}
                </div>
              </div>
              <span className="shrink-0 font-semibold tabular-nums text-foreground">{l.score}</span>
              {displayPostUrl(l.postUrl) ? (
                <a href={displayPostUrl(l.postUrl)!} aria-label={`Open original post by ${l.name}`} target="_blank" rel="noreferrer" className="shrink-0 text-muted-foreground hover:text-foreground">
                  <ExternalLink className="size-3.5" />
                </a>
              ) : (
                <span className="shrink-0 text-muted-foreground/50" title="No valid post link">
                  <ExternalLink className="size-3.5" />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LeadCard({ lead, activity }: { lead: AssistantLeadRow; activity: ActivityItem[] }) {
  return (
    <div className="rounded-lg border bg-card p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <LeadAvatar name={lead.name} imageUrl={lead.authorImageUrl} platform={lead.platform} resetKey={lead.id} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold text-foreground">{lead.name}</span>
              <StatusPill status={lead.status} />
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {[lead.role, lead.company].filter(Boolean).join(" at ") || lead.platform} · {lead.businessName}
            </div>
          </div>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{lead.score}/100</span>
      </div>
      {lead.reason && <p className="mt-2 text-[11px] text-muted-foreground">{lead.reason}</p>}
      {lead.postImageUrl && (
        <div className="mt-2">
          <PostImage imageUrl={lead.postImageUrl} postUrl={lead.postUrl} resetKey={lead.id} />
        </div>
      )}
      {lead.tags?.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {lead.tags.map((t) => (
            <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
              {t}
            </span>
          ))}
        </div>
      ) : null}
      {lead.notes ? (
        <p className="mt-2 whitespace-pre-wrap text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">Notes:</span> {lead.notes}
        </p>
      ) : null}
      {lead.email && (
        <p className="mt-1 text-[11px]">
          Email: <span className="font-medium">{lead.email}</span>
        </p>
      )}
      {displayPostUrl(lead.postUrl) ? (
        <a href={displayPostUrl(lead.postUrl)!} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
          Open original post <ExternalLink className="size-3" />
        </a>
      ) : (
        <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">No valid post link</span>
      )}
      {activity.length > 0 && (
        <div className="mt-3 border-t pt-2">
          <div className="mb-1 text-[11px] font-medium text-muted-foreground">Activity</div>
          <ul className="space-y-1">
            {activity.slice(0, 5).map((a, i) => (
              <li key={i} className="text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">{a.channel}</span> · {a.status}
                {a.subject ? ` · ${a.subject}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ConfirmAction({ action, label, summary, params }: { action: string; label: string; summary: string; params: Record<string, unknown> }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    try {
      const res = await executeAssistantAction({ action, params });
      if (res.success) {
        setDone(res.message ?? "Sent.");
        toast.add({ type: "success", title: res.message ?? "Sent." });
      } else {
        toast.add({ type: "error", title: res.error ?? "Failed to send." });
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
      <p className="text-foreground">{summary}</p>
      <div className="mt-2 flex items-center gap-2">
        {done ? (
          <span className="inline-flex items-center gap-1 text-emerald-600">
            <CheckCircle2 className="size-3.5" /> {done}
          </span>
        ) : (
          <button
            type="button"
            onClick={run}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
            {busy ? "Sending…" : label}
          </button>
        )}
      </div>
    </div>
  );
}

function Notice({ tone, text }: { tone: "info" | "warn" | "success"; text: string }) {
  const toneClass = tone === "warn" ? "border-amber-500/30 bg-amber-500/10 text-amber-700" : tone === "success" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" : "border-border bg-secondary/40 text-muted-foreground";
  return <div className={`rounded-lg border px-3 py-2 text-xs ${toneClass}`}>{text}</div>;
}

function Stats({ title, items }: { title?: string; items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      {title && <div className="mb-2 text-[11px] font-medium text-muted-foreground">{title}</div>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((it, i) => (
          <div key={i}>
            <div className="text-lg font-semibold tabular-nums">{it.value}</div>
            <div className="text-[11px] text-muted-foreground">{it.label}</div>
            {it.hint && <div className="text-[10px] text-muted-foreground/70">{it.hint}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function ListBlock({ title, items }: { title?: string; items: { title: string; subtitle?: string; badge?: string }[] }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      {title && <div className="border-b px-3 py-2 text-[11px] font-medium text-muted-foreground">{title}</div>}
      <div className="divide-y">
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-2 px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-foreground">{it.title}</div>
              {it.subtitle && <div className="truncate text-[11px] text-muted-foreground">{it.subtitle}</div>}
            </div>
            {it.badge && <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">{it.badge}</span>}
          </div>
        ))}
        {!items.length && <div className="px-3 py-2 text-[11px] text-muted-foreground">Nothing here yet.</div>}
      </div>
    </div>
  );
}

function Timeline({ title, items }: { title?: string; items: { at: string; title: string; detail?: string; tone?: "info" | "warn" | "success" }[] }) {
  const dot = (t?: string) => (t === "warn" ? "bg-amber-500" : t === "success" ? "bg-emerald-500" : "bg-primary");
  return (
    <div className="rounded-lg border bg-card p-3">
      {title && <div className="mb-2 text-[11px] font-medium text-muted-foreground">{title}</div>}
      <ul className="space-y-2.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-3">
            <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${dot(it.tone)}`} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-foreground">{it.title}</div>
              {it.detail && <div className="text-[11px] text-muted-foreground">{it.detail}</div>}
              <div className="text-[10px] text-muted-foreground/70">{it.at}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BarChart({ title, data }: { title?: string; data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="rounded-lg border bg-card p-3">
      {title && <div className="mb-2 text-[11px] font-medium text-muted-foreground">{title}</div>}
      <div className="space-y-1.5">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-2 text-[11px]">
            <span className="w-24 shrink-0 truncate text-muted-foreground">{d.label}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((d.value / max) * 100)}%` }} />
            </div>
            <span className="w-7 shrink-0 text-right tabular-nums">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LeadForm({
  action,
  title,
  description,
  submitLabel,
  params,
  fields,
}: {
  action: string;
  title: string;
  description?: string;
  submitLabel: string;
  params: Record<string, unknown>;
  fields: FormField[];
}) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const f of fields) v[f.name] = f.value ?? (typeof params[f.name] === "string" ? String(params[f.name]) : "");
    return v;
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await executeAssistantAction({ action, params: { ...params, ...values } });
      if (res.success) {
        setDone(res.message ?? "Saved.");
        toast.add({ type: "success", title: res.message ?? "Saved." });
      } else {
        toast.add({ type: "error", title: res.error ?? "Failed to save." });
      }
    } catch (err) {
      toast.add({ type: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const field = (f: FormField) => {
    const common = "w-full rounded-md border bg-background px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-primary";
    const set = (val: string) => setValues((v) => ({ ...v, [f.name]: val }));
    if (f.type === "textarea") return <textarea required={f.required} rows={2} value={values[f.name] || ""} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} className={common} />;
    if (f.type === "select")
      return (
        <select required={f.required} value={values[f.name] || ""} onChange={(e) => set(e.target.value)} className={common}>
          <option value="">Select…</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    return <input required={f.required} type={f.type === "email" ? "email" : "text"} value={values[f.name] || ""} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} className={common} />;
  };

  if (done) {
    return (
      <div className="rounded-lg border bg-card p-3 text-xs">
        <span className="inline-flex items-center gap-1 text-emerald-600">
          <CheckCircle2 className="size-3.5" /> {done}
        </span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border bg-card p-3 text-xs">
      <div className="font-medium text-foreground">{title}</div>
      {description && <p className="text-[11px] text-muted-foreground">{description}</p>}
      {fields.map((f) => (
        <label key={f.name} className="block space-y-1">
          <span className="text-[11px] text-muted-foreground">{f.label}</span>
          {field(f)}
        </label>
      ))}
      <Button type="submit" size="sm" disabled={busy} className="mt-1">
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} {submitLabel}
      </Button>
    </form>
  );
}

function Preview({ title, label, url, hint }: { title?: string; label: string; url: string; hint?: string }) {
  return (
    <div className="rounded-lg border bg-card p-3 text-xs">
      {title && <div className="mb-1 font-medium text-foreground">{title}</div>}
      {hint && <p className="mb-2 text-[11px] text-muted-foreground">{hint}</p>}
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 font-medium hover:bg-secondary"
      >
        <ExternalLink className="size-3.5" /> {label}
      </a>
    </div>
  );
}

function ImageBlock({ dataUrl, alt }: { dataUrl: string; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={dataUrl} alt={alt ?? "Cloud computer screen"} className="max-w-full rounded-lg border" />;
}

const TASK_TONE: Record<string, string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-primary/10 text-primary",
  waiting_human: "bg-primary/10 text-primary",
  succeeded: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

function TaskCard(props: Extract<UiBlock, { type: "task" }>["props"]) {
  const [live, setLive] = useState({
    title: props.title,
    status: props.status,
    mode: props.mode,
    progress: props.progress,
    result: props.result,
    error: props.error,
  });

  useEffect(() => {
    const active = live.status === "queued" || live.status === "running" || live.status === "waiting_approval";
    if (!active) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/agent-tasks/${encodeURIComponent(props.id)}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json().catch(() => null)) as {
          task?: { title?: string; status?: string; mode?: string; progress?: number; result?: string | null; error?: string | null };
        } | null;
        if (data?.task && !cancelled) {
          const t = data.task;
          setLive((prev) => ({
            title: t.title ?? prev.title,
            status: (t.status as typeof prev.status) ?? prev.status,
            mode: (t.mode as typeof prev.mode) ?? prev.mode,
            progress: typeof t.progress === "number" ? t.progress : prev.progress,
            result: t.result ?? undefined,
            error: t.error ?? undefined,
          }));
        }
      } catch {
        // ignore transient poll errors
      }
    };

    const first = setTimeout(() => void poll(), 1_000);
    const timer = setInterval(() => void poll(), 2_500);
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [props.id, live.status]);

  const { title, status, mode, progress, result, error } = live;
  const id = props.id;
  return (
    <div className="rounded-lg border bg-card p-3 text-xs">
      <div className="flex items-center gap-2">
        <span className="text-sm">⚙️</span>
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{title}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${TASK_TONE[status] ?? "bg-muted text-muted-foreground"}`}>{status.replace("_", " ")}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{mode === "autopilot" ? "Autopilot" : "Needs approval"}</span>
        <span className="font-mono">Task {id.slice(0, 8)}</span>
      </div>
      {result && <p className="mt-2 whitespace-pre-wrap text-[11px] text-muted-foreground">{result}</p>}
      {error && <p className="mt-2 text-[11px] text-destructive">{error}</p>}
      <span className="sr-only">task {id}</span>
    </div>
  );
}

const OUTREACH_TONE: Record<string, string> = {
  draft: "bg-primary/10 text-primary",
  queued: "bg-primary/10 text-primary",
  sending: "bg-primary/10 text-primary",
  sent: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  blocked: "bg-destructive/10 text-destructive",
  skipped: "bg-muted text-muted-foreground",
};

function OutreachBlock({ items, total }: { items: { id: string; name: string; handle: string; message: string; status: string }[]; total: number }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          X DM drafts · {total}
        </span>
      </div>
      <div className="divide-y">
        {items.map((it) => (
          <div key={it.id} className="px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{it.name}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">@{it.handle}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${OUTREACH_TONE[it.status] ?? "bg-muted text-muted-foreground"}`}>{it.status}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">{it.message}</p>
          </div>
        ))}
        {!items.length && <div className="px-3 py-2 text-[11px] text-muted-foreground">No drafts yet.</div>}
      </div>
    </div>
  );
}

function ActionLinksBlock({
  title,
  description,
  links,
}: {
  title?: string;
  description?: string;
  links: { label: string; href: string; description?: string }[];
}) {
  return (
    <div className="rounded-xl border border-border/80 bg-card p-3.5 text-xs">
      {title && <div className="font-semibold text-foreground">{title}</div>}
      {description && <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {links.map((l) => (
          <Link key={l.href + l.label} href={l.href}>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full text-xs">
              {l.label}
              <ArrowUpRight className="size-3.5 text-primary" />
            </Button>
          </Link>
        ))}
      </div>
    </div>
  );
}

function LeadRunLauncherBlock({
  businessId,
  businessName,
  defaultMode = "quick",
}: {
  businessId: string;
  businessName: string;
  defaultMode?: "quick" | "deep";
}) {
  const [mode, setMode] = useState<"quick" | "deep">(defaultMode);
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);

  async function launch() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/leads/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ businessId, mode }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; runId?: string; error?: string };
      const startedId = data.runId ?? data.id;
      if (!res.ok || !startedId) {
        toast.add({ title: "Could not start search", description: data.error || "Please try again.", type: "error" });
      } else {
        setRunId(startedId);
        toast.add({
          title: `${mode === "deep" ? "Deep" : "Quick"} search started`,
          description: `Scanning for ${businessName} leads…`,
          type: "success",
        });
      }
    } catch {
      toast.add({ title: "Could not start search", type: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-primary/25 bg-card p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-primary/15 text-primary">
            <Radar className="size-4" />
          </span>
          <div>
            <div className="font-semibold text-foreground">Lead Generator · {businessName}</div>
            <div className="text-[11px] text-muted-foreground">Choose scan mode and launch immediately</div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "quick" ? "default" : "outline"}
          className="h-7 rounded-full text-xs"
          onClick={() => setMode("quick")}
        >
          <Sparkles className="size-3" /> Quick Search
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "deep" ? "default" : "outline"}
          className="h-7 rounded-full text-xs"
          onClick={() => setMode("deep")}
        >
          <Radar className="size-3" /> Deep Search
        </Button>

        {!runId ? (
          <Button type="button" size="sm" disabled={busy} onClick={() => void launch()} className="ml-auto h-7 rounded-full text-xs">
            {busy ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
            {busy ? "Starting…" : "Start Scan"}
          </Button>
        ) : (
          <Link href={`/leads/runs/${runId}`} className="ml-auto">
            <Button size="sm" variant="outline" className="h-7 gap-1 rounded-full text-xs text-primary">
              View live run <ArrowUpRight className="size-3" />
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}

function ExportLeadsBlock({
  businessName,
  total,
  leads,
}: {
  businessId: string;
  businessName: string;
  total: number;
  leads: AssistantLeadRow[];
}) {
  function download(format: "csv" | "json") {
    const slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "velosig";
    if (format === "json") {
      const blob = new Blob([JSON.stringify(leads, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}-leads.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const headers = ["Name", "Username", "Company", "Role", "Email", "Platform", "Score", "Status", "Post URL", "Profile URL", "Author Image URL", "Post Image URL"];
      const esc = (v: unknown) => {
        const s = String(v ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const rows = leads.map((l) =>
        [l.name, l.username, l.company, l.role, l.email, l.platform, l.score, l.status, externalUrl(l.postUrl) ?? "", externalUrl(l.profileUrl) ?? "", externalUrl(l.authorImageUrl) ?? "", externalUrl(l.postImageUrl) ?? ""].map(esc).join(",")
      );
      const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}-leads.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
    toast.add({ title: `Exported ${leads.length} leads (${format.toUpperCase()})`, type: "success" });
  }

  return (
    <div className="rounded-xl border border-border/80 bg-card p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-foreground">Export Leads · {businessName}</div>
          <div className="text-[11px] text-muted-foreground">{total} lead{total === 1 ? "" : "s"} ready to download</div>
        </div>
        <Download className="size-4 text-primary" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full text-xs" onClick={() => download("csv")}>
          <FileSpreadsheet className="size-3.5 text-primary" /> Download CSV
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full text-xs" onClick={() => download("json")}>
          <FileJson className="size-3.5 text-muted-foreground" /> Download JSON
        </Button>
      </div>
    </div>
  );
}

export function AssistantBlock({ block }: { block: UiBlock }) {
  switch (block.type) {
    case "lead_table":
      return <LeadTable title={block.props.title} leads={block.props.leads} />;
    case "lead_card":
      return <LeadCard lead={block.props.lead} activity={block.props.activity} />;
    case "confirm_action":
      return <ConfirmAction action={block.props.action} label={block.props.label} summary={block.props.summary} params={block.props.params} />;
    case "notice":
      return <Notice tone={block.props.tone} text={block.props.text} />;
    case "stats":
      return <Stats title={block.props.title} items={block.props.items} />;
    case "list":
      return <ListBlock title={block.props.title} items={block.props.items} />;
    case "timeline":
      return <Timeline title={block.props.title} items={block.props.items} />;
    case "bar_chart":
      return <BarChart title={block.props.title} data={block.props.data} />;
    case "form":
      return (
        <LeadForm
          action={block.props.action}
          title={block.props.title}
          description={block.props.description}
          submitLabel={block.props.submitLabel}
          params={block.props.params}
          fields={block.props.fields}
        />
      );
    case "preview":
      return <Preview title={block.props.title} label={block.props.label} url={block.props.url} hint={block.props.hint} />;
    case "image":
      return <ImageBlock dataUrl={block.props.dataUrl} alt={block.props.alt} />;
    case "task":
      return <TaskCard {...block.props} />;
    case "outreach":
      return <OutreachBlock items={block.props.items} total={block.props.total} />;
    case "action_links":
      return <ActionLinksBlock {...block.props} />;
    case "lead_run_launcher":
      return <LeadRunLauncherBlock {...block.props} />;
    case "export_leads":
      return <ExportLeadsBlock {...block.props} />;
    default:
      return null;
  }
}
