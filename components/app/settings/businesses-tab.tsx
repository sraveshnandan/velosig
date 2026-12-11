"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Building2, Plus, Trash2, Edit, Check, Loader2, X } from "lucide-react";
import { deleteBusinessAction } from "@/app/actions/business";
import { cn } from "@/lib/utils";


interface BusinessesTabProps {
  businesses: Array<{ id: string; name: string; website: string; favicon: string | null }>;
  activeId: string | null;
  effectivePlan: "free" | "pro" | "trial";
  onSwitch: (id: string) => Promise<void>;
}

export function BusinessesTab({ businesses, activeId, effectivePlan, onSwitch }: BusinessesTabProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [saving, setSaving] = useState(false);

  const maxBusinesses = effectivePlan === "free" ? 3 : "unlimited";
  const canCreate = effectivePlan === "free" ? businesses.length < 3 : true;

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const result = await deleteBusinessAction(id);
    setDeletingId(null);
    if (result.ok) {
      window.location.reload();
    }
  };

  const handleSwitch = async (id: string) => {
    await onSwitch(id);
  };

  const startEdit = (b: { id: string; name: string; website: string }) => {
    setEditingId(b.id);
    setEditName(b.name);
    setEditWebsite(b.website);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
    setEditWebsite("");
  };

  const saveEdit = async (id: string) => {
    if (!editName.trim() || !editWebsite.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/businesses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName, website: editWebsite }),
      });
      if (res.ok) {
        window.location.reload();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-panel p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-medium tracking-[-0.02em] flex items-center gap-2">
            <Building2 className="size-5" /> Businesses
          </h2>
          <p className="text-sm text-muted-foreground">
            {maxBusinesses === "unlimited" ? "Unlimited" : `${businesses.length} of ${maxBusinesses}`} businesses
          </p>
        </div>
        <Button onClick={() => (document.getElementById("add-business-dialog") as HTMLDialogElement)?.showModal()} disabled={!canCreate}>
          <Plus className="size-4 mr-2" /> Add Business
        </Button>
      </div>

      {businesses.length === 0 ? (
        <div className="text-center py-12">
          <Building2 className="mx-auto size-12 text-muted-foreground/50" />
          <p className="mt-4 text-muted-foreground">No businesses yet</p>
          <p className="text-xs text-muted-foreground/70">Add your first business to start finding leads</p>
        </div>
      ) : (
        <div className="space-y-3">
          {businesses.map((b) => (
            <div
              key={b.id}
              className={cn(
                "flex items-center gap-4 rounded-lg border p-4 transition-colors",
                b.id === activeId ? "bg-primary/5 border-primary/20" : "hover:bg-sidebar-accent/50"
              )}
            >
              <div className="relative">
                <Avatar className="size-12">
                  {b.favicon ? (
                    <AvatarImage src={b.favicon} alt="" className="rounded-lg bg-white p-1" />
                  ) : (
                    <AvatarFallback className="text-xl font-semibold">
                      {b.name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  )}
                </Avatar>
                {editingId === b.id && (
                  <div className="absolute -top-2 -right-2 flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => saveEdit(b.id)} disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          <Check className="size-4" />
                        </>
                      ) : (
                        <Check className="size-4" />
                      )}
                    </Button>
                    <Button variant="ghost" size="icon" onClick={cancelEdit} disabled={saving}>
                      <X className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                {editingId === b.id ? (
                  <div className="flex gap-2 min-w-0">
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 min-w-0 rounded-md border bg-background px-3 py-1.5 text-sm"
                      placeholder="Name"
                    />
                    <input
                      value={editWebsite}
                      onChange={(e) => setEditWebsite(e.target.value)}
                      type="url"
                      className="flex-1 min-w-0 rounded-md border bg-background px-3 py-1.5 text-sm"
                      placeholder="https://example.com"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium">{b.name}</p>
                      {b.id === activeId && (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium bg-primary/10 text-primary">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm text-muted-foreground">{new URL(b.website).hostname}</p>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {editingId === b.id ? (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => saveEdit(b.id)} disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="size-4 mr-1 animate-spin" />
                          Save
                        </>
                      ) : (
                        "Save"
                      )}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={cancelEdit}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => startEdit(b)} className="text-muted-foreground hover:text-foreground">
                      <Edit className="size-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleSwitch(b.id)} disabled={b.id === activeId}>
                      {b.id === activeId ? "Active" : "Switch"}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => handleDelete(b.id)} disabled={deletingId === b.id}>
                      {deletingId === b.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {!canCreate && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Business limit reached. Upgrade to Pro for unlimited businesses.
        </div>
      )}
    </div>
  );
}