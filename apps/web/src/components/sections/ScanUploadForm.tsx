"use client";

import { uploadScanAction, type UploadState } from "@/actions/documents";
import { ButtonLink } from "@/components/elements/Button";
import { Input } from "@/components/elements/Input";
import { DefinitionItem } from "@/components/blocks/DefinitionItem";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { DocumentListItem } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useFormAction } from "@/lib/use-form-action";

export function ScanUploadForm({ doc, backHref }: { doc: DocumentListItem; backHref: string }) {
  const [state, onSubmit, pending] = useFormAction<UploadState>(uploadScanAction, {});
  const replacing = doc.version > 0;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-card p-6">
      <input type="hidden" name="id" value={doc.id} />
      <input type="hidden" name="back" value={backHref} />
      <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5">
        <DefinitionItem label="Jenis">{doc.typeLabel}</DefinitionItem>
        <DefinitionItem label="Tanggal">{formatDate(doc.docDate)}</DefinitionItem>
        <DefinitionItem label="Aset">{doc.assetNumber ?? "—"}</DefinitionItem>
        <DefinitionItem label="Untuk">{doc.forName ?? "—"}</DefinitionItem>
      </dl>
      <FormField label="File scan atau foto" hint="PDF atau foto, boleh beberapa halaman sekaligus. Maks. 20 MB per file.">
        <Input name="files" type="file" accept="application/pdf,image/*" multiple required />
      </FormField>
      {replacing ? (
        <p className="t-label m-0 rounded-md bg-page px-4 py-3 text-ink-muted">
          Scan sekarang (versi {doc.version}) tetap disimpan sebagai arsip. File baru menjadi versi {doc.version + 1}.
        </p>
      ) : (
        <p className="t-label m-0 rounded-md bg-page px-4 py-3 text-ink-muted">Setelah diupload, dokumen dan catatan riwayatnya otomatis ditandai lengkap.</p>
      )}
      <FormMessage state={state} />
      {pending && <p role="status" className="t-label m-0 text-ink-muted">Mengupload… jangan tutup halaman ini.</p>}
      <FormFooter>
        <ButtonLink href={backHref} scroll={false}>Batal</ButtonLink>
        <SubmitButton pending={pending} pendingLabel="Mengupload…">Upload</SubmitButton>
      </FormFooter>
    </form>
  );
}
