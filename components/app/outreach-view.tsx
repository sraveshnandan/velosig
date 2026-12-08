"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, Loader2, RefreshCw, SkipForward, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  approveAllOutreachAction,
  approveOutreachAction,
  draftXOutreachAction,
  listOutreachAction,
  retryOutreachAction,
  skipOutreachAction,
  updateOutreachAction,
  type OutreachDto,
} from "@/app/actions/x-outreach";
const TONE: Record<string, string> = {
  draft: "bg-primary/10 text-primary",
  queued: "bg-primary/10 text-primary",
  sending: "bg-primary/10 text-primary",
  sent: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  blocked: "bg-destructive/10 text-destructive",
  skipped: "bg-muted text-muted-foreground",
};

const GROUP: { key: string; label: string; statuses: string[] }[] = [
  { key: "review", label: "Waiting for your approval", statuses: ["draft"] },
  { key: "active", label: "Sending", statuses: ["queued", "sending"] },
  { key: "attention", label: "Needs attention", statuses: ["failed", "blocked"] },
  { key: "sent", label: "Sent", statuses: ["sent"] },
  { key: "skipped", label: "Skipped", statuses: ["skipped"] },
];

function DraftCard({ item, onChanged }: { item: OutreachDto; onChanged: () => void }) {
  const [text, setText] = useState(item.message);
  const [busy, setBusy] = useState<"approve" | "save" | "skip" | null>(null);
  const dirty = text.trim() !== item.message.trim();
  const editable = ["draft", "failed", "blocked"].includes(item.status);

  async function save() {
    setBusy("save");
    const r = await updateOutreachAction(item.id, text);
    setBusy(null);
    if (!r.success) return toast.add({ type: "error", title: r.error ?? "Could not save." });
    toast.add({ type: "success", title: "Draft saved" });
    onChanged();
  }

  async function approve() {
    setBusy("approve");
    if (dirty) {
      const saved = await updateOutreachAction(item.id, text);
      if (!saved.success) {
        setBusy(null);
        return toast.add({ type: "error", title: saved.error ?? "Could not save the edits." });
      }
    }
    const r = item.status === "draft" ? await approveOutreachAction(item.id) : await retryOutreachAction(item.id);
    setBusy(null);
    if (!r.success) return toast.add({ type: "error", title: "Could not queue this DM." });
    toast.add({ type: "success", title: "Queued — sending on your computer" });
    onChanged();
  }

  async function skip() {
    setBusy("skip");
    const r = await skipOutreachAction(item.id);
    setBusy(null);
    if (!r.success) return toast.add({ type: "error", title: "Could not skip." });
    onChanged();
  }

  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="truncate text-sm font-medium text-foreground">{item.name || `@${item.handle}`}</span>
            <a href={`https://x.com/${item.handle}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
              @{item.handle} <ExternalLink className="size-3" />
            </a>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${TONE[item.status] ?? "bg-muted text-muted-foreground"}`}>{item.status}</span>
          </div>
          <a href={item.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[11px] text-muted-foreground hover:text-foreground">
            {item.url.replace(/^https?:\/\//, "")} <ExternalLink className="size-3 shrink-0" />
          </a>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        readOnly={!editable}
        rows={3}
        className="mt-2 w-full resize-y rounded-md border bg-background px-2.5 py-2 text-xs leading-relaxed outline-none focus:ring-1 focus:ring-primary read-only:opacity-70"
      />
      <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
        <span className={text.length > 280 ? "text-amber-600" : ""}>{text.length}/280</span>
        <span>{new Date(item.createdAt).toLocaleString()}</span>
      </div>

      {item.error && <p className="mt-2 rounded-md bg-destructive/5 px-2 py-1.5 text-[11px] text-destructive">{item.error}</p>}

      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => void approve()} disabled={busy !== null}>
            {busy === "approve" ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {item.status === "draft" ? "Approve & send" : "Retry send"}
          </Button>
          {dirty && (
            <Button size="sm" variant="outline" onClick={() => void save()} disabled={busy !== null}>
              Save edits
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => void skip()} disabled={busy !== null}>
            {busy === "skip" ? <Loader2 className="size-3.5 animate-spin" /> : <SkipForward className="size-3.5" />}
            Skip
          </Button>
        </div>
      )}
    </div>
  );
}

function Group({ label, items, onChanged }: { label: string; items: OutreachDto[]; onChanged: () => void }) {
  if (!items.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label} <span className="text-muted-foreground/60">· {items.length}</span>
      </h2>
      <div className="grid gap-2 md:grid-cols-2">
        {items.map((it) => (
          <DraftCard key={it.id} item={it} onChanged={onChanged} />
        ))}
      </div>
    </section>
  );
}

export function OutreachView({ initialItems }: { initialItems: OutreachDto[] }) {
  const [items, setItems] = useState<OutreachDto[]>(initialItems);
  const [refreshing, setRefreshing] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  const [drafting, setDrafting] = useState(false);

  const pending = items.filter((i) => i.status === "queued" || i.status === "sending");
  const drafts = items.filter((i) => i.status === "draft");
  const active = items.some((i) => i.status === "queued" || i.status === "sending");


// Sent count is tracked server-side; the UI reflects the approved queue state.

  async function refresh() {
    const r = await listOutreachAction();
    setItems(r.items);
  }

  async function manualRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => void listOutreachAction().then((r) => setItems(r.items)), 4_000);
    return () => clearInterval(id);
  }, [active]);

  async function approveAll() {
    setApprovingAll(true);
    const r = await approveAllOutreachAction();
    setApprovingAll(false);
    if (!r.success) return toast.add({ type: "error", title: "Could not approve the drafts." });
    toast.add({ type: "success", title: `${r.approved} DM${r.approved === 1 ? "" : "s"} queued` });
    await refresh();
  }

  async function draftMore() {
    setDrafting(true);
    const r = await draftXOutreachAction({ limit: 10 });
    setDrafting(false);
    if (!r.success) return toast.add({ type: "error", title: r.error ?? "Could not draft DMs." });
    toast.add({ type: "success", title: `${r.drafted} draft${r.drafted === 1 ? "" : "s"} ready for review` });
    await refresh();
  }

  const groups = useMemo(
    () => GROUP.map((g) => ({ ...g, items: items.filter((i) => g.statuses.includes(i.status)) })).filter((g) => g.items.length > 0),
    [items]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {active ? <Loader2 className="mr-1 inline size-3 animate-spin" /> : null}
          {drafts.length} awaiting approval · {pending.length} in flight · {items.length} total
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void manualRefresh()} disabled={refreshing}>
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => void draftMore()} disabled={drafting}>
            {drafting ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            Draft 10 DMs
          </Button>
          <Button size="sm" onClick={() => void approveAll()} disabled={!drafts.length || approvingAll}>
            {approvingAll ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            Approve all ({drafts.length})
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground">
        Nothing is sent until you approve it. Approved DMs go out one at a time from <span className="font-medium text-foreground">your own X account</span> on your cloud computer, and the daily cap stops runaway volume.
      </div>

      {!items.length && (
        <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
          No drafts yet. Ask the Assistant: <span className="text-foreground">“draft DMs for my X leads above 80”</span>.
        </div>
      )}

      {groups.map((g) => (
        <Group key={g.key} label={g.label} items={g.items} onChanged={() => void refresh()} />
      ))}
    </div>
  );
}
