import { EmployeesScreen, type EmployeesParams } from "@/screens/EmployeesScreen";

export const metadata = { title: "Karyawan" };

export default async function Page({ searchParams }: { searchParams: Promise<EmployeesParams> }) {
  return <EmployeesScreen params={await searchParams} />;
}
