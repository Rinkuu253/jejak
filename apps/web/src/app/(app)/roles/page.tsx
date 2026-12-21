import { RolesScreen } from "@/screens/RolesScreen";

export const metadata = { title: "Role & hak akses" };

export default async function Page({ searchParams }: { searchParams: Promise<{ sel?: string; new?: string }> }) {
  return <RolesScreen params={await searchParams} />;
}
