import { UnitDetailScreen } from "@/screens/UnitDetailScreen";

export const metadata = { title: "Unit" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <UnitDetailScreen id={(await params).id} />;
}
