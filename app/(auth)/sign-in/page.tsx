import { AuthScreen } from "@/components/app/auth-screen";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <AuthScreen mode="sign-in" initialError={error} />;
}
