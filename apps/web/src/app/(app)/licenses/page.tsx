import { LicensesScreen, type LicensesParams } from "@/screens/LicensesScreen";

export const metadata = { title: "Lisensi" };

export default async function Page({ searchParams }: { searchParams: Promise<LicensesParams> }) {
  return <LicensesScreen params={await searchParams} />;
}
