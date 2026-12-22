import { DocumentScanScreen } from "@/screens/DocumentScanScreen";

export const metadata = { title: "Upload scan" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  return <DocumentScanScreen id={(await params).id} from={(await searchParams).from} />;
}
