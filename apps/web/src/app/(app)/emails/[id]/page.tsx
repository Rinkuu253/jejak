import { EmailDetailScreen } from "@/screens/EmailDetailScreen";

export const metadata = { title: "Ubah email" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EmailDetailScreen id={(await params).id} />;
}
