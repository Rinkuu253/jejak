import { KnowledgeScreen, type KnowledgeParams } from "@/screens/KnowledgeScreen";

export default async function Page({ searchParams }: { searchParams: Promise<KnowledgeParams> }) {
  return <KnowledgeScreen params={await searchParams} />;
}
