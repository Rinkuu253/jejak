import Link from "@/components/elements/Link";
import { notFound } from "next/navigation";
import { releaseLicenseAction } from "@/actions/master";
import { DefinitionItem } from "@/components/blocks/DefinitionItem";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { LicenseExpiry, LicenseLeft } from "@/components/blocks/LicenseStatus";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ButtonLink } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { AssignLicenseForm } from "@/components/sections/AssignLicenseForm";
import { LicenseForm } from "@/components/sections/LicenseForm";
import { api, ApiError, getUnits, requireCan, selectedUnit, type LicenseAssignment, type LicenseDetail, type LicenseOptions } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { LICENSE_TARGET_LABEL } from "@/lib/labels";

/** One page for both "Detail lisensi" (id given: usage, and the form) and "Tambah lisensi" (no id). */
export async function LicenseDetailScreen({ id }: { id?: string }) {
  const session = await requireCan(id ? "licenses.view" : "licenses.create");
  const can = (p: string) => session.permissions.includes(p);
  const canUpdate = can("licenses.update");
  const path = id && `/licenses/${encodeURIComponent(id)}`;
  const orNotFound = (e: unknown) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return notFound();
    throw e;
  };
  const [detail, options, vendors, units, selected] = await Promise.all([
    path ? api<LicenseDetail>(path).catch(orNotFound) : undefined,
    path && canUpdate ? api<LicenseOptions>(`${path}/options`).catch(orNotFound) : undefined,
    api<string[]>("/licenses/vendors"),
    getUnits(),
    selectedUnit(),
  ]);
  const choices = session.unitId ? units.filter((u) => u.id === session.unitId) : units;
  const row = detail?.license;

  const person = (a: LicenseAssignment) =>
    a.employeeName && (can("employees.view") ? <Link href={`/employees/${a.employeeId}`}>{a.employeeName}</Link> : a.employeeName);
  const what = (a: LicenseAssignment) => {
    if (a.assetNumber) return can("assets.view") ? <Link href={`/assets/${encodeURIComponent(a.assetNumber)}`}>{a.assetNumber}</Link> : a.assetNumber;
    if (a.address) return can("email.view") ? <Link href={`/emails/${a.emailId}`}>{a.address}</Link> : a.address;
    return person(a);
  };

  return (
    <>
      <PageHeader
        title={row ? row.name : "Tambah lisensi"}
        subtitle={row ? [row.vendor, `Dipasang ke ${LICENSE_TARGET_LABEL[row.target].toLowerCase()}`, row.unitCode].filter(Boolean).join(" · ") : "Software atau email berbayar. Pemakainya dipasang setelah lisensi disimpan."}
        actions={<ButtonLink href="/licenses">Kembali ke daftar</ButtonLink>}
      />
      {detail && row && (
        <>
          <Card as="section" aria-label="Ringkasan">
            <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5 md:grid-cols-4">
              <DefinitionItem label="Dibeli">{formatNumber(row.seats)}</DefinitionItem>
              <DefinitionItem label="Terpakai">{formatNumber(row.used)}</DefinitionItem>
              <DefinitionItem label="Sisa"><LicenseLeft license={row} /></DefinitionItem>
              <DefinitionItem label="Habis"><LicenseExpiry license={row} /></DefinitionItem>
            </dl>
          </Card>
          <Card as="section" aria-labelledby="h-seats" className="gap-4">
            <h2 id="h-seats" className="t-section m-0">Terpasang di ({formatNumber(detail.assignments.length)})</h2>
            {options && <AssignLicenseForm key={`${row.used}:${row.target}`} license={row} options={options} />}
            {detail.assignments.length === 0 && <p className="m-0 text-ink-muted">Belum dipasang ke siapa pun.</p>}
            <div>
              {detail.assignments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle py-3">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="t-strong break-all">{what(a)}</span>
                      {a.toRelease && <Chip tone="warning">Perlu ditarik</Chip>}
                    </span>
                    <span className="block t-caption text-ink-muted">
                      {row.target !== "employee" && (person(a) || "Tanpa pemakai")}
                      {[a.hostname, a.department].filter(Boolean).map((t, i) => <span key={t}>{(i > 0 || row.target !== "employee") && " · "}{t}</span>)}
                    </span>
                  </span>
                  {canUpdate && (
                    <DeleteButton
                      action={releaseLicenseAction}
                      id={`${row.id}/${a.id}`}
                      label="Lepas"
                      busy="Melepas…"
                      variant="secondary"
                      confirmText={`Lepas ${row.name} dari ${a.assetNumber ?? a.address ?? a.employeeName}? Ini hanya mengubah catatan di Jejak, lisensinya tetap perlu dicabut di aplikasinya.`}
                    />
                  )}
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
      <LicenseForm
        key={row ? `${row.id}:${row.used > 0}` : "new"}
        row={row}
        vendors={vendors}
        units={choices}
        defaultUnitId={row?.unitId ?? session.unitId ?? (choices.some((u) => u.id === selected) ? selected! : session.homeUnitId)}
        canEdit={row ? canUpdate : true}
        canDelete={can("licenses.delete")}
      />
    </>
  );
}
