import { LaptopModelsScreen } from "@/screens/LaptopModelsScreen";

export const metadata = { title: "Merek & tipe laptop" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <LaptopModelsScreen params={await searchParams} />;
}
