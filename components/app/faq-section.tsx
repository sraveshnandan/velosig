"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CornerDownRight, Loader2, Send } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQ_ITEMS = [
  {
    id: "readonly",
    question: "Does Velosig auto-post comments or send cold DMs?",
    answer:
      "Never. Velosig is 100% read-only during discovery. Every 90/10 reply, email, and X DM is saved as a draft for explicit human review.",
  },
  {
    id: "modes",
    question: "Can I target companies and enterprises as well as individuals?",
    answer:
      "Yes. Switch between Individuals, Startups/Companies, and Enterprise focus modes so every radar run matches your exact GTM motion.",
  },
  {
    id: "verification",
    question: "How does Velosig verify emails without guessing?",
    answer:
      "Velosig extracts emails only from public bios, GitHub, and official /team or /contact pages, then runs live MX, disposable-domain, and role checks.",
  },
  {
    id: "competitors",
    question: "How does competitor post engager monitoring work?",
    answer:
      "Add competitor handles or launch threads per business workspace. Velosig scores active commenters and routes warm leads to Slack or Telegram.",
  },
  {
    id: "byok",
    question: "Can I use my own AI provider API key (BYOK)?",
    answer:
      "Yes. Connect OpenAI, Google Gemini, Cerebras, Groq, or OpenRouter keys encrypted with AES-256-GCM, with automatic platform fallback.",
  },
  {
    id: "sync",
    question: "Which CRMs and outreach tools can I sync to?",
    answer:
      "Export CSV/JSON anytime or push qualified leads in 1 click to Smartlead, Instantly, HubSpot, Resend, and SendGrid.",
  },
];

function TypewriterAnswer({
  text,
  play,
  reducedMotion,
}: {
  text: string;
  play: boolean;
  reducedMotion: boolean;
}) {
  const [shownLen, setShownLen] = useState(reducedMotion ? text.length : 0);

  useEffect(() => {
    if (reducedMotion || !play) return;
    let idx = 0;
    const id = window.setInterval(() => {
      idx = Math.min(text.length, idx + 2);
      setShownLen(idx);
      if (idx >= text.length) {
        window.clearInterval(id);
      }
    }, 16);
    return () => window.clearInterval(id);
  }, [text, play, reducedMotion]);

  const visibleText = reducedMotion ? text : text.slice(0, shownLen);
  const done = visibleText.length >= text.length;

  return (
    <p className="text-[15px] leading-relaxed text-[#f2f4f3]">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {visibleText}
        {!done && (
          <span className="animate-caret ml-0.5 inline-block h-[1em] w-[2px] align-text-bottom bg-[#52e5ab]" />
        )}
      </span>
    </p>
  );
}

