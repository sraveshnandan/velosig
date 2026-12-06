"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BellRing,
  Bot,
  Flame,
  Inbox,
  Loader2,
  Mic,
  MoreVertical,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { AssistantBlock } from "@/components/app/assistant-blocks";
import { AssistantMarkdown } from "@/components/app/assistant-markdown";
import { deleteConversationAction, getConversationAction, listConversationsAction } from "@/app/actions/assistant";
import type { UiBlock } from "@/lib/ai/assistant/types";

type ConversationItem = { id: string; title: string; updatedAt: string };
type Msg = { role: "user" | "assistant"; content: string; blocks: UiBlock[] };

type AssistantEvent =
  | { type: "conversation"; id: string }
  | { type: "block"; block: UiBlock }
  | { type: "text_delta"; text: string }
  | { type: "text"; text: string }
  | { type: "error"; error: string }
  | { type: "done" };

const TABS = [
  { label: "Leads", prompt: "Show my highest-scoring leads" },
  { label: "Hot", prompt: "Show leads with a score of 85 or higher" },
  { label: "Uncontacted", prompt: "Which leads haven't been contacted yet?" },
  { label: "Activity", prompt: "Show my recent lead activity" },
];

const QUICK = [
  { label: "Top leads", icon: Flame, prompt: "Show my top 10 leads" },
  { label: "Not contacted", icon: Inbox, prompt: "Which leads haven't been contacted yet?" },
  { label: "Forward to Telegram", icon: BellRing, prompt: "Forward my top lead's status to Telegram" },
];

function initials(text: string) {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

function Orb() {
  return (
    <div className="relative grid size-20 place-items-center">
      <div
        className="absolute inset-0 rounded-full opacity-60 blur-xl"
        style={{ background: "radial-gradient(circle at 50% 50%, #d8b4fe, #fb7185 55%, #fdba74 90%)" }}
      />
      <div
        className="relative size-16 rounded-full shadow-inner"
        style={{ background: "radial-gradient(circle at 32% 28%, #f5d0fe, #a855f7 42%, #f97316 82%)" }}
      />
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
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialConversations[0]) void load(initialConversations[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function load(id: string) {
    setActiveId(id);
    const res = await getConversationAction(id);
    setMessages(res.messages.map((m) => ({ role: m.role as "user" | "assistant", content: m.content, blocks: (m.blocks as UiBlock[]) ?? [] })));
  }

  async function refreshList() {
    const res = await listConversationsAction();
    setConversations(res.conversations);
  }

  function newChat() {
    setActiveId(null);
    setMessages([]);
    setInput("");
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
    if (evt.type === "conversation") setActiveId((cur) => cur ?? evt.id);
    else if (evt.type === "block") updateAssistant((m) => ({ ...m, blocks: [...m.blocks, evt.block] }));
    else if (evt.type === "text_delta") updateAssistant((m) => ({ ...m, content: m.content + evt.text }));
    else if (evt.type === "text") updateAssistant((m) => ({ ...m, content: evt.text }));
    else if (evt.type === "error") updateAssistant((m) => ({ ...m, content: m.content || `Error: ${evt.error}` }));
  }

  async function send(textArg?: string) {
    const text = (textArg ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMessages((prev) => [...prev, { role: "user", content: text, blocks: [] }, { role: "assistant", content: "", blocks: [] }]);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: activeId, message: text }),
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

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-2xl border bg-background shadow-sm">
        {/* Sidebar — Chats */}
        <aside className="hidden w-64 shrink-0 flex-col border-r bg-sidebar/50 md:flex">
          <div className="flex items-center justify-between px-3 py-3">
            <div className="flex items-center gap-2">
              <div className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
                <Bot className="size-4" />
              </div>
              <span className="text-sm font-semibold tracking-tight">Agent</span>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={newChat} title="New chat">
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="px-4 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Chats</div>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            {conversations.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "group flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 transition-colors",
                  activeId === c.id ? "bg-secondary" : "hover:bg-secondary/60"
                )}
              >
                <button type="button" onClick={() => void load(c.id)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                  <Avatar size="sm">
                    <AvatarFallback className="bg-gradient-to-br from-violet-500 to-orange-400 text-[10px] text-white">
                      {initials(c.title || "Chat")}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate text-xs">{c.title || "Untitled"}</span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 outline-none transition-opacity hover:bg-background group-hover:opacity-100 focus-visible:opacity-100"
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
        </aside>

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <div className="flex items-center gap-3 border-b px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-2 md:hidden">
              <div className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
                <Bot className="size-3.5" />
              </div>
              <span className="text-sm font-semibold">Agent</span>
            </div>

            <div className="mx-auto hidden items-center gap-1 rounded-full border bg-secondary/40 p-1 md:flex">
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

            <div className="ml-auto flex items-center gap-2 md:ml-0">
              <Button variant="outline" size="sm" onClick={newChat} className="hidden sm:inline-flex">
                <Plus className="size-3.5" /> New chat
              </Button>
              <Avatar size="sm">
                <AvatarFallback className="text-[10px]">{initials(userName)}</AvatarFallback>
              </Avatar>
            </div>
          </div>

          {/* Thread / empty state */}
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Orb />
                <h2 className="mt-6 text-2xl font-semibold tracking-tight">Hello {userName.split(" ")[0]}</h2>
                <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                  Ask me about your leads — I can list and filter them, update their status, and forward updates to your channels.
                </p>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-3xl space-y-6">
                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground">
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="space-y-2.5">
                      {m.blocks.map((b, bi) => (
                        <AssistantBlock key={bi} block={b} />
                      ))}
                      {m.content && (
                        <div className="w-fit max-w-[92%] rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2 text-sm">
                          <AssistantMarkdown content={m.content} />
                          {busy && i === messages.length - 1 && (
                            <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-full bg-foreground/50" />
                          )}
                        </div>
                      )}
                      {!m.content && !m.blocks.length && (
                        <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin" /> Thinking…
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="px-4 pb-4 pt-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
              className="mx-auto w-full max-w-3xl"
            >
              <InputGroup className="rounded-2xl border-border bg-card p-0 shadow-sm has-[[data-slot=input-group-control]:focus-visible]:ring-1">
                <InputGroupTextarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={1}
                  placeholder="Ask anything…"
                  className="max-h-40 min-h-[44px] px-4 pt-3.5 text-sm"
                />
                <InputGroupAddon align="block-end" className="justify-between gap-2 px-2 pb-2 pt-1">
                  <div className="flex flex-wrap items-center gap-0.5">
                    {QUICK.map((q) => (
                      <InputGroupButton
                        key={q.label}
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void send(q.prompt)}
                        className="text-muted-foreground"
                      >
                        <q.icon className="size-3.5" />
                        {q.label}
                      </InputGroupButton>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon-sm" title="Voice input (coming soon)">
                      <Mic className="size-4" />
                    </Button>
                    <Button
                      type="submit"
                      size="icon-sm"
                      disabled={busy || !input.trim()}
                      className="rounded-full bg-orange-500 text-white hover:bg-orange-600"
                      title="Send"
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
                    </Button>
                  </div>
                </InputGroupAddon>
              </InputGroup>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
                <Sparkles className="size-3" />
                Velosig can make mistakes — verify important details.
              </p>
            </form>
          </div>
        </div>
      </div>
  );
}
