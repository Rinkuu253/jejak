import { ReportsScreen, type ReportsParams } from "@/screens/ReportsScreen";

export const metadata = { title: "Laporan" };

export default async function Page({ searchParams }: { searchParams: Promise<ReportsParams> }) {
  return <ReportsScreen params={await searchParams} />;
}
