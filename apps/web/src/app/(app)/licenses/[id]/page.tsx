import { LicenseDetailScreen } from "@/screens/LicenseDetailScreen";

export const metadata = { title: "Detail lisensi" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <LicenseDetailScreen id={(await params).id} />;
}
