import { LaptopModelDetailScreen } from "@/screens/LaptopModelDetailScreen";

export const metadata = { title: "Tipe laptop" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <LaptopModelDetailScreen id={(await params).id} />;
}
