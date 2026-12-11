"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Building2, Plus, Trash2, Pencil, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BeSectionHeader } from "@/components/app/settings/beui";
import { StaggeredContainer, StaggeredItem } from "@/components/app/settings/animated";

interface BusinessRowProps {
  business: { id: string; name: string; website: string; favicon: string | null };
  isActive: boolean;
  isEditing: boolean;
  isDeleting: boolean;
  isSaving: boolean;
  editName: string;
  editWebsite: string;
  setEditName: (v: string) => void;
  setEditWebsite: (v: string) => void;
  onStartEdit: () => void;
  onSave: (id: string) => void;
  onCancel: () => void;
  onSwitch: () => void;
  onDelete: () => void;
}

function BusinessRow({
  business,
  isActive,
  isEditing,
  isDeleting,
  isSaving,
  editName,
  editWebsite,
  setEditName,
  setEditWebsite,
  onStartEdit,
  onSave,
  onCancel,
  onSwitch,
  onDelete,
}: BusinessRowProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-xl border p-4 transition-colors",
        isActive ? "border-primary/25 bg-primary/5" : "border-border/60 bg-background/40 hover:bg-muted/40"
      )}
    >
      <Avatar className="size-11 shrink-0">
        {business.favicon ? (
          <AvatarImage src={business.favicon} alt="" className="rounded-lg bg-white p-1" />
        ) : (
          <AvatarFallback className="text-lg font-semibold">
            {business.name.charAt(0).toUpperCase()}
          </AvatarFallback>
        )}
      </Avatar>

      <div className="min-w-0 flex-1">
        {isEditing ? (
          <div className="flex min-w-0 flex-wrap gap-2">
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="h-8 min-w-0 flex-1"
              placeholder="Business name"
              aria-label="Business name"
              autoFocus
            />
            <Input
              value={editWebsite}
              onChange={(e) => setEditWebsite(e.target.value)}
              type="url"
              className="h-8 min-w-0 flex-1"
              placeholder="https://example.com"
              aria-label="Business website"
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <p className="truncate font-medium">{business.name}</p>
              {isActive && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary ring-1 ring-primary/20 ring-inset">
                  Active
                </span>
              )}
            </div>
            <p className="truncate text-sm text-muted-foreground">
              {business.website.replace(/^https?:\/\//, "")}
            </p>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {isEditing ? (
          <>
            <Button size="sm" onClick={() => onSave(business.id)} disabled={isSaving} className="gap-1.5">
              {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={onCancel} disabled={isSaving}>
              Cancel
            </Button>
          </>
        ) : confirming ? (
          <>
            <Button
              size="sm"
              variant="destructive"
              onClick={onDelete}
              disabled={isDeleting}
              className="gap-1.5"
            >
              {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              Confirm delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={isDeleting}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={onStartEdit} className="gap-1.5">
              <Pencil className="size-3.5" /> Edit
            </Button>
            <Button size="sm" variant="outline" onClick={onSwitch} disabled={isActive} className="gap-1.5">
              <Check className="size-3.5" /> {isActive ? "Active" : "Switch"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirming(true)}
              className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" /> Delete
            </Button>
          </>
        )}
      </div>
    </motion.div>
  );
}

interface BusinessesTabContentProps {
  businesses: Array<{ id: string; name: string; website: string; favicon: string | null }>;
  activeBusinessId: string | null;
  onAdd: () => void;
  onSwitch: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onEdit: (b: { id: string; name: string; website: string }) => void;
  onSave: (id: string) => Promise<void>;
  onCancel: () => void;
  editingId: string | null;
  editName: string;
  editWebsite: string;
  setEditName: (v: string) => void;
  setEditWebsite: (v: string) => void;
  saving: boolean;
  deletingId: string | null;
  canCreate: boolean;
  maxBusinesses: number | "unlimited";
}

export function BusinessesTabContent({
  businesses,
  activeBusinessId,
  onAdd,
  onSwitch,
  onDelete,
  onEdit,
  onSave,
  onCancel,
  editingId,
  editName,
  editWebsite,
  setEditName,
  setEditWebsite,
  saving,
  deletingId,
  canCreate,
  maxBusinesses,
}: BusinessesTabContentProps) {
  const limitLabel = maxBusinesses === "unlimited" ? "Unlimited businesses" : `${businesses.length} of ${maxBusinesses} businesses`;

  return (
    <StaggeredContainer delay={0.06} className="space-y-5">
      <StaggeredItem>
        <BeSectionHeader
          icon={Building2}
          title="Businesses"
          description={limitLabel}
          actions={
            <>
              {!canCreate && (
                <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/billing" />}>
                  Upgrade plan
                </Button>
              )}
              <Button onClick={onAdd} disabled={!canCreate} className="gap-2">
                <Plus className="size-4" /> Add Business
              </Button>
            </>
          }
        />
      </StaggeredItem>

      {businesses.length === 0 ? (
        <StaggeredItem>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/70 px-6 py-16 text-center"
          >
            <Building2 className="size-14 text-muted-foreground/40" strokeWidth={1.4} />
            <p className="mt-5 text-lg font-medium">No businesses yet</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Add your first business to start finding leads.
            </p>
            <Button onClick={onAdd} disabled={!canCreate} className="mt-6 gap-2">
              <Plus className="size-4" /> Add your first business
            </Button>
          </motion.div>
        </StaggeredItem>
      ) : (
        <div className="space-y-2.5">
          {businesses.map((b) => (
            <BusinessRow
              key={b.id}
              business={b}
              isActive={b.id === activeBusinessId}
              isEditing={editingId === b.id}
              isDeleting={deletingId === b.id}
              isSaving={saving}
              editName={editName}
              editWebsite={editWebsite}
              setEditName={setEditName}
              setEditWebsite={setEditWebsite}
              onStartEdit={() => onEdit(b)}
              onSave={onSave}
              onCancel={onCancel}
              onSwitch={() => onSwitch(b.id)}
              onDelete={() => onDelete(b.id)}
            />
          ))}
        </div>
      )}
    </StaggeredContainer>
  );
}
