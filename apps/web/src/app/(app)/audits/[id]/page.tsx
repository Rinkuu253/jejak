import { AuditDetailScreen, type AuditDetailParams } from "@/screens/AuditDetailScreen";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<AuditDetailParams> }) {
  const { id } = await params;
  return <AuditDetailScreen id={id} params={await searchParams} />;
}
