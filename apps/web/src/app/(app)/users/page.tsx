import { UsersScreen, type UsersParams } from "@/screens/UsersScreen";

export const metadata = { title: "Pengguna" };

export default async function Page({ searchParams }: { searchParams: Promise<UsersParams> }) {
  return <UsersScreen params={await searchParams} />;
}
