import { TemplateItemFormScreen } from "@/screens/TemplateItemFormScreen";

export const metadata = { title: "Ubah item pemeriksaan" };

export default async function Page({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params;
  return <TemplateItemFormScreen templateId={id} itemId={itemId} />;
}
