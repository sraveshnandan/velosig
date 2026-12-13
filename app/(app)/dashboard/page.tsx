import { AddBusinessDialog } from "@/components/app/add-business-dialog";
import { EmptyState, PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { LeadsTableEmpty } from "@/components/app/leads-table-empty";
import { LeadDashboard } from "@/components/app/lead-dashboard";
import { ProGiftWidget } from "@/components/app/pro-gift-widget";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { getDashboardData } from "@/lib/leads";
import { getPlan, hasRequestedProAccess } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const dbUser = await getDbUser();
  const isPro = dbUser ? getPlan(dbUser) === "pro" : false;
  const hasRequestedPro = dbUser && !isPro ? await hasRequestedProAccess(dbUser.id) : false;
  const { businesses, activeId } = dbUser ? await getBusinessSwitcherData(dbUser.id) : { businesses: [], activeId: null };
  const active = businesses.find((b) => b.id === activeId);

  if (active) {
    const data = await getDashboardData(active.id);
    return (
      <>
        <LeadDashboard key={active.id} business={{ id: active.id, name: active.name }} initial={data} />
        <ProGiftWidget inline signedIn={Boolean(dbUser)} isPro={isPro} hasRequestedPro={hasRequestedPro} />
      </>
    );
  }

  // No business yet: the original placeholder layout with the Add business dialog.
  return (
    <PageShell>
      <PageHeader title="Dashboard" description="Overview of what your agent has found.">
        <AddBusinessDialog />
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {["Leads found", "Hot leads", "Emails found", "Contacted"].map((label) => (
          <div key={label} className="app-panel p-5">
            <div className="text-xs font-medium text-muted-foreground">{label}</div>
            <div className="mt-2 text-2xl font-medium tracking-[-0.03em] text-foreground/40">0</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Leads this week" className="lg:col-span-2">
          <EmptyState message="No activity yet." className="min-h-56" />
        </Section>
        <Section title="Lead sources">
          <EmptyState message="No sources yet." className="min-h-56" />
        </Section>
      </div>

      <Section title="Recent leads">
        <LeadsTableEmpty />
      </Section>
      <ProGiftWidget inline signedIn={Boolean(dbUser)} isPro={isPro} hasRequestedPro={hasRequestedPro} />
    </PageShell>
  );
}
