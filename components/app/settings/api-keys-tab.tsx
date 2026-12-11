"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Key, Loader2, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "@/components/ui/toast";

const PROVIDERS = [
  { id: "openai", name: "OpenAI", desc: "GPT-4, GPT-3.5 Turbo" },
  { id: "anthropic", name: "Anthropic", desc: "Claude 3 Opus, Sonnet, Haiku" },
  { id: "google", name: "Google", desc: "Gemini Pro, Ultra" },
  { id: "groq", name: "Groq", desc: "Llama 3, Mixtral" },
  { id: "together", name: "Together AI", desc: "Open-source models" },
];

export function ApiKeysTab() {
  const [keys, setKeys] = React.useState<Record<string, string>>({});
  const [newKey, setNewKey] = React.useState({ provider: "", key: "" });
  const [loading, setLoading] = React.useState(false);
  const [removing, setRemoving] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    fetch("/api/user/api-keys")
      .then((r) => r.json())
      .then((data) => setKeys(data.apiKeys || {}))
      .catch(() => toast.add({ type: "error", title: "Could not load API keys" }));
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/user/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: newKey.provider, apiKey: newKey.key }),
      });
      if (!res.ok) throw new Error();
      const provider = PROVIDERS.find((p) => p.id === newKey.provider)?.name ?? newKey.provider;
      toast.add({ type: "success", title: `${provider} key saved` });
      setNewKey({ provider: "", key: "" });
      load();
    } catch {
      toast.add({ type: "error", title: "Could not save API key" });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (provider: string, name: string) => {
    setRemoving(provider);
    try {
      const res = await fetch(`/api/user/api-keys?provider=${provider}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setKeys((prev) => {
        const next = { ...prev };
        delete next[provider];
        return next;
      });
      toast.add({ type: "success", title: `${name} key removed` });
    } catch {
      toast.add({ type: "error", title: "Could not remove API key" });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="flex flex-wrap gap-2">
        <select
          value={newKey.provider}
          onChange={(e) => setNewKey((p) => ({ ...p, provider: e.target.value }))}
          className="h-8 min-w-[190px] flex-1 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          required
          aria-label="API key provider"
        >
          <option value="">Select provider</option>
          {PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <Input
          type="password"
          value={newKey.key}
          onChange={(e) => setNewKey((p) => ({ ...p, key: e.target.value }))}
          placeholder="Paste API key"
          className="min-w-[190px] flex-1"
          required
          aria-label="API key value"
        />
        <Button type="submit" disabled={loading || !newKey.provider || !newKey.key} className="gap-1.5">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Add key
        </Button>
      </form>

      <div className="space-y-2.5">
        {PROVIDERS.map((p) => {
          const hasKey = keys[p.id];
          return (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-sm font-semibold">
                  {p.name.charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-muted-foreground">{p.desc}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {hasKey ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <CheckCircle2 className="size-3.5" /> Connected
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => handleDelete(p.id, p.name)}
                      disabled={removing === p.id}
                    >
                      {removing === p.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                      Remove
                    </Button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Key className="size-3.5" /> Not configured
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
