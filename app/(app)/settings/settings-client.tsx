"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "next-themes";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Key,
  Layers,
  Loader2,
  Lock,
  Moon,
  Pencil,
  Palette,
  Rocket,
  Settings as SettingsIcon,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  User,
  Wifi,
  Zap,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { AddBusinessDialog } from "@/components/app/add-business-dialog";
import { deleteBusinessAction, selectBusinessAction } from "@/app/actions/business";
import { BusinessesTabContent } from "@/components/app/settings/BusinessesTabContent";
import { UsageTab } from "@/components/app/settings/usage-tab";
import { ApiKeysTab } from "@/components/app/settings/api-keys-tab";
import { ConnectedAccountsTab } from "@/components/app/settings/connected-accounts-tab";
import {
  BeActionRow,
  BeBadge,
  BeCard,
  BePill,
  BeSectionHeader,
  BeStatCard,
  BeTabs,
  type BeTabItem,
} from "@/components/app/settings/beui";
import BlurText from "@/components/BlurText";

interface SettingsClientProps {
  user: {
    id: number;
    name: string | null;
    email: string;
    image: string | null;
    plan: "free" | "pro";
    planTrialUntil: Date | null;
    apiKeys: Record<string, string>;
  };
  businesses: Array<{ id: string; name: string; website: string; favicon: string | null }>;
  activeBusinessId: string | null;
  connectedCount: number;
  effectivePlan: "free" | "pro" | "trial";
  trialDaysLeft: number;
  usage: {
    plan: "free" | "pro";
    runsUsed: number;
    runsLimit: number;
    runsRemaining: number;
    resetsAt: string;
    leadsPerRunLimit: number | null;
  } | null;
  featureLimits: Record<string, number | boolean | "unlimited">;
}

const TABS: readonly BeTabItem[] = [
  { value: "businesses", label: "Businesses", icon: Building2, description: "Manage your businesses" },
  { value: "profile", label: "Profile", icon: User, description: "Personal information" },
  { value: "security", label: "Security", icon: Shield, description: "Password & sessions" },
  { value: "appearance", label: "Appearance", icon: Palette, description: "Theme & display" },
  { value: "connected", label: "Connected", icon: Wifi, description: "Social accounts" },
  { value: "api-keys", label: "API Keys", icon: Key, description: "BYOK providers" },
  { value: "usage", label: "Usage", icon: Activity, description: "Limits & billing" },
];

const emptySubscribe = () => () => {};

