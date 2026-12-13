"use client";

import { useEffect, useState } from "react";
import {
  ArrowUp,
  BellRing,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  Flame,
  Inbox,
  Loader2,
  History,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radar,
  Sparkles,
  Trash2,
} from "lucide-react";
import Aurora from "@/components/Aurora";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AssistantModelOption } from "@/app/api/assistant/models/route";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
} from "@/components/ui/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { AssistantBlock } from "@/components/app/assistant-blocks";
import { AssistantMarkdown } from "@/components/app/assistant-markdown";
import { deleteConversationAction, getConversationAction, listConversationsAction } from "@/app/actions/assistant";
import type { UiBlock } from "@/lib/ai/assistant/types";

type ConversationItem = { id: string; title: string; updatedAt: string };
type ToolStep = {
  id: string;
  name: string;
  label: string;
  status: "running" | "done" | "error";
  summary?: string;
  durationMs?: number;
};
type Msg = {
  role: "user" | "assistant";
  content: string;
  blocks: UiBlock[];
  thinking?: string;
  thinkingStartMs?: number;
  thinkingDurationMs?: number;
  toolSteps?: ToolStep[];
  notice?: string;
};

type AssistantEvent =
  | { type: "conversation"; id: string }
  | { type: "thinking_start" }
  | { type: "thinking_delta"; text: string }
  | { type: "tool_step"; step: ToolStep }
  | { type: "block"; block: UiBlock }
  | { type: "text_delta"; text: string }
  | { type: "text"; text: string }
  | { type: "notice"; text: string }
  | { type: "error"; error: string }
  | { type: "done" };

const HOT_PROMPT = "Show leads with a score of 85 or higher";

const TABS = [
  { label: "Leads", prompt: "Show my highest-scoring leads" },
  { label: "Hot", prompt: HOT_PROMPT },
  { label: "Companies", prompt: "Show target companies and startups in my leads" },
  { label: "Uncontacted", prompt: "Which leads haven't been contacted yet?" },
];

const QUICK = [
  { label: "Top leads", icon: Flame, prompt: "Show my top 10 leads" },
  { label: "Companies", icon: Building2, prompt: "Show target companies and startups found" },
  { label: "Not contacted", icon: Inbox, prompt: "Which leads haven't been contacted yet?" },
  { label: "Forward to Telegram", icon: BellRing, prompt: "Forward my top lead's status to Telegram" },
];

function initials(text: string) {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

function AgentOrb() {
  return (
    <div className="relative grid size-20 place-items-center">
      <div
        className="absolute inset-0 rounded-full blur-xl"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, color-mix(in oklab, var(--primary) 35%, transparent), transparent 72%)",
        }}
      />
      <div className="relative grid size-14 place-items-center rounded-2xl border border-primary/35 bg-primary/12 text-primary shadow-[0_0_30px_-8px_var(--primary)]">
        <Radar className="size-7" strokeWidth={1.6} />
      </div>
    </div>
  );
}

