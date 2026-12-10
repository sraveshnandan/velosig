"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Clock,
  Crown,
  History,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

type AdminStats = {
  users: { total: number; newToday: number; free: number; pro: number; byProvider: Record<string, number> };
  businesses: { total: number; ready: number; pending: number; failed: number };
  proRequests: { pending: number; approved: number; rejected: number };
  runs: { total: number; today: number; successRate: string; avgLeadsPerRun: string };
  leads: { total: number; today: number; hot: number; withEmail: number; byPlatform: Record<string, number> };
  schedules: { total: number; enabled: number };
  computers: { total: number; running: number };
  alerts: { total: number; enabled: number };
  outreach: { totalLogs: number; pending: number };
};

type ProRequest = {
  id: string;
  userId: number;
  userEmail: string;
  userName: string | null;
  companyName: string;
  companyWebsite: string | null;
  role: string;
  teamSize: string;
  useCase: string;
  status: "pending" | "approved" | "rejected";
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

type AdminUser = {
  id: number;
  email: string;
  name: string | null;
  provider: string;
  plan: "free" | "pro";
  createdAt: string;
  lastSignInAt: string;
  businessesCount: number;
  runsCount: number;
};

type AdminBusiness = {
  id: string;
  name: string;
  website: string;
  status: "ready" | "pending" | "scanning" | "failed";
  createdAt: string;
  owner: { email: string; name: string | null } | null;
  runsCount: number;
  leadsCount: number;
};

type OperationsData = {
  runs: Array<{
    id: string;
    businessName: string;
    userEmail: string;
    status: string;
    mode: string;
    trigger: string;
    leadsFound: number;
    error: string | null;
    createdAt: string;
  }>;
  schedules: Array<{
    id: string;
    businessName: string;
    userEmail: string;
    mode: string;
    frequency: string;
    timeOfDay: string;
    timezone: string;
    enabled: boolean;
    lastStatus: string | null;
  }>;
  computers: Array<{
    id: number;
    computerId: string;
    userEmail: string;
    status: string;
    lastActiveAt: string | null;
  }>;
  errors: Array<{
    id: string;
    kind: string;
    title: string;
    message: string;
    userEmail: string;
    at: string;
  }>;
  costGuardrails: {
    totalUsers: number;
    byokUsers: number;
    platformKeyUsers: number;
    runningComputers: number;
  };
  actionLog: Array<{
    id: string;
    action: string;
    target: string;
    actor: string;
    at: string;
  }>;
};

function initials(name?: string | null, email?: string | null) {
  const src = (name || email || "U").trim();
  const parts = src.split(/\s+/);
  return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : src.slice(0, 2).toUpperCase();
}

export function AdminDashboardClient({ adminEmail }: { adminEmail: string }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [requests, setRequests] = useState<ProRequest[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [ops, setOps] = useState<OperationsData | null>(null);

  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState<"all" | "free" | "pro">("all");
  const [selectedRequest, setSelectedRequest] = useState<ProRequest | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantUserId, setGrantUserId] = useState("");

  const fetchAll = useCallback(async () => {
    try {
      const [sRes, rRes, uRes, bRes, oRes] = await Promise.all([
        fetch("/api/admin/stats"),
        fetch("/api/admin/pro-requests"),
        fetch("/api/admin/users?limit=100"),
        fetch("/api/admin/businesses?limit=100"),
        fetch("/api/admin/operations"),
      ]);
      const [sData, rData, uData, bData, oData] = await Promise.all([
        sRes.ok ? sRes.json() : null,
        rRes.ok ? rRes.json() : null,
        uRes.ok ? uRes.json() : null,
        bRes.ok ? bRes.json() : null,
        oRes.ok ? oRes.json() : null,
      ]);
      if (sData) setStats(sData);
      if (rData?.requests) setRequests(rData.requests);
      if (uData?.users) setUsers(uData.users);
      if (bData?.businesses) setBusinesses(bData.businesses);
      if (oData) setOps(oData);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  async function refresh() {
    setRefreshing(true);
    await fetchAll();
  }

  async function handleProDecision(requestId: string, action: "approve" | "reject" | "revoke", note = "") {
    setBusyId(requestId);
    try {
      const res = await fetch("/api/admin/pro-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId, action, adminNote: note }),
      });
      if (!res.ok) {
        toast.add({ type: "error", title: "Could not update request" });
        return;
      }
      toast.add({ type: "success", title: action === "approve" ? "Pro access approved" : action === "revoke" ? "Pro access revoked" : "Request rejected" });
      setSelectedRequest(null);
      setAdminNote("");
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleUserPlan(userId: number, plan: "free" | "pro") {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId, plan }),
    });
    if (res.ok) {
      toast.add({ type: "success", title: `Updated plan to ${plan.toUpperCase()}` });
      await refresh();
    }
  }

  async function handleDeleteUser(userId: number, email: string) {
    if (!confirm(`Delete ${email}? This removes all their businesses, leads, and runs.`)) return;
    const res = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      toast.add({ type: "success", title: `Deleted ${email}` });
      await refresh();
    }
  }

  async function handleDeleteBusiness(businessId: string, name: string) {
    if (!confirm(`Delete workspace "${name}" and its leads/runs?`)) return;
    const res = await fetch("/api/admin/businesses", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ businessId }),
    });
    if (res.ok) {
      toast.add({ type: "success", title: `Deleted ${name}` });
      await refresh();
    }
  }

  async function runOpAction(payload: { type: "stop_run"; runId: string } | { type: "toggle_schedule"; scheduleId: string; enabled: boolean } | { type: "stop_computer"; id: number }) {
    const res = await fetch("/api/admin/operations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      toast.add({ type: "success", title: "Action applied" });
      await refresh();
    } else {
      toast.add({ type: "error", title: "Action failed" });
    }
  }

  const needle = search.trim().toLowerCase();
  const filteredUsers = useMemo(
    () =>
      users.filter((u) => {
        if (planFilter !== "all" && u.plan !== planFilter) return false;
        if (!needle) return true;
        return u.email.toLowerCase().includes(needle) || (u.name?.toLowerCase().includes(needle) ?? false);
      }),
    [users, planFilter, needle]
  );

  const filteredBusinesses = useMemo(
    () =>
      businesses.filter((b) => {
        if (!needle) return true;
        return (
          b.name.toLowerCase().includes(needle) ||
          b.website.toLowerCase().includes(needle) ||
          (b.owner?.email.toLowerCase().includes(needle) ?? false)
        );
      }),
    [businesses, needle]
  );

  const freeUsers = users.filter((u) => u.plan === "free");

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  const byokPct = ops?.costGuardrails.totalUsers
    ? Math.round((ops.costGuardrails.byokUsers / ops.costGuardrails.totalUsers) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Admin Control Center</h1>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck data-icon="inline-start" />
              {adminEmail}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Manage Pro approvals, user quotas, workspaces, live runs, schedules, and system guardrails.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={refreshing} onClick={refresh}>
            <RefreshCw data-icon="inline-start" className={refreshing ? "animate-spin" : undefined} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setGrantUserId(freeUsers[0] ? String(freeUsers[0].id) : "");
              setGrantOpen(true);
            }}
          >
            <Crown data-icon="inline-start" />
            Grant Pro
          </Button>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pro Requests</CardDescription>
            <CardTitle className="text-2xl">{stats?.proRequests.pending ?? 0} pending</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {stats?.proRequests.approved ?? 0} approved · {stats?.proRequests.rejected ?? 0} rejected
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Accounts & Plans</CardDescription>
            <CardTitle className="text-2xl">{stats?.users.total ?? 0} users</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {stats?.users.pro ?? 0} Pro · {stats?.users.free ?? 0} Free · {stats?.businesses.total ?? 0} businesses
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Runs & Lead Output</CardDescription>
            <CardTitle className="text-2xl">{stats?.runs.today ?? 0} runs today</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {stats?.runs.successRate ?? "0"}% success · {stats?.leads.total ?? 0} total leads
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Errors & Guardrails</CardDescription>
            <CardTitle className="text-2xl">{ops?.errors.length ?? 0} errors</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {ops?.costGuardrails.runningComputers ?? 0} active computers · {ops?.costGuardrails.byokUsers ?? 0} BYOK users
          </CardContent>
        </Card>
      </div>

      {/* Main Navigation Tabs */}
      <Tabs defaultValue="requests" className="flex flex-col gap-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="requests">
            <Crown />
            Pro Requests ({requests.filter((r) => r.status === "pending").length})
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users />
            Users & Workspaces
          </TabsTrigger>
          <TabsTrigger value="runs">
            <Activity />
            Runs & Schedules
          </TabsTrigger>
          <TabsTrigger value="guardrails">
            <AlertTriangle />
            Errors & Guardrails ({ops?.errors.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="log">
            <History />
            Action Log & Health
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: PRO REQUESTS */}
        <TabsContent value="requests">
          <Card>
            <CardHeader>
              <CardTitle>Pro Access Requests</CardTitle>
              <CardDescription>Review user applications and approve, reject, or revoke Pro access.</CardDescription>
            </CardHeader>
            <CardContent>
              {requests.length === 0 ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>No Pro requests yet</EmptyTitle>
                    <EmptyDescription>When users request Pro from Plans, their applications will appear here.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Applicant</TableHead>
                      <TableHead>Company</TableHead>
                      <TableHead>Role & Size</TableHead>
                      <TableHead>Use Case</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requests.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <Avatar size="sm">
                              <AvatarFallback>{initials(req.userName, req.userEmail)}</AvatarFallback>
                            </Avatar>
                            <div className="flex flex-col">
                              <span className="font-medium">{req.userName || "—"}</span>
                              <span className="text-xs text-muted-foreground">{req.userEmail}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{req.companyName}</div>
                          {req.companyWebsite && <div className="text-xs text-muted-foreground">{req.companyWebsite}</div>}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {req.role} · {req.teamSize}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{req.useCase}</TableCell>
                        <TableCell>
                          <Badge
                            variant={req.status === "approved" ? "default" : req.status === "rejected" ? "destructive" : "secondary"}
                            className="capitalize"
                          >
                            {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(req.createdAt), "MMM d, yyyy")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            {req.status === "pending" && (
                              <Button
                                size="sm"
                                disabled={busyId === req.id}
                                onClick={() => handleProDecision(req.id, "approve")}
                              >
                                Approve
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedRequest(req);
                                setAdminNote(req.adminNote ?? "");
                              }}
                            >
                              Review
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: USERS & WORKSPACES */}
        <TabsContent value="users" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-64 flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search users or businesses…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(["all", "free", "pro"] as const).map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={planFilter === p ? "default" : "outline"}
                  onClick={() => setPlanFilter(p)}
                  className="capitalize"
                >
                  {p}
                </Button>
              ))}
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Users ({filteredUsers.length})</CardTitle>
              <CardDescription>View plan status, workspace/run counts, or upgrade/downgrade directly.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Workspaces</TableHead>
                    <TableHead>Runs</TableHead>
                    <TableHead>Last Active</TableHead>
                    <TableHead className="text-right">Delete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Avatar size="sm">
                            <AvatarFallback>{initials(u.name, u.email)}</AvatarFallback>
                          </Avatar>
                          <div className="flex flex-col">
                            <span className="font-medium">{u.name || "Unnamed"}</span>
                            <span className="text-xs text-muted-foreground">{u.email}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">{u.provider}</Badge>
                      </TableCell>
                      <TableCell>
                        <Select value={u.plan} onValueChange={(v) => v && handleUserPlan(u.id, v as "free" | "pro")}>
                          <SelectTrigger className="h-8 w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="free">Free</SelectItem>
                              <SelectItem value="pro">Pro</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>{u.businessesCount}</TableCell>
                      <TableCell>{u.runsCount}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {format(new Date(u.lastSignInAt), "MMM d, HH:mm")}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={u.email.toLowerCase() === adminEmail.toLowerCase()}
                          onClick={() => handleDeleteUser(u.id, u.email)}
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase />
                Workspaces ({filteredBusinesses.length})
              </CardTitle>
              <CardDescription>All onboarded businesses across all users.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Business</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Runs</TableHead>
                    <TableHead>Leads</TableHead>
                    <TableHead className="text-right">Delete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBusinesses.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>
                        <div className="font-medium">{b.name}</div>
                        <div className="text-xs text-muted-foreground">{b.website}</div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{b.owner?.email ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant={b.status === "ready" ? "secondary" : b.status === "failed" ? "destructive" : "outline"} className="capitalize">
                          {b.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{b.runsCount}</TableCell>
                      <TableCell>{b.leadsCount}</TableCell>
                      <TableCell className="text-right">
                        <Button size="icon-sm" variant="ghost" onClick={() => handleDeleteBusiness(b.id, b.name)}>
                          <Trash2 />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: RUNS & SCHEDULES */}
        <TabsContent value="runs" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Live & Recent Lead Runs</CardTitle>
              <CardDescription>Monitor running or queued searches and force-stop stuck runs.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Business</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Leads</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead className="text-right">Control</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(ops?.runs ?? []).slice(0, 25).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.businessName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.userEmail}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">{r.mode} · {r.trigger}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={r.status === "succeeded" ? "default" : r.status === "failed" ? "destructive" : "secondary"}
                          className="capitalize"
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{r.leadsFound}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {format(new Date(r.createdAt), "MMM d, HH:mm")}
                      </TableCell>
                      <TableCell className="text-right">
                        {(r.status === "running" || r.status === "queued") && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => runOpAction({ type: "stop_run", runId: r.id })}
                          >
                            <Square data-icon="inline-start" />
                            Force Stop
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock />
                Automated Schedules ({ops?.schedules.length ?? 0})
              </CardTitle>
              <CardDescription>Pause or resume any user&apos;s scheduled search.</CardDescription>
            </CardHeader>
            <CardContent>
              {(ops?.schedules.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No schedules configured yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Business</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Frequency</TableHead>
                      <TableHead>Last Status</TableHead>
                      <TableHead className="text-right">Enabled</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(ops?.schedules ?? []).map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.businessName}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{s.userEmail}</TableCell>
                        <TableCell className="text-xs capitalize">
                          {s.frequency} · {s.timeOfDay} ({s.timezone})
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">{s.lastStatus ?? "none"}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Switch
                            checked={s.enabled}
                            onCheckedChange={(checked) =>
                              runOpAction({ type: "toggle_schedule", scheduleId: s.id, enabled: checked })
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: ERRORS & GUARDRAILS */}
        <TabsContent value="guardrails" className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>AI Key & Cost Guardrails</CardTitle>
                <CardDescription>Share of users bringing their own AI key vs. platform keys.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-sm">
                  <span>BYOK AI Users</span>
                  <span className="font-medium">
                    {ops?.costGuardrails.byokUsers ?? 0} / {ops?.costGuardrails.totalUsers ?? 0} ({byokPct}%)
                  </span>
                </div>
                <Progress value={byokPct} />
                <p className="text-xs text-muted-foreground">
                  {ops?.costGuardrails.platformKeyUsers ?? 0} users currently fall back to platform Gemini/Cerebras keys.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Monitor />
                  Cloud Computers ({ops?.computers.length ?? 0})
                </CardTitle>
                <CardDescription>Stop active or stalled remote Chrome sessions.</CardDescription>
              </CardHeader>
              <CardContent>
                {(ops?.computers.length ?? 0) === 0 ? (
                  <p className="text-sm text-muted-foreground">No Cloud Computers provisioned.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {(ops?.computers ?? []).map((c) => (
                      <div key={c.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                        <div className="flex flex-col">
                          <span className="font-medium">{c.userEmail}</span>
                          <span className="text-xs text-muted-foreground">{c.computerId}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={c.status === "running" ? "default" : "secondary"} className="capitalize">
                            {c.status}
                          </Badge>
                          {c.status === "running" && (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => runOpAction({ type: "stop_computer", id: c.id })}
                            >
                              Stop
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Error & Failure Feed</CardTitle>
              <CardDescription>Recent failed lead runs, business scans, and scheduled sweeps.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(ops?.errors.length ?? 0) === 0 ? (
                <Alert>
                  <CheckCircle2 />
                  <AlertTitle>No recent errors</AlertTitle>
                  <AlertDescription>All recent runs, scans, and schedules completed cleanly.</AlertDescription>
                </Alert>
              ) : (
                (ops?.errors ?? []).map((err) => (
                  <Alert key={err.id} variant="destructive">
                    <AlertTriangle />
                    <AlertTitle className="flex items-center justify-between gap-2">
                      <span>{err.kind}: {err.title}</span>
                      <span className="text-xs font-normal">{format(new Date(err.at), "MMM d, HH:mm")}</span>
                    </AlertTitle>
                    <AlertDescription>
                      {err.message} ({err.userEmail})
                    </AlertDescription>
                  </Alert>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: ACTION LOG & HEALTH */}
        <TabsContent value="log" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Admin Action Log</CardTitle>
              <CardDescription>Recent approvals, rejections, stopped runs, and schedule pauses.</CardDescription>
            </CardHeader>
            <CardContent>
              {(ops?.actionLog.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No admin actions recorded yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {(ops?.actionLog ?? []).map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium text-foreground">{entry.action}</span>
                        <span className="text-muted-foreground">{entry.target}</span>
                      </div>
                      <span className="shrink-0 text-muted-foreground">
                        {format(new Date(entry.at), "MMM d, HH:mm")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Platform Health & Leads Breakdown</CardTitle>
              <CardDescription>Lead distribution, alerts, and outreach telemetry.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <span className="text-xs text-muted-foreground">Hot Leads (80+)</span>
                  <p className="text-xl font-semibold">{stats?.leads.hot ?? 0}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <span className="text-xs text-muted-foreground">With Email</span>
                  <p className="text-xl font-semibold">{stats?.leads.withEmail ?? 0}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <span className="text-xs text-muted-foreground">Active Alerts</span>
                  <p className="text-xl font-semibold">{stats?.alerts.enabled ?? 0}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <span className="text-xs text-muted-foreground">Outreach Queue</span>
                  <p className="text-xl font-semibold">{stats?.outreach.pending ?? 0} pending</p>
                </div>
              </div>
              <Separator />
              <div className="flex flex-col gap-2">
                {Object.entries(stats?.leads.byPlatform ?? {}).map(([platform, total]) => (
                  <div key={platform} className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span className="capitalize font-medium">{platform}</span>
                      <span className="text-muted-foreground">{total}</span>
                    </div>
                    <Progress value={stats?.leads.total ? Math.round((total / stats.leads.total) * 100) : 0} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Review Pro Request Dialog */}
      <Dialog open={!!selectedRequest} onOpenChange={(o) => !o && setSelectedRequest(null)}>
        {selectedRequest && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{selectedRequest.companyName}</DialogTitle>
              <DialogDescription>
                {selectedRequest.userName || selectedRequest.userEmail} · {selectedRequest.userEmail}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-xs">
                <div><span className="text-muted-foreground">Role:</span> {selectedRequest.role}</div>
                <div><span className="text-muted-foreground">Team:</span> {selectedRequest.teamSize}</div>
                {selectedRequest.companyWebsite && (
                  <div className="col-span-2"><span className="text-muted-foreground">Website:</span> {selectedRequest.companyWebsite}</div>
                )}
              </div>
              <p className="rounded-lg border p-3 text-xs leading-relaxed">{selectedRequest.useCase}</p>
              <Textarea
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Optional admin note…"
              />
            </div>
            <DialogFooter>
              {selectedRequest.status === "approved" ? (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busyId === selectedRequest.id}
                  onClick={() => handleProDecision(selectedRequest.id, "revoke", adminNote)}
                >
                  Revoke Pro
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === selectedRequest.id}
                    onClick={() => handleProDecision(selectedRequest.id, "reject", adminNote)}
                  >
                    <XCircle data-icon="inline-start" />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    disabled={busyId === selectedRequest.id}
                    onClick={() => handleProDecision(selectedRequest.id, "approve", adminNote)}
                  >
                    <CheckCircle2 data-icon="inline-start" />
                    Approve Pro
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Quick Grant Pro Dialog */}
      <Dialog open={grantOpen} onOpenChange={setGrantOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck />
              Grant Pro Access
            </DialogTitle>
            <DialogDescription>Upgrade a Free user directly to Pro.</DialogDescription>
          </DialogHeader>
          {freeUsers.length === 0 ? (
            <p className="text-sm text-muted-foreground">All users are already on Pro.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {(() => {
                const selectedGrantUser = freeUsers.find((u) => String(u.id) === grantUserId);
                const formatUserLabel = (u: { name: string | null; email: string }) =>
                  u.name ? `${u.name} (${u.email})` : u.email;
                return (
                  <Select value={grantUserId} onValueChange={(v) => v && setGrantUserId(v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a user">
                        {selectedGrantUser ? formatUserLabel(selectedGrantUser) : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {freeUsers.map((u) => (
                          <SelectItem key={u.id} value={String(u.id)}>
                            {formatUserLabel(u)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                );
              })()}
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setGrantOpen(false)}>Cancel</Button>
                <Button
                  size="sm"
                  disabled={!grantUserId}
                  onClick={async () => {
                    await handleUserPlan(Number(grantUserId), "pro");
                    setGrantOpen(false);
                  }}
                >
                  Upgrade to Pro
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
