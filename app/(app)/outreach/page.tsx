import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { OutreachView } from "@/components/app/outreach-view";
import { getDbUser } from "@/lib/businesses";
import { listOutreachAction } from "@/app/actions/x-outreach";

export const dynamic = "force-dynamic";

export default async function OutreachPage() {
  await cookies();
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  const { items } = await listOutreachAction();

  return (
    <PageShell>
      <PageHeader title="X outreach" description="Personalized DMs, drafted for you and sent only after you approve." />
      <Section>
        <div className="p-4 md:p-6">
          <OutreachView initialItems={items} />
        </div>
      </Section>
    </PageShell>
  );
}
