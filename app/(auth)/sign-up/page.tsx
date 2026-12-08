import { AuthScreen } from "@/components/app/auth-screen";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <AuthScreen mode="sign-up" initialError={error} />;
}
