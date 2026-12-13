/**
 * Export utilities for CRM export (CSV, JSON)
 * Used by dashboard and other pages for 1-click export
 */

// Type definitions for export data
import { externalUrl } from "@/lib/utils";
interface LeadPreview {
  id: string;
  platform: string;
  personName?: string | null;
  username?: string | null;
  role?: string | null;
  company?: string | null;
  reason?: string | null;
  score: number;
  email?: string | null;
  status?: string | null;
  postUrl?: string | null;
  profileUrl?: string | null;
  authorImageUrl?: string | null;
  postImageUrl?: string | null;
}

interface ExportData {
  exportedAt: string;
  pipeline: {
    outreached: number;
    replies: number;
    responseRate: number;
    step2Sent: number;
  };
  stats: {
    leadsFound: number;
    hotLeads: number;
    emailsFound: number;
    contacted: number;
  };
  perDay: { date: string; label: string; leads: number }[];
  perPlatform: { platform: string; count: number; percent: number }[];
  recent: LeadPreview[];
}

// CSV export for leads data
export function exportCsv(data: ExportData) {
  const rows = [
    // Header row
    [
      "ID",
      "Platform",
      "Name",
      "Company",
      "Role",
      "Score",
      "Email",
      "Status",
      "Qualification Reason",
      "Post URL",
      "Profile URL",
      "Author Image URL",
      "Post Image URL",
      "Exported",
    ],
    ...data.recent.map((l) => [
      l.id,
      l.platform,
      l.personName || l.username || "Anonymous",
      l.company || "",
      l.role || "",
      l.score,
      l.email || "",
      l.status || "new",
      l.reason || "",
      externalUrl(l.postUrl) ?? "",
      externalUrl(l.profileUrl) ?? "",
      externalUrl(l.authorImageUrl) ?? "",
      externalUrl(l.postImageUrl) ?? "",
      new Date().toLocaleDateString(),
    ]),
  ];

  const csv = [
    rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n"),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "leads-export.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// JSON export for leads data
export function exportJson(data: ExportData) {
  const exportData = {
    exportedAt: data.exportedAt,
    pipeline: data.pipeline,
    stats: data.stats,
    perDay: data.perDay,
    perPlatform: data.perPlatform,
    recent: data.recent.map((l) => ({
      id: l.id,
      platform: l.platform,
      personName: l.personName,
      username: l.username,
      role: l.role,
      company: l.company,
      reason: l.reason,
      score: l.score,
      email: l.email,
      status: l.status,
      postUrl: externalUrl(l.postUrl),
      profileUrl: externalUrl(l.profileUrl),
      authorImageUrl: externalUrl(l.authorImageUrl),
      postImageUrl: externalUrl(l.postImageUrl),
    })),
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "leads-export.json";
  a.click();
  URL.revokeObjectURL(url);
}