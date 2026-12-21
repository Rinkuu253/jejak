import { UserDetailScreen } from "@/screens/UserDetailScreen";

export const metadata = { title: "Pengguna" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <UserDetailScreen id={(await params).id} />;
}
