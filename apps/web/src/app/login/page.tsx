import { redirect } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { LoginScreen } from "@/screens/LoginScreen";

export const metadata = { title: "Masuk" };

export default async function Page() {
  // Already signed in → go home.
  const me = await apiFetch("/auth/me").catch(() => null);
  if (me?.ok) redirect("/");
  return <LoginScreen />;
}
