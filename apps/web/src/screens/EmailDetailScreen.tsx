import { notFound } from "next/navigation";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ButtonLink } from "@/components/elements/Button";
import { EmailForm } from "@/components/sections/EmailForm";
import { api, ApiError, getUnits, requireCan, selectedUnit, type EmailRow, type EmployeeOptions } from "@/lib/api";

/** One page for both "Ubah email" (id given) and "Tambah email" (no id). */
export async function EmailDetailScreen({ id }: { id?: string }) {
  const session = await requireCan(id ? "email.view" : "email.create");
  const can = (p: string) => session.permissions.includes(p);
  const [row, options, units, picked] = await Promise.all([
    id
      ? api<EmailRow>(`/emails/${encodeURIComponent(id)}`).catch((e) => {
          if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return notFound();
          throw e;
        })
      : undefined,
    api<EmployeeOptions>("/emails/options"),
    getUnits(),
    selectedUnit(),
  ]);
  const choices = session.unitId ? units.filter((u) => u.id === session.unitId) : units;

  return (
    <>
      <PageHeader
        title={row ? "Ubah email" : "Tambah email"}
        subtitle={row ? row.address : "Akun email kantor milik satu orang atau dipakai bersama."}
        actions={<ButtonLink href="/emails">Kembali ke daftar</ButtonLink>}
      />
      <EmailForm
        key={row?.id ?? "new"}
        row={row}
        options={options}
        units={choices}
        defaultUnitId={row?.unitId ?? session.unitId ?? (choices.some((u) => u.id === picked) ? picked! : session.homeUnitId)}
        canEdit={row ? can("email.update") : true}
        canDelete={can("email.delete")}
      />
    </>
  );
}
