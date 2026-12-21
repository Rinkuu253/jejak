import { TemplateFormScreen } from "@/screens/TemplateFormScreen";

export const metadata = { title: "Ubah template checklist" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TemplateFormScreen id={(await params).id} />;
}
