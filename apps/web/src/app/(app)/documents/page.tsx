import { DocumentsScreen, type DocumentsParams } from "@/screens/DocumentsScreen";

export const metadata = { title: "Dokumen" };

export default async function Page({ searchParams }: { searchParams: Promise<DocumentsParams> }) {
  return <DocumentsScreen params={await searchParams} />;
}
