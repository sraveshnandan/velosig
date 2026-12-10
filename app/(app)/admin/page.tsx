import { redirect } from "next/navigation";
import { getDbUser } from "@/lib/businesses";
import { isAdminEmail } from "@/lib/admin";
import { AdminDashboardClient } from "@/components/app/admin-dashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getDbUser();
  if (!user) redirect("/sign-in");
  if (!isAdminEmail(user.email)) redirect("/dashboard");

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6">
      <AdminDashboardClient adminEmail={user.email} />
    </div>
  );
}
