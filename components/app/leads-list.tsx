"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format, formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  RefreshCcw,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  History,
  Mail,
  Phone,
  MessageSquareReply,
  Monitor,
  Send,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ScoreBadge, platformMeta } from "@/components/app/brand";
import { LeadAvatar, PostImage } from "@/components/app/lead-media";
import { SearchScopeBadge } from "@/components/app/search-scope-selector";
import { useLeadRun } from "@/components/app/lead-run-provider";
import { SEARCH_SCOPES, type SearchScope } from "@/lib/search-scope";
import { updateLeadStatusAction } from "@/app/actions/leads";
import {
  sendLeadOutreachAction,
  recordLeadReplyAction,
  getLeadOutreachAction,
  openPostInCloudComputerAction,
} from "@/app/actions/outreach";
import type { ContactEnrichment, Lead, OutreachLog } from "@/db/schema";
import { cn, displayPostUrl, externalUrl } from "@/lib/utils";

const statusTone: Record<Lead["status"], string> = {
  new: "text-sky-300 bg-sky-400/10",
  contacted: "text-amber-300 bg-amber-400/10",
  replied: "text-primary bg-primary/10",
  ignored: "text-muted-foreground bg-secondary",
};
const statusLabel: Record<Lead["status"], string> = { new: "New", contacted: "Contacted", replied: "Replied", ignored: "Ignored" };

const displayName = (l: Lead) => l.personName || l.username || l.company || "Anonymous";

/** Sample leads are generated locally (see lib/mock-leads.ts) — not real people or posts. */
const isSampleLead = (l: Lead) => l.id.startsWith("mock-");

function getDeanonTrail(l: Lead): string | null {
  if (l.drafts?.deanonTrail) return l.drafts.deanonTrail;
  if (!l.username) return null;
  const isReddit = l.platform === "reddit" || l.username.startsWith("u/");
  const handle = isReddit ? (l.username.startsWith("u/") ? l.username : `u/${l.username}`) : (l.username.startsWith("@") ? l.username : `@${l.username}`);
  const name = l.personName?.trim();
  const role = l.role?.trim();
  const company = l.company?.trim() || l.companyDomain;
  let persona: string | null = null;
  if (name && role && company) persona = `${name} (${role} @ ${company})`;
  else if (name && role) persona = `${name} (${role})`;
  else if (name && company) persona = `${name} (@ ${company})`;
  else if (name) persona = name;
  else if (role && company) persona = `${role} @ ${company}`;

  if (!persona && !l.email) return null;
  const parts = [handle];
  if (persona) parts.push(persona);
  if (l.email) parts.push(l.email);
  return parts.length >= 2 ? parts.join(" → ") : null;
}

