import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AssistantView } from "@/components/app/assistant-view";
import { getDbUser } from "@/lib/businesses";
import { listConversationsAction } from "@/app/actions/assistant";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  await cookies();
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  const { conversations } = await listConversationsAction();

  return (
    // Full-bleed: fills the whole content area (below the mobile header), like a chat app.
    <div className="h-[calc(100dvh-3.75rem)] bg-secondary/40 p-2 md:h-dvh md:p-3">
      <AssistantView initialConversations={conversations} userName={user.name || user.email} />
    </div>
  );
}
