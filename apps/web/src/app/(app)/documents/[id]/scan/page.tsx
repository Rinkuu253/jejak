import { DocumentScanScreen } from "@/screens/DocumentScanScreen";

export const metadata = { title: "Upload scan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DocumentScanScreen id={(await params).id} />;
}
