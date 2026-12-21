import { TemplateItemFormScreen } from "@/screens/TemplateItemFormScreen";

export const metadata = { title: "Tambah item pemeriksaan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TemplateItemFormScreen templateId={(await params).id} />;
}
