import { NetworkDetailScreen } from "@/screens/NetworkDetailScreen";

export const metadata = { title: "Ubah MAC" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <NetworkDetailScreen id={(await params).id} />;
}
