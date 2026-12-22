import { PlanScreen } from "@/screens/PlanScreen";

export const metadata = { title: "Atur jadwal" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  return <PlanScreen id={(await params).id} from={(await searchParams).from} />;
}