type DatePreset = "all" | "today" | "7d" | "30d" | "custom";

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function LeadsList({ leads, businessId }: { leads: Lead[]; businessId?: string }) {
  const router = useRouter();
  const { dataVersion } = useLeadRun();
  const openId = useSearchParams().get("lead");
  function setOpenId(id: string | null) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("lead", id);
    else url.searchParams.delete("lead");
    window.history.replaceState(null, "", url);
  }
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [scopeFilter, setScopeFilter] = useState<SearchScope>("all");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, { status: string; label: string; mxHost: string | null }>>({});

  async function verifyLeadEmail(leadId: string) {
    if (verifyingId) return;
    setVerifyingId(leadId);
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(leadId)}/verify-email`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { status?: string; label?: string; mxHost?: string | null };
      if (res.ok && data.status && data.label) {
        setVerifiedMap((prev) => ({
          ...prev,
          [leadId]: { status: data.status!, label: data.label!, mxHost: data.mxHost ?? null },
        }));
      }
    } finally {
      setVerifyingId(null);
    }
  }

  function applyPreset(preset: DatePreset) {
    setDatePreset(preset);
    if (preset === "all") {
      setFromDate("");
      setToDate("");
      return;
    }
    if (preset === "custom") return;
    const now = new Date();
    const start = new Date(now);
    if (preset === "7d") start.setDate(now.getDate() - 6);
    else if (preset === "30d") start.setDate(now.getDate() - 29);
    setFromDate(toDateInputValue(start));
    setToDate(toDateInputValue(now));
  }

  const filteredLeads = useMemo(() => {
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;
    return leads.filter((l) => {
      if (scopeFilter !== "all" && (l.searchScope ?? "all") !== scopeFilter) return false;
      const ts = new Date(l.createdAt).getTime();
      if (fromMs !== null && ts < fromMs) return false;
      if (toMs !== null && ts > toMs) return false;
      return true;
    });
  }, [leads, fromDate, toDate, scopeFilter]);

  const open = leads.find((l) => l.id === openId) ?? null;

  // New leads arrive while a run is going — refresh the server-rendered list.
  useEffect(() => {
    if (dataVersion) router.refresh();
  }, [dataVersion, router]);

  function downloadExport(formatType: "csv" | "json") {
    if (!businessId) return;
    const params = new URLSearchParams({ format: formatType, businessId });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (scopeFilter !== "all") params.set("scope", scopeFilter);
    const url = `/api/leads/export?${params.toString()}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `velosig-leads.${formatType}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const hasDateFilter = Boolean(fromDate || toDate);

  return (
    <>
      {leads.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Calendar className="size-3.5" />
              Date
            </span>
            <div className="grid w-full grid-cols-2 items-center gap-1 rounded-md border bg-background p-0.5 min-[390px]:flex min-[390px]:w-auto min-[390px]:flex-wrap">
              {(
                [
                  ["all", "All time"],
                  ["today", "Today"],
                  ["7d", "Last 7d"],
                  ["30d", "Last 30d"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={datePreset === key}
                  onClick={() => applyPreset(key)}
                  className={cn(
                    "rounded px-2 py-1 text-xs font-medium transition-colors",
                    datePreset === key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex w-full flex-wrap items-center gap-1.5 min-[390px]:w-auto">
              <input
                type="date"
                aria-label="Filter leads from date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  setDatePreset("custom");
                  setFromDate(e.target.value);
                }}
                className="h-8 min-w-0 flex-1 rounded-md border bg-background px-1 text-xs min-[390px]:flex-none min-[390px]:px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <input
                type="date"
                aria-label="Filter leads to date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setDatePreset("custom");
                  setToDate(e.target.value);
                }}
                className="h-8 min-w-0 flex-1 rounded-md border bg-background px-1 text-xs min-[390px]:flex-none min-[390px]:px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              {hasDateFilter && (
                <button
                  type="button"
                  onClick={() => applyPreset("all")}
                  className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <X className="size-3" />
                  Clear
                </button>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              Showing {filteredLeads.length} of {leads.length}
            </span>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 min-[390px]:w-auto">
            <div className="grid w-full grid-cols-2 items-center gap-1 rounded-md border bg-background p-0.5 min-[390px]:flex min-[390px]:w-auto min-[390px]:flex-wrap">
              {SEARCH_SCOPES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={scopeFilter === item.value}
                  onClick={() => setScopeFilter(item.value)}
                  className={cn(
                    "rounded px-2 py-1 text-xs font-medium transition-colors",
                    scopeFilter === item.value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {item.shortLabel}
                </button>
              ))}
            </div>
            {businessId && (
              <div className="flex items-center gap-1 rounded-md border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => downloadExport("csv")}
                  className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <Download className="size-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadExport("json")}
                  className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <Download className="size-3.5" />
                  Export JSON
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {leads.some(isSampleLead) && (
        <div className="flex items-start gap-2 border-b border-border/60 bg-secondary/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            <strong className="font-medium text-foreground">Sample leads</strong> — these are previews generated to show the layout, not real people.
            Run a search to find real posts you can reply to.
          </span>
        </div>
      )}
      <div className="@container overflow-x-auto">
        <table className="w-full text-sm @max-[42rem]:block" aria-label="Leads">
          <thead className="@max-[42rem]:sr-only">
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Why picked</th>
              <th className="px-4 py-3 font-medium">Fit</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="hidden px-4 py-3 font-medium lg:table-cell">Found</th>
              <th className="hidden px-4 py-3 font-medium xl:table-cell">Email</th>
              <th className="px-4 py-3 font-medium xl:table-cell">Verify</th>
            </tr>
          </thead>
          <tbody className="@max-[42rem]:block">
            {filteredLeads.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No leads match these filters.{" "}
                  {(hasDateFilter || scopeFilter !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        applyPreset("all");
                        setScopeFilter("all");
                      }}
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      Reset filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filteredLeads.map((l) => (
              <tr
                key={l.id}
                onClick={() => setOpenId(l.id)}
                className="cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-secondary/40 @max-[42rem]:flex @max-[42rem]:flex-wrap @max-[42rem]:items-center @max-[42rem]:gap-2 @max-[42rem]:p-4 @max-[42rem]:[&>td]:p-0"
              >
                <td className="px-4 py-3 @max-[42rem]:w-full">
                  <div className="flex items-center gap-3">
                    <LeadAvatar name={displayName(l)} imageUrl={l.authorImageUrl} platform={l.platform} resetKey={l.id} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={`View lead details for ${displayName(l)}`}
                          className="max-w-48 truncate text-left font-medium hover:underline"
                          onClick={(event) => {
                            event.stopPropagation();
                            setOpenId(l.id);
                          }}
                        >
                          {displayName(l)}
                        </button>
                        <SearchScopeBadge scope={l.searchScope} />
                        {isSampleLead(l) && (
                          <span className="inline-flex items-center rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground shrink-0">
                            Sample
                          </span>
                        )}
                        {l.tags?.includes("competitor-engager") && (
                          <span className="inline-flex items-center rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-500 shrink-0">
                            Competitor engager
                          </span>
                        )}
                        {getDeanonTrail(l) && (
                          <span
                            title={getDeanonTrail(l) ?? undefined}
                            className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary shrink-0"
                          >
                            <Sparkles className="size-2.5" /> De-anonymized
                          </span>
                        )}
                      </div>
                      <p className="max-w-48 truncate text-xs text-muted-foreground">
                        {[l.role, l.company].filter(Boolean).join(" · ") || platformMeta[l.platform]?.label}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="max-w-80 px-4 py-3 text-muted-foreground @max-[42rem]:w-full @max-[42rem]:max-w-none @max-[42rem]:text-xs">
                  <p className="line-clamp-2">{l.reason}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <ScoreBadge score={l.score} />
                </td>
                <td className="px-4 py-3">
                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", statusTone[l.status])}>
                    {statusLabel[l.status]}
                  </span>
                </td>
                <td className="hidden px-4 py-3 text-xs text-muted-foreground whitespace-nowrap lg:table-cell">
                  <time dateTime={new Date(l.createdAt).toISOString()} title={format(new Date(l.createdAt), "PPpp")}>
                    {format(new Date(l.createdAt), "MMM d, yyyy")}
                  </time>
                </td>
                <td className="hidden px-4 py-3 xl:table-cell">
                  {l.email ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                      <Mail className="size-3.5" />
                      {l.email}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
                <td className={cn("px-4 py-3", !l.email && "@max-[42rem]:hidden")} onClick={(e) => e.stopPropagation()}>
                  {!l.email ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : verifiedMap[l.id] ? (
                    <span
                      title={verifiedMap[l.id].mxHost ? `MX: ${verifiedMap[l.id].mxHost}` : undefined}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                        verifiedMap[l.id].status === "mx_valid"
                          ? "bg-emerald-500/10 text-emerald-500"
                          : verifiedMap[l.id].status === "risky_role"
                            ? "bg-amber-500/10 text-amber-500"
                            : "bg-destructive/10 text-destructive"
                      )}
                    >
                      <CheckCircle2 className="size-3" />
                      {verifiedMap[l.id].label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={verifyingId === l.id}
                      onClick={() => verifyLeadEmail(l.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-primary/20 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
                    >
                      <RefreshCcw className={cn("size-3", verifyingId === l.id && "animate-spin")} />
                      {verifyingId === l.id ? "Checking…" : "Verify"}
                    </button>
                  )}
                </td>
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        {open && <LeadDetail key={open.id} lead={open} />}
      </Dialog>
    </>
  );
}

function LeadDetail({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState(lead.status);
  const [sendingOutreach, setSendingOutreach] = useState(false);
  const [recordingReply, setRecordingReply] = useState(false);
  const [outreachMessage, setOutreachMessage] = useState<{ success: boolean; text: string } | null>(null);

  const [logs, setLogs] = useState<OutreachLog[]>([]);
  const [loadedLeadId, setLoadedLeadId] = useState<string | null>(null);
  const [computerLoading, setComputerLoading] = useState(false);
  const [copilotPreviewUrl, setCopilotPreviewUrl] = useState<string | null>(null);
  const [drafts, setDrafts] = useState(lead.drafts);
  const [writingDrafts, setWritingDrafts] = useState(false);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [contact, setContact] = useState<ContactEnrichment | undefined>(lead.contactEnrichment ?? undefined);
  const [enrichingContact, setEnrichingContact] = useState(false);
  const sample = isSampleLead(lead);
  const displayUrl = displayPostUrl(lead.postUrl);
  const safeProfileUrl = externalUrl(lead.profileUrl);

  const loadingLogs = loadedLeadId !== lead.id;

  useEffect(() => {
    let active = true;
    getLeadOutreachAction(lead.id)
      .then((res) => {
        if (active && res.logs) {
          setLogs(res.logs);
          setLoadedLeadId(lead.id);
        }
      })
      .catch(() => {
        if (active) setLoadedLeadId(lead.id);
      });
    return () => {
      active = false;
    };
  }, [lead.id]);

  const changeStatus = (next: Lead["status"]) => {
    setStatus(next);
    startTransition(async () => {
      const res = await updateLeadStatusAction(lead.id, next);
      if ("error" in res) setStatus(lead.status);
      router.refresh();
    });
  };

  const handleSendEmail = async () => {
    setSendingOutreach(true);
    setOutreachMessage(null);
    try {
      const res = await sendLeadOutreachAction(lead.id);
      if (res.success) {
        setStatus("contacted");
        setOutreachMessage({ success: true, text: "Email dispatched successfully!" });
        const refreshed = await getLeadOutreachAction(lead.id);
        if (refreshed.logs) setLogs(refreshed.logs);
        router.refresh();
      } else {
        setOutreachMessage({ success: false, text: res.error || "Failed to dispatch email" });
      }
    } catch (err) {
      setOutreachMessage({ success: false, text: (err as Error).message });
    } finally {
      setSendingOutreach(false);
    }
  };

  const handleRecordReply = async () => {
    setRecordingReply(true);
    setOutreachMessage(null);
    try {
      const res = await recordLeadReplyAction(
        lead.id,
        "Thanks for reaching out! Would love to compare notes and learn more."
      );
      if (res.success) {
        setStatus("replied");
        setOutreachMessage({
          success: true,
          text: "Inbound reply registered! Real-time alerts dispatched to your channels.",
        });
        const refreshed = await getLeadOutreachAction(lead.id);
        if (refreshed.logs) setLogs(refreshed.logs);
        router.refresh();
      } else {
        setOutreachMessage({ success: false, text: res.error || "Failed to record reply" });
      }
    } catch (err) {
      setOutreachMessage({ success: false, text: (err as Error).message });
    } finally {
      setRecordingReply(false);
    }
  };

  const handleWriteDrafts = async () => {
    if (writingDrafts) return;
    setWritingDrafts(true);
    setDraftsError(null);
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(lead.id)}/drafts`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { drafts?: Lead["drafts"]; error?: string };
      if (res.ok && data.drafts) {
        setDrafts(data.drafts);
        router.refresh();
      } else {
        setDraftsError(data.error || "Couldn't write a draft right now.");
      }
    } catch {
      setDraftsError("Couldn't write a draft right now — try again in a moment.");
    } finally {
      setWritingDrafts(false);
    }
  };

  const handleEnrichContact = async () => {
    if (enrichingContact) return;
    setEnrichingContact(true);
    setOutreachMessage(null);
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(lead.id)}/enrich`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { contact?: ContactEnrichment; error?: string };
      if (res.ok && data.contact) {
        setContact(data.contact);
        router.refresh();
      } else {
        setOutreachMessage({ success: false, text: data.error || "Couldn't enrich this lead right now." });
      }
    } catch {
      setOutreachMessage({ success: false, text: "Couldn't enrich this lead right now." });
    } finally {
      setEnrichingContact(false);
    }
  };

  const ensureDrafts = async () => {
    if (drafts?.replyComment || drafts?.directMessage) return drafts;
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(lead.id)}/drafts`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { drafts?: Lead["drafts"] };
      if (res.ok && data.drafts) {
        setDrafts(data.drafts);
        return data.drafts;
      }
    } catch {
      // fall through — copying is best-effort
    }
    return drafts;
  };

  const handleCopyAndOpen = async () => {
    const ready = await ensureDrafts();
    const text = ready?.replyComment || ready?.directMessage;
    if (text) {
      try {
        await navigator.clipboard?.writeText(text);
      } catch {
        // clipboard can be unavailable on insecure origins — the draft stays visible to copy manually
      }
    }
    if (displayUrl) window.open(displayUrl, "_blank", "noreferrer");
  };

  const handleOpenInCloudComputer = async () => {
    setComputerLoading(true);
    try {
      const ready = await ensureDrafts();
      const res = await openPostInCloudComputerAction(lead.id);
      if (res.success && res.previewUrl) {
        setCopilotPreviewUrl(res.previewUrl);
        const draftToCopy = ready?.replyComment || ready?.directMessage;
        if (draftToCopy) {
          await navigator.clipboard?.writeText(draftToCopy).catch(() => {});
        }
      } else {
        setOutreachMessage({ success: false, text: res.error || "Could not launch Cloud Computer Co-Pilot" });
      }
    } catch (err) {
      setOutreachMessage({ success: false, text: (err as Error).message });
    } finally {
      setComputerLoading(false);
    }
  };

  return (
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <div className="flex flex-wrap items-center gap-2 pr-6">
          <LeadAvatar name={displayName(lead)} imageUrl={lead.authorImageUrl} platform={lead.platform} size="lg" resetKey={lead.id} />
          <div className="min-w-0 flex-1 basis-28">
            <DialogTitle className="truncate">{displayName(lead)}</DialogTitle>
            <DialogDescription className="truncate">
              {[lead.role, lead.company, lead.location].filter(Boolean).join(" · ") || platformMeta[lead.platform]?.label}
              {lead.postedAt && ` · ${formatDistanceToNow(new Date(lead.postedAt), { addSuffix: true })}`}
            </DialogDescription>
          </div>
          <span className="ml-auto">
            <ScoreBadge score={lead.score} />
          </span>
        </div>
      </DialogHeader>

      <div className="space-y-4">
        {sample && (
          <div className="flex items-start gap-2 rounded-md border border-secondary bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>
              <strong className="font-medium text-foreground">Sample lead.</strong> This person and post are illustrative previews, not real. Run a search to find real leads you can open and reply to.
            </span>
          </div>
        )}
        <p className="text-sm">{lead.reason}</p>
        {lead.postExcerpt && (
          <blockquote className="border-l-2 pl-3 text-sm text-muted-foreground italic">{lead.postExcerpt}</blockquote>
        )}
        <PostImage imageUrl={lead.postImageUrl} postUrl={lead.postUrl} resetKey={lead.id} />

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {sample ? (
            <span className="text-muted-foreground" title="Sample leads don't link to a real post">
              Open post unavailable (sample)
            </span>
          ) : displayUrl ? (
            <a
              href={displayUrl}
              target="_blank"
              rel="noreferrer"
              title={lead.platform === "reddit" ? "Opens on old.reddit.com — loads without sign-in" : undefined}
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              Open post <ExternalLink className="size-3" />
            </a>
          ) : (
            <span className="text-muted-foreground" title={lead.postUrl || undefined}>
              No valid post link
            </span>
          )}
          {!sample && safeProfileUrl && (
            <a href={safeProfileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              Profile <ExternalLink className="size-3" />
            </a>
          )}
          {!sample && ["reddit", "x", "linkedin", "bluesky", "github"].includes(lead.platform) && (
            <button
              type="button"
              onClick={handleOpenInCloudComputer}
              disabled={computerLoading}
              className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
            >
              <Monitor className="size-3" />
              {computerLoading ? "Launching Desktop..." : "Open in Cloud Computer"}
            </button>
          )}
          {!sample && displayUrl && (
            <button
              type="button"
              onClick={() => void handleCopyAndOpen()}
              className="inline-flex items-center gap-1 rounded bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground hover:opacity-90"
              title="Copies your reply draft, then opens the original post so you can paste and submit"
            >
              <Copy className="size-3" />
              Copy reply &amp; open post
            </button>
          )}
          <span className="text-muted-foreground">
            Intent {lead.intentScore} · Fit {lead.fitScore}
          </span>
          <span className="ml-auto inline-flex items-center gap-2">
            <span className="text-muted-foreground">Status</span>
            <NativeSelect
              size="sm"
              value={status}
              disabled={pending}
              onChange={(e) => changeStatus(e.target.value as Lead["status"])}
            >
              {Object.entries(statusLabel).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </span>
        </div>

        {!sample && (
          <div className="rounded-md border border-border/70 bg-secondary/30 px-3 py-2.5 text-xs text-muted-foreground">
            <p className="mb-1.5 font-medium text-foreground">How to reply to this lead</p>
            <ol className="list-decimal space-y-1 pl-4">
              <li>Copy a draft — use “Copy reply &amp; open post” above, or the Copy button on a draft below.</li>
              <li>
                Open the post above and sign in with your own account if the platform asks
                {["reddit", "x", "linkedin", "bluesky", "github"].includes(lead.platform)
                  ? " — or use “Open in Cloud Computer” to open it in your cloud desktop with the draft already copied."
                  : "."}
              </li>
              <li>Paste the draft, personalize one line, and submit it yourself{lead.email ? " — or email them directly with “Approve & Send Email” on the cold-email draft" : ""}.</li>
            </ol>
            <p className="mt-1.5">Velosig never posts or DMs from your account — you always submit the reply.</p>
          </div>
        )}

        {getDeanonTrail(lead) && (
          <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <div>
              <span className="font-semibold text-primary">De-Anonymized Lead: </span>
              <span className="font-mono text-muted-foreground">{getDeanonTrail(lead)}</span>
            </div>
          </div>
        )}

        <section className="rounded-md border border-border/70 bg-secondary/20 p-3" aria-label="Contact evidence">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Fingerprint className="size-4 text-primary" />
              Contact evidence
            </div>
            <button
              type="button"
              onClick={() => void handleEnrichContact()}
              disabled={enrichingContact || sample}
              className="inline-flex items-center gap-1.5 rounded-md border border-primary/25 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCcw className={cn("size-3", enrichingContact && "animate-spin")} />
              {enrichingContact ? "Searching public evidence…" : contact ? "Refresh evidence" : "Enrich contact"}
            </button>
          </div>
          {contact ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                <span className="font-medium text-foreground">{contact.status === "not_found" ? "No reliable contact found" : `${contact.confidence}% identity confidence`}</span>
                <span>Checked {new Date(contact.retrievedAt).toLocaleDateString()}</span>
                <span>Expires {new Date(contact.expiresAt).toLocaleDateString()}</span>
              </div>
              {contact.email && (
                <div className="flex flex-wrap items-center gap-2">
                  <Mail className="size-3.5 text-muted-foreground" />
                  <span className="font-mono">{contact.email.value}</span>
                  <span className="text-muted-foreground">{contact.email.verificationStatus.replace("_", " ")} · {contact.email.confidence}%</span>
                </div>
              )}
              {contact.phone && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="size-3.5" />
                  <span>{contact.phone.value}</span>
                  <span>Business phone · provider match</span>
                </div>
              )}
              {contact.evidence.length > 0 && (
                <div className="border-t border-border/60 pt-2">
                  <p className="mb-1 font-medium text-foreground">Why this matches</p>
                  <ul className="space-y-1 text-muted-foreground">
                    {contact.evidence.slice(0, 3).map((item) => (
                      <li key={item.url} className="truncate">
                        <a href={item.url} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">{item.title || item.url}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-muted-foreground">Public evidence only. Review the source before exporting or contacting anyone.</p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Find public identity signals and a verified work-email path. Velosig never guesses private phone numbers or sends outreach automatically.</p>
          )}
        </section>

        {lead.email && (
          <p className="inline-flex items-center gap-1.5 font-mono text-xs">
            <Mail className="size-3.5 text-muted-foreground" /> {lead.email}
            <span className="font-sans text-muted-foreground">
              ({lead.emailSource === "post" ? "from their post" : lead.emailSource === "hunter" ? "Hunter.io" : "company website"}
              {lead.emailConfidence != null && ` · ${lead.emailConfidence}% confidence`})
            </span>
          </p>
        )}

        {drafts ? (
          <div className="space-y-3">
            {drafts.safetyTip && (
              <div className="flex items-start gap-2 rounded-md border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-700 dark:text-yellow-400">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <strong>Community Safety Tip:</strong> {drafts.safetyTip}
                </span>
              </div>
            )}
            <Draft label="Reply comment" text={drafts.replyComment} />
            <Draft label="Direct message" text={drafts.directMessage} />
            {drafts.coldEmail && (
              <div className="space-y-2">
                <Draft label="Cold email" text={`Subject: ${drafts.coldEmail.subject}\n\n${drafts.coldEmail.body}`} />
                {lead.email && (
                  <div className="flex flex-col gap-1.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="font-medium text-foreground">Pipeline Action: </span>
                        <span className="text-muted-foreground">Direct Outreach to {lead.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {status === "contacted" && (
                          <button
                            type="button"
                            onClick={handleRecordReply}
                            disabled={recordingReply}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-500 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            <MessageSquareReply className="size-3" />
                            {recordingReply ? "Alerting..." : "Simulate Inbound Reply"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSendEmail}
                          disabled={sendingOutreach || status === "contacted" || status === "replied"}
                          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          <Send className="size-3" />
                          {sendingOutreach
                            ? "Sending..."
                            : status === "replied"
                              ? "Replied 🔥"
                              : status === "contacted"
                                ? "Sent / Contacted"
                                : "Approve & Send Email"}
                        </button>
                      </div>
                    </div>
                    {outreachMessage && (
                      <p className={cn("text-xs font-medium", outreachMessage.success ? "text-emerald-500" : "text-destructive")}>
                        {outreachMessage.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">Velosig never posts for you — copy a draft, edit it, and post it yourself.</p>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-dashed px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                No draft yet — this save finished before the writing step.
              </p>
              <button
                type="button"
                onClick={handleWriteDrafts}
                disabled={writingDrafts}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <Sparkles className="size-3" />
                {writingDrafts ? "Writing draft…" : "Write drafts"}
              </button>
            </div>
            {draftsError && <p className="text-xs text-destructive">{draftsError}</p>}
          </div>
        )}

        {/* Outreach Audit Trail & Activity Timeline */}
        <div className="space-y-2 rounded-lg border bg-secondary/15 p-3.5 text-xs">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <History className="size-3.5 text-primary" />
              Outreach Audit Trail & Activity Log
            </span>
            <span className="text-[11px] text-muted-foreground">
              {loadingLogs ? "Loading activity..." : `${logs.length} ${logs.length === 1 ? "record" : "records"}`}
            </span>
          </div>

          {loadingLogs ? (
            <div className="py-2 text-center text-[11px] text-muted-foreground">Fetching outreach logs...</div>
          ) : logs.length === 0 ? (
            <p className="py-1 text-[11px] text-muted-foreground">
              No outreach has been dispatched to this prospect yet. Use the buttons above or an active pipeline to initiate contact.
            </p>
          ) : (
            <div className="space-y-2.5 pt-1">
              {logs.map((log) => (
                <div key={log.id} className="relative flex items-start gap-2.5 rounded-md border bg-background/60 p-2.5">
                  <div className="mt-0.5 grid size-5 place-items-center rounded-full bg-primary/10 text-primary shrink-0">
                    {log.status === "replied" ? (
                      <CheckCircle2 className="size-3 text-emerald-500" />
                    ) : log.status === "failed" ? (
                      <XCircle className="size-3 text-destructive" />
                    ) : (
                      <Clock className="size-3" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <span className="capitalize">{log.channel} Outreach</span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          Step {log.step || 1}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                          log.status === "replied"
                            ? "bg-emerald-500/10 text-emerald-500"
                            : log.status === "sent"
                              ? "bg-amber-500/10 text-amber-500"
                              : log.status === "failed"
                                ? "bg-destructive/10 text-destructive"
                                : "bg-secondary text-muted-foreground"
                        )}
                      >
                        {log.status === "replied" ? "Replied 🔥" : log.status}
                      </span>
                    </div>

                    {log.subject && (
                      <p className="truncate text-muted-foreground">
                        <span className="font-semibold text-foreground/80">Subject:</span> {log.subject}
                      </p>
                    )}

                    {log.recipient && (
                      <p className="font-mono text-[11px] text-muted-foreground truncate">
                        To: {log.recipient}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] text-muted-foreground">
                      {log.sentAt && (
                        <span>Sent {formatDistanceToNow(new Date(log.sentAt), { addSuffix: true })}</span>
                      )}
                      {log.repliedAt && (
                        <span className="font-medium text-emerald-500">
                          · Replied {formatDistanceToNow(new Date(log.repliedAt), { addSuffix: true })}
                        </span>
                      )}
                      {log.errorMessage && (
                        <span className="text-destructive font-medium">· Error: {log.errorMessage}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cloud Computer Social Co-Pilot Stream Modal */}
      <Dialog open={!!copilotPreviewUrl} onOpenChange={(v) => !v && setCopilotPreviewUrl(null)}>
        <DialogContent className="flex h-[82vh] max-w-4xl flex-col p-4">
          <DialogHeader className="pb-2">
            <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
              <Monitor className="size-4 text-primary" />
              Cloud Computer Social Co-Pilot — {displayName(lead)}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Live secure desktop session navigating directly to {lead.postUrl}. Your 90/10 outreach draft has been automatically copied to your clipboard — paste and submit with 1 click!
            </DialogDescription>
          </DialogHeader>
          <div className="relative flex-1 w-full overflow-hidden rounded-lg border bg-black">
            {copilotPreviewUrl && (
              <iframe
                src={copilotPreviewUrl}
                title="Cloud Computer Co-Pilot Stream"
                className="size-full border-0"
                allow="clipboard-read; clipboard-write; fullscreen"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </DialogContent>
  );
}

function Draft({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border bg-background/40">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="px-3 py-2 text-sm whitespace-pre-wrap">{text}</p>
    </div>
  );
}
