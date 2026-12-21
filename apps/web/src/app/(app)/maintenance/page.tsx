import { MaintenanceScreen, type MaintenanceParams } from "@/screens/MaintenanceScreen";

export const metadata = { title: "Maintenance" };

export default async function Page({ searchParams }: { searchParams: Promise<MaintenanceParams> }) {
  return <MaintenanceScreen params={await searchParams} />;
}