function useMounted() {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

export function SettingsClient({
  user,
  businesses,
  activeBusinessId,
  connectedCount,
  effectivePlan,
  trialDaysLeft,
  usage,
  featureLimits,
}: SettingsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("businesses");

  // Businesses
  const [addOpen, setAddOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [saving, setSaving] = useState(false);

  // Profile
  const [profileImage, setProfileImage] = useState<string | null>(user.image);
  const [profileName, setProfileName] = useState(user.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Security
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: "", next: "", confirm: "" });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const maxBusinesses = effectivePlan === "free" ? 3 : "unlimited";
  const canCreate = effectivePlan === "free" ? businesses.length < 3 : true;
  const apiKeyCount = Object.keys(user.apiKeys ?? {}).length;
  const runsUsed = usage?.runsUsed ?? 0;
  const runsLimit = usage?.runsLimit ?? 0;
  const runsRemaining = usage?.runsRemaining ?? 0;

  const planLabel =
    effectivePlan === "pro" ? "Pro" : effectivePlan === "trial" ? `Trial · ${trialDaysLeft}d` : "Free";

  /* ------------------------------ businesses ------------------------------ */

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const result = await deleteBusinessAction(id);
    setDeletingId(null);
    if (result.ok) {
      toast.add({ type: "success", title: "Business deleted" });
      router.refresh();
    } else {
      toast.add({ type: "error", title: "Could not delete business", description: result.error });
    }
  };

  const handleSwitch = async (id: string) => {
    await selectBusinessAction(id);
    toast.add({ type: "success", title: "Active business switched" });
    router.refresh();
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
        body: JSON.stringify({ name: editName.trim(), website: editWebsite.trim() }),
      });
      if (!res.ok) throw new Error();
      toast.add({ type: "success", title: "Business updated" });
      cancelEdit();
      router.refresh();
    } catch {
      toast.add({ type: "error", title: "Could not update business" });
    } finally {
      setSaving(false);
    }
  };

  /* -------------------------------- profile ------------------------------- */

  const handleAvatarChange = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.add({ type: "error", title: "Choose an image file" });
      return;
    }
    if (file.size > 700_000) {
      toast.add({ type: "error", title: "Image is too large", description: "Use an image under 700 KB." });
      return;
    }
    setUploadingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });
      if (!res.ok) throw new Error();
      setProfileImage(dataUrl);
      toast.add({ type: "success", title: "Avatar updated" });
      router.refresh();
    } catch {
      toast.add({ type: "error", title: "Could not update avatar" });
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleNameSave = async () => {
    if (!profileName.trim()) {
      toast.add({ type: "error", title: "Name cannot be empty" });
      return;
    }
    setSavingName(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName.trim() }),
      });
      if (!res.ok) throw new Error();
      toast.add({ type: "success", title: "Profile updated" });
      router.refresh();
    } catch {
      toast.add({ type: "error", title: "Could not update profile" });
    } finally {
      setSavingName(false);
    }
  };

  /* -------------------------------- security ------------------------------ */

  const closePasswordDialog = () => {
    setPasswordOpen(false);
    setPasswordForm({ current: "", next: "", confirm: "" });
    setPasswordError(null);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (passwordForm.next.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetch("/api/user/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: passwordForm.current, newPassword: passwordForm.next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not update your password.");
      toast.add({ type: "success", title: "Password updated" });
      closePasswordDialog();
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Could not update your password.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSignOutAll = async () => {
    setSigningOut(true);
    try {
      const res = await fetch("/api/user/sessions", { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.add({ type: "success", title: "Signed out of all devices" });
      router.replace("/sign-in");
      router.refresh();
    } catch {
      toast.add({ type: "error", title: "Could not sign out other sessions" });
      setSigningOut(false);
    }
  };

  return (
    <div className="app-page">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <BePill icon={Sparkles}>Settings</BePill>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="h-9 gap-2 rounded-xl"
            nativeButton={false}
            render={<Link href="/billing" />}
            title="View plans and billing"
          >
            <Layers className="size-4" />
            {planLabel}
            <ArrowUpRight className="size-3.5 text-muted-foreground" />
          </Button>
          <Button
            variant="outline"
            size="icon-lg"
            className="rounded-xl"
            onClick={() => setActiveTab("appearance")}
            aria-label="Appearance settings"
            title="Appearance settings"
          >
            <SettingsIcon className="size-4" />
          </Button>
        </div>
      </header>

      <div className="mt-7">
        <motion.h1
          initial={{ opacity: 0, y: 14, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="text-4xl font-semibold tracking-[-0.035em] sm:text-5xl"
        >
          Manage your workspace
        </motion.h1>
        <BlurText
          text="Configure your businesses, profile, security, API keys, and billing preferences all in one place."
          animateBy="words"
          direction="top"
          trigger="load"
          delay={14}
          stepDuration={0.3}
          className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg"
        />
      </div>

      {/* Stats */}
      <section className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Workspace summary">
        <BeStatCard
          icon={Building2}
          iconClassName="text-primary"
          label="Active Businesses"
          value={businesses.length}
          meta={maxBusinesses === "unlimited" ? "Unlimited plan" : `${businesses.length} / ${maxBusinesses}`}
          badge={`${businesses.length} active`}
          badgeTone={businesses.length > 0 ? "success" : "muted"}
          actionLabel="Manage businesses"
          onClick={() => setActiveTab("businesses")}
        />
        <BeStatCard
          icon={Activity}
          iconClassName="text-blue-500"
          label="Searches Today"
          value={runsUsed}
          meta={`${runsUsed} / ${runsLimit}`}
          badge={`${runsRemaining} remaining`}
          badgeTone={runsRemaining > 0 ? "success" : "warning"}
          actionLabel="View usage"
          onClick={() => setActiveTab("usage")}
        />
        <BeStatCard
          icon={Key}
          iconClassName="text-purple-500"
          label="API Keys Configured"
          value={apiKeyCount}
          meta="5 providers available"
          badge={apiKeyCount > 0 ? "BYOK enabled" : "Not configured"}
          badgeTone={apiKeyCount > 0 ? "success" : "warning"}
          actionLabel="Manage API keys"
          onClick={() => setActiveTab("api-keys")}
        />
        <BeStatCard
          icon={Wifi}
          iconClassName="text-orange-500"
          label="Connected Accounts"
          value={connectedCount}
          meta="X, LinkedIn, Instagram, Reddit"
          badge={`${connectedCount} / 5 connected`}
          badgeTone={connectedCount > 0 ? "success" : "warning"}
          actionLabel="Manage connections"
          onClick={() => setActiveTab("connected")}
        />
      </section>

      {/* Tabs */}
      <BeTabs tabs={TABS} value={activeTab} onValueChange={setActiveTab} className="mt-8" />

      {/* Panels */}
      <div className="mt-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            role="tabpanel"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === "businesses" && (
              <BusinessesTabContent
                businesses={businesses}
                activeBusinessId={activeBusinessId}
                onAdd={() => setAddOpen(true)}
                onSwitch={handleSwitch}
                onDelete={handleDelete}
                onEdit={startEdit}
                onSave={saveEdit}
                onCancel={cancelEdit}
                editingId={editingId}
                editName={editName}
                editWebsite={editWebsite}
                setEditName={setEditName}
                setEditWebsite={setEditWebsite}
                saving={saving}
                deletingId={deletingId}
                canCreate={canCreate}
                maxBusinesses={maxBusinesses}
              />
            )}

            {activeTab === "profile" && (
              <section className="space-y-5">
                <BeSectionHeader icon={User} title="Profile" description="Personal information" />
                <BeCard className="space-y-6">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="relative">
                      <Avatar className="size-20">
                        <AvatarImage src={profileImage ?? undefined} alt={profileName || "Your avatar"} />
                        <AvatarFallback className="bg-primary/10 text-2xl font-semibold text-primary">
                          {(profileName || user.email).charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <Button
                        size="icon-sm"
                        className="absolute -right-1 -bottom-1 rounded-full shadow-md"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        aria-label="Change avatar"
                        title="Upload a new avatar"
                      >
                        {uploadingAvatar ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Pencil className="size-3.5" />
                        )}
                      </Button>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleAvatarChange(file);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-lg font-medium">{profileName || "Your profile"}</p>
                      <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                      <div className="mt-2">
                        <PlanBadge effectivePlan={effectivePlan} trialDaysLeft={trialDaysLeft} />
                      </div>
                    </div>
                  </div>

                  <Separator />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="profile-name">Display name</Label>
                      <div className="flex gap-2">
                        <Input
                          id="profile-name"
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          placeholder="Enter your name"
                          className="flex-1"
                        />
                        <Button onClick={handleNameSave} disabled={savingName} className="shrink-0 gap-1.5">
                          {savingName ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                          Save
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="profile-email">Email address</Label>
                      <Input id="profile-email" value={user.email} disabled className="bg-muted/50" />
                      <p className="text-xs text-muted-foreground">Contact support to change your sign-in email.</p>
                    </div>
                  </div>

                  <Separator />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">Plan & billing</p>
                      <p className="text-sm text-muted-foreground">
                        {effectivePlan === "pro"
                          ? "You have full access to every Pro feature."
                          : effectivePlan === "trial"
                            ? `Pro trial active for ${trialDaysLeft} more day${trialDaysLeft === 1 ? "" : "s"}.`
                            : "Upgrade for unlimited searches, schedules, and alerts."}
                      </p>
                    </div>
                    <Button
                      variant={effectivePlan === "free" ? "default" : "outline"}
                      nativeButton={false}
                      render={<Link href="/billing" />}
                      className="gap-2"
                    >
                      {effectivePlan === "free" ? (
                        <>
                          <Zap className="size-4" /> Upgrade to Pro
                        </>
                      ) : (
                        "Manage plan"
                      )}
                    </Button>
                  </div>
                </BeCard>
              </section>
            )}

            {activeTab === "security" && (
              <section className="space-y-5">
                <BeSectionHeader icon={Shield} title="Security" description="Password & sessions" />
                <BeCard className="space-y-2.5">
                  <BeActionRow
                    icon={Lock}
                    iconClassName="text-blue-500"
                    title="Password"
                    description="Use a strong, unique password to protect your account."
                  >
                    <Button variant="outline" size="sm" onClick={() => setPasswordOpen(true)} className="gap-1.5">
                      <Lock className="size-3.5" /> Change password
                    </Button>
                  </BeActionRow>

                  <BeActionRow
                    icon={Smartphone}
                    iconClassName="text-purple-500"
                    title="Active sessions"
                    description="Sign out of every device that is currently signed in."
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSignOutOpen(true)}
                      className="gap-1.5"
                    >
                      <Smartphone className="size-3.5" /> Sign out all devices
                    </Button>
                  </BeActionRow>

                  <BeActionRow
                    icon={Trash2}
                    iconClassName="bg-destructive/10 text-destructive"
                    title="Delete account"
                    description="Permanently remove your account and all workspace data."
                  >
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteOpen(true)}
                      className="gap-1.5"
                    >
                      <Trash2 className="size-3.5" /> Request deletion
                    </Button>
                  </BeActionRow>
                </BeCard>
                <p className="inline-flex items-start gap-2 text-xs text-muted-foreground">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                  Scout never stores your social passwords. Connections use official OAuth where available.
                </p>
              </section>
            )}

            {activeTab === "appearance" && (
              <AppearancePanel />
            )}

            {activeTab === "connected" && (
              <section className="space-y-5">
                <BeSectionHeader
                  icon={Wifi}
                  title="Connected accounts"
                  description="Social accounts"
                  actions={
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/connect" />}>
                      Open connections
                    </Button>
                  }
                />
                <BeCard>
                  <ConnectedAccountsTab />
                </BeCard>
              </section>
            )}

            {activeTab === "api-keys" && (
              <section className="space-y-5">
                <BeSectionHeader
                  icon={Key}
                  title="API keys (BYOK)"
                  description="Bring your own provider keys. Stored encrypted and never shared."
                  actions={
                    <BeBadge tone={apiKeyCount > 0 ? "success" : "muted"}>
                      {apiKeyCount} of 5 configured
                    </BeBadge>
                  }
                />
                <BeCard>
                  <ApiKeysTab />
                </BeCard>
              </section>
            )}

            {activeTab === "usage" && (
              <section className="space-y-5">
                <BeSectionHeader
                  icon={Activity}
                  title="Usage & limits"
                  description="Search limits and plan entitlements"
                  actions={
                    <BeBadge tone={effectivePlan === "free" ? "muted" : "success"}>
                      {planLabel} plan
                    </BeBadge>
                  }
                />
                <BeCard>
                  <UsageTab
                    usage={usage}
                    effectivePlan={effectivePlan}
                    trialDaysLeft={trialDaysLeft}
                    featureLimits={featureLimits}
                  />
                </BeCard>
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Add business dialog (controlled by Add Business buttons) */}
      <AddBusinessDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        showTrigger={false}
        plan={effectivePlan}
        businesses={businesses}
        onAdd={(b) => toast.add({ type: "success", title: "Business added", description: b.name })}
      />

      {/* Change password */}
      <Dialog open={passwordOpen} onOpenChange={(open) => (open ? setPasswordOpen(true) : closePasswordDialog())}>
        <DialogContent>
          <form onSubmit={handlePasswordSubmit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Change password</DialogTitle>
              <DialogDescription>Enter your current password, then choose a new one.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={passwordForm.current}
                onChange={(e) => setPasswordForm((f) => ({ ...f, current: e.target.value }))}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={passwordForm.next}
                onChange={(e) => setPasswordForm((f) => ({ ...f, next: e.target.value }))}
                minLength={8}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={passwordForm.confirm}
                onChange={(e) => setPasswordForm((f) => ({ ...f, confirm: e.target.value }))}
                minLength={8}
                required
              />
            </div>
            {passwordError && <p className="text-sm text-destructive">{passwordError}</p>}
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={passwordSaving} className="gap-1.5">
                {passwordSaving && <Loader2 className="size-4 animate-spin" />}
                Update password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Sign out of all devices */}
      <AlertDialog open={signOutOpen} onOpenChange={setSignOutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
            <AlertDialogDescription>
              Every active session will be revoked, including this one. You will need to sign in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSignOutAll} disabled={signingOut} className="gap-1.5">
              {signingOut && <Loader2 className="size-4 animate-spin" />}
              Sign out all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete account request */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Request account deletion?</AlertDialogTitle>
            <AlertDialogDescription>
              Deletion is permanent and removes your businesses, leads, and saved outreach. Support verifies ownership
              before removing data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              nativeButton={false}
              render={
                <a
                  href="mailto:kumarsravesh39@gmail.com?subject=Delete%20my%20Scout%20account"
                  target="_blank"
                  rel="noreferrer"
                />
              }
              className="gap-1.5"
            >
              Email support
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PlanBadge({ effectivePlan, trialDaysLeft }: { effectivePlan: "free" | "pro" | "trial"; trialDaysLeft: number }) {
  if (effectivePlan === "pro") {
    return (
      <BeBadge tone="success">
        <Zap className="size-3" /> Pro
      </BeBadge>
    );
  }
  if (effectivePlan === "trial") {
    return (
      <BeBadge tone="warning">
        <Rocket className="size-3" /> Pro trial · {trialDaysLeft}d left
      </BeBadge>
    );
  }
  return (
    <BeBadge tone="muted">
      <Layers className="size-3" /> Free
    </BeBadge>
  );
}

function AppearancePanel() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  const options = [
    { value: "light", label: "Light", description: "Clean, bright interface", icon: Sun, preview: "bg-white text-amber-500" },
    { value: "dark", label: "Dark", description: "Easy on the eyes", icon: Moon, preview: "bg-zinc-900 text-zinc-200" },
    { value: "system", label: "System", description: "Match your device", icon: Monitor, preview: "bg-gradient-to-br from-zinc-100 to-zinc-900 text-zinc-400" },
  ] as const;

  const active = mounted ? (theme ?? "dark") : "dark";

  return (
    <section className="space-y-5">
      <BeSectionHeader icon={Palette} title="Appearance" description="Theme & display" />
      <BeCard className="space-y-6">
        <div>
          <Label className="mb-3 block">Theme</Label>
          <div className="grid gap-3 sm:grid-cols-3">
            {options.map((option) => {
              const Icon = option.icon;
              const selected = active === option.value;
              return (
                <motion.button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setTheme(option.value);
                    toast.add({ type: "success", title: `${option.label} theme applied` });
                  }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  className={cn(
                    "relative flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none",
                    selected ? "border-primary/40 bg-primary/5" : "border-border/60 hover:bg-muted/40"
                  )}
                  aria-pressed={selected}
                >
                  <span className={cn("grid size-11 place-items-center rounded-lg shadow-sm", option.preview)}>
                    <Icon className="size-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{option.label}</span>
                    <span className="block text-xs text-muted-foreground">{option.description}</span>
                  </span>
                  {selected && (
                    <motion.span
                      layoutId="theme-selected"
                      className="absolute top-3 right-3 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"
                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                    >
                      <Check className="size-3" />
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        <Separator />

        <div className="space-y-2 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-primary" /> Theme preference is saved to this browser.
          </p>
          <p className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-primary" /> Reduced motion is respected automatically from your OS settings.
          </p>
        </div>
      </BeCard>
    </section>
  );
}
