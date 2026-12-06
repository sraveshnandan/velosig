import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { TasksView } from "@/components/app/tasks-view";
import { getDbUser } from "@/lib/businesses";
import { listAgentTasksAction } from "@/app/actions/agent-tasks";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  await cookies();
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  const { tasks } = await listAgentTasksAction();

  return (
    <PageShell>
      <PageHeader title="Agent tasks" description="Background jobs the assistant is running for you." />
      <Section>
        <div className="p-4 md:p-6">
          <TasksView initialTasks={tasks} />
        </div>
      </Section>
    </PageShell>
  );
}