export function FaqSection({ reducedMotion }: { reducedMotion: boolean }) {
  const liveId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [inView, setInView] = useState(false);
  const [selectedId, setSelectedId] = useState(FAQ_ITEMS[0].id);
  const [customInput, setCustomInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [customQa, setCustomQa] = useState<{
    question: string;
    answer: string;
    topic?: string;
    streaming?: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || reducedMotion) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reducedMotion]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const activePreset = FAQ_ITEMS.find((item) => item.id === selectedId) ?? FAQ_ITEMS[0];
  const displayQuestion = customQa ? customQa.question : activePreset.question;
  const displaySource = customQa?.topic ? customQa.topic : "Help center";

  const handleSelectPreset = (id: string) => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setCustomQa(null);
    setErrorMsg(null);
    setSelectedId(id);
    setInView(true);
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = customInput.trim();
    if (!q) return;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setErrorMsg(null);
    setCustomInput("");
    setIsStreaming(true);
    setInView(true);
    setCustomQa({ question: q, answer: "", topic: "Velosig AI", streaming: true });

    try {
      const res = await fetch("/api/faq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
        signal: ac.signal,
      });

      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Unable to answer right now.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const evt of events) {
          const line = evt.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6)) as {
            type: "meta" | "delta" | "done";
            topic?: string;
            text?: string;
            answer?: string;
          };

          if (payload.type === "meta" && payload.topic) {
            setCustomQa((prev) => (prev ? { ...prev, topic: payload.topic } : prev));
          } else if (payload.type === "delta" && payload.text) {
            setCustomQa((prev) =>
              prev ? { ...prev, answer: prev.answer + payload.text } : prev
            );
          } else if (payload.type === "done") {
            setCustomQa((prev) =>
              prev
                ? {
                    ...prev,
                    answer: payload.answer || prev.answer,
                    topic: payload.topic || prev.topic,
                    streaming: false,
                  }
                : prev
            );
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setErrorMsg((err as Error).message || "Unable to process question right now.");
        setCustomQa((prev) => (prev ? { ...prev, streaming: false } : prev));
      }
    } finally {
      if (abortRef.current === ac) {
        setIsStreaming(false);
        setCustomQa((prev) => (prev ? { ...prev, streaming: false } : prev));
      }
    }
  };

  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24 pb-28 sm:pb-40">
      <div className="mx-auto grid max-w-[1160px] gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        {/* Left Question List */}
        <div>
          <h2
            id="faq-title"
            className="max-w-[14ch] text-4xl font-medium tracking-[-0.03em] leading-[1.08] text-[#f2f4f3] sm:text-5xl"
          >
            Ask before you start
          </h2>
          <p className="mt-5 max-w-[400px] text-[17px] leading-relaxed text-pretty text-[#9da3a0]">
            Pick a question. Velosig answers from the help center the same way it answers from live buying signals.
          </p>

          <ul className="mt-9 flex flex-col gap-2">
            {FAQ_ITEMS.map((item) => {
              const isSelected = !customQa && item.id === selectedId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-controls={liveId}
                    onClick={() => handleSelectPreset(item.id)}
                    className={cn(
                      "group flex w-full cursor-pointer items-center justify-between gap-4 rounded-[22px] py-3.5 pr-4 pl-5 text-left text-[15px] leading-snug font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#52e5ab]",
                      isSelected
                        ? "bg-[#f2f4f3] text-[#030605]"
                        : "bg-[#0b0f0d] text-[#f2f4f3] hover:bg-[#111513]"
                    )}
                  >
                    <span>{item.question}</span>
                    <CornerDownRight
                      className={cn(
                        "size-4 shrink-0 transition-opacity duration-300",
                        isSelected ? "opacity-100" : "opacity-30 group-hover:opacity-70"
                      )}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Right Sticky Window Card */}
        <div className="lg:pt-2">
          <div ref={cardRef} className="lg:sticky lg:top-28">
            <div className="overflow-hidden rounded-[26px] border border-white/[0.11] bg-[#0b100e] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
              {/* macOS Window Chrome */}
              <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-white/15" />
                    <span className="size-2 rounded-full bg-white/15" />
                    <span className="size-2 rounded-full bg-white/15" />
                  </div>
                  <span className="text-xs font-medium text-white/60">Velosig help</span>
                </div>
                <Link
                  href="/contact"
                  className="group inline-flex items-center gap-1 text-xs text-[#9da3a0] transition-colors hover:text-white"
                >
                  Support
                  <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>

              {/* Chat Thread & Live Ask Input */}
              <div id={liveId} aria-live="polite" className="flex min-h-[380px] flex-col gap-3 p-5 sm:p-6">
                <p className="ml-auto max-w-[86%] rounded-[20px] rounded-br-md bg-[#f2f4f3] px-4 py-2.5 text-sm leading-snug font-medium text-[#030605]">
                  {displayQuestion}
                </p>

                <div className="max-w-[94%] rounded-[20px] rounded-bl-md bg-white/[0.04] px-4 py-3.5">
                  {customQa ? (
                    <p className="text-[15px] leading-relaxed text-[#f2f4f3]">
                      {customQa.answer.trimStart() || (customQa.streaming ? "" : "Unable to answer right now.")}
                      {customQa.streaming && (
                        <span className="animate-caret ml-0.5 inline-block h-[1em] w-[2px] align-text-bottom bg-[#52e5ab]" />
                      )}
                    </p>
                  ) : (
                    <TypewriterAnswer
                      key={activePreset.id}
                      text={activePreset.answer}
                      play={reducedMotion || inView}
                      reducedMotion={reducedMotion}
                    />
                  )}
                  <p className="mt-3 flex h-7 w-fit items-center gap-2 rounded-full bg-[#111513] pr-3 pl-1.5 text-xs leading-none text-[#9da3a0]">
                    <span className="flex size-4 items-center justify-center rounded-full bg-[#0c2a20] text-[10px] font-medium text-[#7eedc2]">
                      1
                    </span>
                    {displaySource}
                  </p>
                </div>

                {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}

                {/* Live Streaming Question Bar */}
                <form onSubmit={handleCustomSubmit} className="mt-auto flex items-center gap-2 pt-5">
                  <input
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Something else? Ask Velosig live..."
                    aria-label="Ask a custom question about Velosig"
                    className="h-11 flex-1 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 text-xs text-white placeholder:text-[#9da3a0] focus:border-[#52e5ab]/50 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isStreaming}
                    aria-label="Submit question"
                    className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-[#52e5ab] text-[#0a0b0b] transition-colors hover:bg-[#6ff0c2] disabled:opacity-50"
                  >
                    {isStreaming ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
