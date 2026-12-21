import { KnowledgeDetailScreen } from "@/screens/KnowledgeDetailScreen";

export const metadata = { title: "Panduan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <KnowledgeDetailScreen id={(await params).id} />;
}
