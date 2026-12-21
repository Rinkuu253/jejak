import { MaintenanceDetailScreen } from "@/screens/MaintenanceDetailScreen";

export const metadata = { title: "Pengerjaan maintenance" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <MaintenanceDetailScreen id={(await params).id} />;
}