export function AssistantView({
  initialConversations,
  userName,
}: {
  initialConversations: ConversationItem[];
  userName: string;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(initialConversations[0]?.id ?? null);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [modelOptions, setModelOptions] = useState<AssistantModelOption[]>([
    { id: "auto", label: "Auto (Best available)", providerLabel: "Velosig Routing", source: "auto" },
  ]);
  const [selectedModelId, setSelectedModelId] = useState<string>(() => {
    if (typeof window === "undefined") return "auto";
    return window.localStorage.getItem("velosig_assistant_model") || "auto";
  });

  useEffect(() => {
    if (initialConversations[0]) void load(initialConversations[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetch("/api/assistant/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { options?: AssistantModelOption[] } | null) => {
        if (d?.options?.length) {
          setModelOptions(d.options);
          setSelectedModelId((cur) => (d.options!.some((o) => o.id === cur) ? cur : "auto"));
        }
      })
      .catch(() => {});
  }, []);

  async function load(id: string) {
    setActiveId(id);
    const res = await getConversationAction(id);
    setMessages(
      res.messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
        blocks: (m.blocks as UiBlock[]) ?? [],
      }))
    );
  }

  async function refreshList() {
    const res = await listConversationsAction();
    setConversations(res.conversations);
  }

  function newChat() {
    setActiveId(null);
    setMessages([]);
    setInput("");
    setActiveTab(null);
  }

  async function removeConversation(id: string) {
    await deleteConversationAction(id);
    if (activeId === id) newChat();
    await refreshList();
  }

  function updateAssistant(fn: (m: Msg) => Msg) {
    setMessages((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].role === "assistant") {
          copy[i] = fn(copy[i]);
          break;
        }
      }
      return copy;
    });
  }

  function handleEvent(evt: AssistantEvent) {
    if (evt.type === "conversation") {
      setActiveId((cur) => cur ?? evt.id);
    } else if (evt.type === "thinking_start") {
      updateAssistant((m) => ({ ...m, thinkingStartMs: m.thinkingStartMs ?? Date.now() }));
    } else if (evt.type === "thinking_delta") {
      updateAssistant((m) => ({
        ...m,
        thinking: (m.thinking ?? "") + evt.text,
        thinkingStartMs: m.thinkingStartMs ?? Date.now(),
      }));
    } else if (evt.type === "tool_step") {
      updateAssistant((m) => {
        const prev = m.toolSteps ?? [];
        const idx = prev.findIndex((s) => s.id === evt.step.id);
        const next = idx >= 0 ? prev.map((s, i) => (i === idx ? evt.step : s)) : [...prev, evt.step];
        return {
          ...m,
          toolSteps: next,
          thinkingDurationMs: m.thinkingDurationMs ?? (m.thinkingStartMs ? Date.now() - m.thinkingStartMs : undefined),
        };
      });
    } else if (evt.type === "block") {
      updateAssistant((m) => ({ ...m, blocks: [...m.blocks, evt.block] }));
    } else if (evt.type === "text_delta") {
      updateAssistant((m) => ({
        ...m,
        content: m.content + evt.text,
        thinkingDurationMs: m.thinkingDurationMs ?? (m.thinkingStartMs ? Date.now() - m.thinkingStartMs : undefined),
      }));
    } else if (evt.type === "text") {
      updateAssistant((m) => ({
        ...m,
        content: evt.text,
        thinkingDurationMs: m.thinkingDurationMs ?? (m.thinkingStartMs ? Date.now() - m.thinkingStartMs : undefined),
      }));
    } else if (evt.type === "notice") {
      updateAssistant((m) => ({ ...m, notice: evt.text }));
    } else if (evt.type === "error") {
      updateAssistant((m) => ({ ...m, content: m.content || `Error: ${evt.error}` }));
    }
  }

  async function send(textArg?: string) {
    const text = (textArg ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: text, blocks: [] },
      { role: "assistant", content: "", blocks: [] },
    ]);

    const chosenOpt = modelOptions.find((o) => o.id === selectedModelId);
    const modelSelection = chosenOpt
      ? { source: chosenOpt.source, provider: chosenOpt.provider, model: chosenOpt.model }
      : undefined;

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: activeId, message: text, modelSelection }),
      });
      if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let sep: number;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const raw = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          const line = raw.startsWith("data:") ? raw.slice(5).trim() : raw.trim();
          if (!line) continue;
          try {
            handleEvent(JSON.parse(line) as AssistantEvent);
          } catch {
            // ignore malformed frame
          }
        }
      }
    } catch (err) {
      updateAssistant((m) => ({ ...m, content: m.content || `Error: ${(err as Error).message}` }));
    } finally {
      setBusy(false);
      void refreshList();
    }
  }

  const historyList = (
    <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
      {conversations.map((c) => (
        <div
          key={c.id}
          className={cn(
            "group flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 transition-colors",
            activeId === c.id ? "bg-secondary/90" : "hover:bg-secondary/50"
          )}
        >
          <button
            type="button"
            onClick={() => {
              setHistoryOpen(false);
              void load(c.id);
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <Avatar size="sm">
              <AvatarFallback className="border border-primary/25 bg-primary/15 text-[10px] font-semibold text-primary">
                {initials(c.title || "Chat")}
              </AvatarFallback>
            </Avatar>
            <span className="truncate text-xs text-foreground/90">{c.title || "Untitled"}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground [@media(hover:hover)]:opacity-0 outline-none transition-opacity hover:bg-background group-hover:opacity-100 focus-visible:opacity-100"
              aria-label="Chat options"
            >
              <MoreVertical className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => void removeConversation(c.id)}>
                <Trash2 className="size-3.5" /> Delete chat
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ))}
      {!conversations.length && <p className="px-3 py-1 text-[11px] text-muted-foreground">No chats yet.</p>}
    </div>
  );

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-2xl border border-border/80 bg-background shadow-sm">
      <h1 className="sr-only">Velosig Assistant</h1>
      {/* Sidebar — Chats */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-border/70 bg-sidebar/60 transition-[width,opacity] duration-200 lg:flex",
          sidebarOpen ? "w-64 opacity-100" : "w-0 overflow-hidden border-r-0 opacity-0 pointer-events-none"
        )}
        inert={!sidebarOpen}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-3 py-3">
          <div className="flex items-center gap-2">
            <div className="grid size-7 place-items-center rounded-lg border border-primary/30 bg-primary/15 text-primary">
              <Bot className="size-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight">Velosig Agent</span>
          </div>
          <div className="flex items-center gap-0.5">
            <Button variant="ghost" size="icon-sm" onClick={newChat} title="New chat">
              <Plus className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setSidebarOpen(false)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="size-4" />
            </Button>
          </div>
        </div>

        <div className="px-4 pb-1.5 pt-3 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Conversations
        </div>
        {historyList}
      </aside>

      {/* Main Agent Surface */}
      <div className="@container flex min-w-0 flex-1 flex-col bg-background">
        {/* Top bar */}
        <div className="flex shrink-0 items-center gap-2 border-b border-border/60 bg-card/40 px-2 py-2 backdrop-blur-md @lg:px-4">
          {!sidebarOpen && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setSidebarOpen(true)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="hidden lg:inline-flex"
            >
              <PanelLeftOpen className="size-4" />
            </Button>
          )}
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger aria-label="Chat history" className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-secondary lg:hidden">
              <History className="size-4" />
            </SheetTrigger>
            <SheetContent side="left" className="pb-4">
              <SheetTitle className="px-4 pt-4">Conversations</SheetTitle>
              {historyList}
            </SheetContent>
          </Sheet>

          <div className="mx-auto hidden items-center gap-1 rounded-full border border-border/70 bg-secondary/40 p-1 @min-[46rem]:flex">
            {TABS.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => {
                  setActiveTab(t.label);
                  void send(t.prompt);
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
                  activeTab === t.label && "bg-primary text-primary-foreground hover:text-primary-foreground"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-2">
            <Select
              value={selectedModelId}
              onValueChange={(val) => {
                if (!val) return;
                setSelectedModelId(val);
                if (typeof window !== "undefined") window.localStorage.setItem("velosig_assistant_model", val);
              }}
            >
              <SelectTrigger className="h-9 w-52 min-w-0 rounded-full text-xs" aria-label="Select AI model">
                <SelectValue className="min-w-0">
                  <span className="truncate">{modelOptions.find((option) => option.id === selectedModelId)?.label ?? "Auto (Best available)"}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectGroup>
                  <SelectLabel>Routing</SelectLabel>
                  {modelOptions
                    .filter((o) => o.source === "auto")
                    .map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.label}
                      </SelectItem>
                    ))}
                </SelectGroup>
                {modelOptions.some((o) => o.source === "byok") && (
                  <SelectGroup>
                    <SelectLabel>Your Keys (BYOK)</SelectLabel>
                    {modelOptions
                      .filter((o) => o.source === "byok")
                      .map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.providerLabel.replace(" (Your key)", "")} · {o.label}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                )}
                {modelOptions.some((o) => o.source === "platform") && (
                  <SelectGroup>
                    <SelectLabel>Platform Models</SelectLabel>
                    {modelOptions
                      .filter((o) => o.source === "platform")
                      .map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.providerLabel.replace("Platform · ", "")} · {o.label}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={newChat} aria-label="New chat" className="size-9 rounded-full @md:h-9 @md:w-auto">
              <Plus className="size-3.5" /> <span className="hidden @md:inline">New chat</span>
            </Button>
            <Avatar size="sm" className="hidden @md:flex">
              <AvatarFallback className="border border-border bg-secondary text-[10px]">
                {initials(userName)}
              </AvatarFallback>
            </Avatar>
          </div>
        </div>

        {/* BeUI MessageScroller Thread */}
        <MessageScrollerProvider>
          <MessageScroller className="min-h-0 flex-1">
            <MessageScrollerViewport className="px-2 py-4 @md:px-4 @md:py-6">
              <MessageScrollerContent className="mx-auto w-full max-w-3xl">
                {messages.length === 0 ? (
                  <div className="relative flex min-h-[55vh] flex-col items-center justify-center text-center overflow-hidden">
                    <Aurora className="absolute inset-0 opacity-40" />
                    <div className="relative z-10">
                      <AgentOrb />
                      <h2 className="mt-6 text-2xl font-semibold tracking-tight">
                        Hello {userName.split(" ")[0]}
                      </h2>
                      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                        Ask me about your leads, target companies, or outreach status — I can filter, inspect, and
                        forward updates to your channels.
                      </p>
                      <div className="mt-6 grid w-full max-w-lg gap-2 @md:grid-cols-2">
                        {QUICK.map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={() => void send(q.prompt)}
                            className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-card/70 px-3.5 py-2.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-card hover:text-foreground"
                          >
                            <q.icon className="size-3.5 shrink-0 text-primary" />
                            <span className="truncate font-medium">{q.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((m, i) => {
                    const isLast = i === messages.length - 1;
                    const isStreaming = busy && isLast;

                    if (m.role === "user") {
                      return (
                        <MessageScrollerItem key={i} scrollAnchor={isLast}>
                          <Message align="end">
                            <MessageAvatar className="size-7 border border-border bg-secondary text-[10px] font-medium">
                              {initials(userName)}
                            </MessageAvatar>
                            <MessageContent>
                              <Bubble variant="default" align="end">
                                <BubbleContent className="rounded-2xl rounded-br-sm px-4 py-2.5">
                                  <p className="whitespace-pre-wrap">{m.content}</p>
                                </BubbleContent>
                              </Bubble>
                            </MessageContent>
                          </Message>
                        </MessageScrollerItem>
                      );
                    }

                    return (
                      <MessageScrollerItem key={i} scrollAnchor={isLast}>
                        <Message align="start">
                          <MessageAvatar className="size-7 border border-primary/30 bg-primary/15 text-primary">
                            <Bot className="size-3.5" />
                          </MessageAvatar>
                          <MessageContent>
                            <MessageHeader>Velosig Agent</MessageHeader>

                            {/* Live BeUI Thinking & Real-Time Tool Trace */}
                            {(isStreaming || m.thinking || (m.toolSteps && m.toolSteps.length > 0) || m.blocks.length > 0) && (
                              <Trace className="my-1">
                                {/* Thinking schema */}
                                {(m.thinking || (isStreaming && !m.content && !(m.toolSteps?.length))) && (
                                  <TraceCollapsible defaultOpen={Boolean(isStreaming && m.thinking)}>
                                    <TraceCollapsibleTrigger>
                                      <TraceLine status={isStreaming && !m.content && !(m.toolSteps?.some((s) => s.status === "running")) ? "running" : undefined}>
                                        <TraceIcon>
                                          {isStreaming && !m.content ? (
                                            <Loader2 className="size-3.5 animate-spin text-primary" />
                                          ) : (
                                            <Sparkles className="size-3.5 text-primary" />
                                          )}
                                        </TraceIcon>
                                        <TraceTitle>
                                          {isStreaming && !m.content
                                            ? "Thinking…"
                                            : m.thinkingDurationMs
                                              ? `Thought for ${(m.thinkingDurationMs / 1000).toFixed(1)}s`
                                              : "Thought"}
                                        </TraceTitle>
                                      </TraceLine>
                                    </TraceCollapsibleTrigger>
                                    {m.thinking && (
                                      <TraceCollapsibleContent>
                                        <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                                          {m.thinking}
                                        </p>
                                      </TraceCollapsibleContent>
                                    )}
                                  </TraceCollapsible>
                                )}

                                {/* Real-time Tool Execution Steps */}
                                {m.toolSteps?.map((step) => (
                                  <TraceLine
                                    key={step.id}
                                    status={step.status === "running" ? "running" : step.status === "error" ? "error" : undefined}
                                  >
                                    <TraceIcon>
                                      {step.status === "running" ? (
                                        <Loader2 className="size-3.5 animate-spin text-primary" />
                                      ) : (
                                        <CheckCircle2 className={cn("size-3.5", step.status === "error" ? "text-destructive" : "text-primary")} />
                                      )}
                                    </TraceIcon>
                                    <TraceTitle>
                                      {step.label}
                                      {step.summary ? ` — ${step.summary}` : ""}
                                      {typeof step.durationMs === "number" ? ` (${step.durationMs}ms)` : ""}
                                    </TraceTitle>
                                  </TraceLine>
                                ))}

                                {/* Historical messages loaded from DB (have blocks, no live toolSteps) */}
                                {!m.toolSteps?.length && m.blocks.length > 0 && (
                                  <TraceCollapsible defaultOpen={false}>
                                    <TraceCollapsibleTrigger>
                                      <TraceLine>
                                        <TraceIcon>
                                          <CheckCircle2 className="size-3.5 text-primary" />
                                        </TraceIcon>
                                        <TraceTitle>
                                          Completed {m.blocks.length} tool {m.blocks.length === 1 ? "step" : "steps"}
                                        </TraceTitle>
                                      </TraceLine>
                                    </TraceCollapsibleTrigger>
                                    <TraceCollapsibleContent>
                                      <span className="text-xs text-muted-foreground">
                                        Queried workspace leads, scores, and outreach activity.
                                      </span>
                                    </TraceCollapsibleContent>
                                  </TraceCollapsible>
                                )}
                              </Trace>
                            )}

                            {m.blocks.map((b, bi) => (
                              <AssistantBlock key={bi} block={b} />
                            ))}

                            {m.notice && (
                              <p className="mb-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                                {m.notice}
                              </p>
                            )}

                            {m.content && (
                              <Bubble variant="outline" align="start" className="max-w-full">
                                <BubbleContent className="rounded-2xl rounded-bl-sm border-border/80 bg-card/85 px-4 py-2.5">
                                  <AssistantMarkdown content={m.content} />
                                  {isStreaming && (
                                    <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-full bg-primary/70" />
                                  )}
                                </BubbleContent>
                              </Bubble>
                            )}
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>

        {/* Composer */}
        <div className="shrink-0 border-t border-border/50 bg-background/80 p-2 @lg:px-4 @lg:pb-4 @lg:pt-3 backdrop-blur-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="mx-auto w-full max-w-3xl"
          >
            <InputGroup className="rounded-2xl border-border/80 bg-card/90 p-0 shadow-sm has-[[data-slot=input-group-control]:focus-visible]:ring-1 has-[[data-slot=input-group-control]:focus-visible]:ring-primary/50">
              <InputGroupTextarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
                aria-label="Message Velosig Agent"
                rows={1}
                placeholder="Ask about leads, target companies, or outreach…"
                className="max-h-[min(10rem,22dvh)] min-h-[44px] px-4 pt-3.5 text-base sm:text-sm"
              />
              <InputGroupAddon align="block-end" className="justify-between gap-2 px-2 pb-2 pt-1">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    disabled={busy}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs hover:bg-secondary @min-[46rem]:hidden"
                  >
                    <Sparkles className="size-3.5 text-primary" /> Quick actions <ChevronDown className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="top" className="w-52">
                    {QUICK.map((q) => (
                      <DropdownMenuItem key={q.label} onClick={() => void send(q.prompt)}>
                        <q.icon className="size-4" /> {q.label}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuItem onClick={() => void send(HOT_PROMPT)}>
                      <Flame className="size-4" /> Hot leads
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <div className="hidden min-w-0 items-center gap-0.5 @min-[46rem]:flex">
                  {QUICK.map((q) => (
                    <InputGroupButton
                      key={q.label}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void send(q.prompt)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <q.icon className="size-3.5 text-primary/80" />
                      {q.label}
                    </InputGroupButton>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="submit"
                    size="icon-sm"
                    disabled={busy || !input.trim()}
                    className="size-9 rounded-full bg-primary text-primary-foreground hover:bg-primary/85"
                    title="Send"
                  >
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
                  </Button>
                </div>
              </InputGroupAddon>
            </InputGroup>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] [@media(max-height:32rem)]:hidden text-muted-foreground">
              <Sparkles className="size-3 text-primary" />
              Velosig Agent · Public data &amp; human-approved outreach.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
