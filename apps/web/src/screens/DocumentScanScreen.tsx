import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ScanUploadForm } from "@/components/sections/ScanUploadForm";
import { safeBack } from "@/lib/back";
import { api, ApiError, requireCan, type DocumentListItem } from "@/lib/api";

export async function DocumentScanScreen({ id, from }: { id: string; from?: string }) {
  const session = await requireCan("docs.view");
  if (!session.permissions.includes("docs.create")) redirect("/documents");
  const doc = await api<DocumentListItem>(`/documents/${encodeURIComponent(id)}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return null;
    throw e;
  });
  if (!doc) notFound();

  const back = safeBack(from, "/documents");

  return (
    <>
      <PageHeader
        title={doc.version > 0 ? "Ganti scan" : "Upload scan bertanda tangan"}
        subtitle={<span className="t-id text-[13px]">{doc.docNumber}</span>}
        actions={<ButtonLink href={back} scroll={false}>Kembali</ButtonLink>}
      />
      <div className="max-w-[720px]">
        <ScanUploadForm key={doc.id} doc={doc} backHref={back} />
      </div>
    </>
  );
}
