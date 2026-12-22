import { EmployeeDetailScreen } from "@/screens/EmployeeDetailScreen";

export const metadata = { title: "Karyawan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EmployeeDetailScreen id={(await params).id} />;
}
