"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cancelAgentTaskAction, getAgentTaskAction, listAgentTasksAction, type TaskDto } from "@/app/actions/agent-tasks";

const TONE: Record<string, string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-primary/10 text-primary",
  waiting_human: "bg-amber-500/10 text-amber-600",
  succeeded: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

type Step = { idx: number; kind: string; name: string | null; detail: string | null };

export function TasksView({ initialTasks }: { initialTasks: TaskDto[] }) {
  const [tasks, setTasks] = useState<TaskDto[]>(initialTasks);
  const [openId, setOpenId] = useState<string | null>(null);
  const [steps, setSteps] = useState<Record<string, Step[]>>({});
  const [refreshing, setRefreshing] = useState(false);

  const active = tasks.some((t) => ["queued", "running", "waiting_human"].includes(t.status));

  async function refresh() {
    setRefreshing(true);
    const r = await listAgentTasksAction();
    setTasks(r.tasks);
    setRefreshing(false);
  }

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      void listAgentTasksAction().then((r) => setTasks(r.tasks));
    }, 5_000);
    return () => clearInterval(id);
  }, [active]);

  async function toggle(id: string) {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    const r = await getAgentTaskAction(id);
    setSteps((s) => ({ ...s, [id]: r.steps }));
  }

  async function cancel(id: string) {
    const r = await cancelAgentTaskAction(id);
    if (r.success) {
      toast.add({ type: "success", title: "Task cancelled" });
      void refresh();
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {active ? <Loader2 className="mr-1 inline size-3 animate-spin" /> : null}
          {tasks.length} task{tasks.length === 1 ? "" : "s"}
          {active ? " · live" : ""}
        </p>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={refreshing}>
          <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {!tasks.length && (
        <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
          No tasks yet. In the Assistant, ask it to “contact these leads” or “email everyone above 80” and it will run here.
        </div>
      )}

      {tasks.map((t) => {
        const open = openId === t.id;
        const isActive = ["queued", "running", "waiting_human"].includes(t.status);
        return (
          <div key={t.id} className="rounded-xl border bg-card">
            <div className="flex items-center gap-3 p-3">
              <button type="button" onClick={() => void toggle(t.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                {open ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{t.title}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {t.mode === "autopilot" ? "Autopilot" : "Needs approval"} · {t.turns} turn{t.turns === 1 ? "" : "s"} · {new Date(t.createdAt).toLocaleString()}
                  </span>
                </span>
              </button>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${TONE[t.status] ?? "bg-muted text-muted-foreground"}`}>{t.status.replace("_", " ")}</span>
              {isActive && (
                <Button variant="ghost" size="icon-sm" title="Cancel task" onClick={() => void cancel(t.id)}>
                  <X className="size-4" />
                </Button>
              )}
            </div>

            <div className="px-3 pb-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, Math.max(0, t.progress))}%` }} />
              </div>
            </div>

            {open && (
              <div className="space-y-2 border-t p-3 text-xs">
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">Instruction:</span> {t.instruction}
                </p>
                {(steps[t.id] ?? []).length > 0 && (
                  <ul className="space-y-1.5 border-l pl-3">
                    {(steps[t.id] ?? []).map((s, i) => (
                      <li key={i} className="text-[11px]">
                        <span className="font-medium text-foreground">{s.kind}</span>
                        {s.name ? ` · ${s.name}` : ""}
                        {s.detail ? <span className="block text-muted-foreground">{s.detail.slice(0, 240)}</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
                {t.result && (
                  <p className="whitespace-pre-wrap text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">Result:</span> {t.result}
                  </p>
                )}
                {t.error && <p className="text-[11px] text-destructive">{t.error}</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
