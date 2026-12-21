import { PlanScreen } from "@/screens/PlanScreen";

export const metadata = { title: "Atur jadwal" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PlanScreen id={(await params).id} />;
}
