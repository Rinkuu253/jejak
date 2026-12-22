import Link from "@/components/elements/Link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/blocks/PageHeader";
import { StatusChip } from "@/components/blocks/StatusChip";
import { ButtonLink } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { EmployeeForm } from "@/components/sections/EmployeeForm";
import { api, ApiError, getUnits, requireCan, selectedUnit, type EmployeeDetail, type EmployeeOptions } from "@/lib/api";

const ROW = "flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle py-3";

/** One page for both "Karyawan" (id given: what they hold, and the form) and "Tambah karyawan" (no id). */
export async function EmployeeDetailScreen({ id }: { id?: string }) {
  const session = await requireCan(id ? "employees.view" : "employees.create");
  const can = (p: string) => session.permissions.includes(p);
  const [detail, options, units, selected] = await Promise.all([
    id
      ? api<EmployeeDetail>(`/employees/${encodeURIComponent(id)}`).catch((e) => {
          if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return notFound();
          throw e;
        })
      : undefined,
    can("employees.view") ? api<EmployeeOptions>("/employees/options") : { departments: [], employees: [] },
    getUnits(),
    selectedUnit(),
  ]);
  const choices = session.unitId ? units.filter((u) => u.id === session.unitId) : units;
  const row = detail?.employee;
  // Someone of another unit who holds an asset here: visible, not editable.
  const own = !row || !session.unitId || row.unitId === session.unitId;

  return (
    <>
      <PageHeader
        title={row ? row.fullName : "Tambah karyawan"}
        subtitle={row ? [row.jobTitle, row.department, row.unitCode].filter(Boolean).join(" · ") : "Tidak perlu akun Jejak."}
        actions={<ButtonLink href="/employees">Kembali ke daftar</ButtonLink>}
      />
      {detail && row && (
        <div className="flex flex-wrap items-start gap-5">
          {can("assets.view") && (
            <Card as="section" aria-labelledby="h-assets" className="flex-[1_1_360px]">
              <h2 id="h-assets" className="t-section m-0">Aset ({detail.assets.length})</h2>
              {detail.assets.length === 0 && <p className="m-0 text-ink-muted">Tidak memegang aset.</p>}
              <div>
                {detail.assets.map((a) => (
                  <div key={a.id} className={ROW}>
                    <span>
                      <Link href={`/assets/${encodeURIComponent(a.assetNumber)}`}>{a.assetNumber}</Link>
                      <span className="block t-caption text-ink-muted">{[a.model, a.hostname].filter(Boolean).join(" · ")}</span>
                    </span>
                    <StatusChip status={a.status} />
                  </div>
                ))}
              </div>
            </Card>
          )}
          {can("email.view") && (
            <Card as="section" aria-labelledby="h-emails" className="flex-[1_1_360px]">
              <h2 id="h-emails" className="t-section m-0">Email ({detail.emails.length})</h2>
              {detail.emails.length === 0 && <p className="m-0 text-ink-muted">Belum ada email yang dicatat.</p>}
              <div>
                {detail.emails.map((m) => (
                  <div key={m.id} className={ROW}>
                    <span>
                      <Link href={`/emails/${m.id}`}>{m.address}</Link>
                      {m.kind === "shared" && <span className="block t-caption text-ink-muted">Penanggung jawab</span>}
                    </span>
                    <Chip tone={m.isActive ? "success" : "neutral"}>{m.isActive ? "Aktif" : "Nonaktif"}</Chip>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {can("licenses.view") && (
            <Card as="section" aria-labelledby="h-licenses" className="flex-[1_1_360px]">
              <h2 id="h-licenses" className="t-section m-0">Lisensi ({detail.licenses.length})</h2>
              {detail.licenses.length === 0 && <p className="m-0 text-ink-muted">Tidak memakai lisensi yang dicatat.</p>}
              <div>
                {detail.licenses.map((l) => (
                  <div key={`${l.id}:${l.via}`} className={ROW}>
                    <Link href={`/licenses/${l.id}`}>{l.name}</Link>
                    <span className="t-caption text-ink-muted">{l.via ? `lewat ${l.via}` : "Langsung ke orangnya"}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
      <EmployeeForm
        key={row?.id ?? "new"}
        row={row}
        options={options}
        units={own ? choices : units}
        defaultUnitId={row?.unitId ?? session.unitId ?? (choices.some((u) => u.id === selected) ? selected! : session.homeUnitId)}
        canEdit={own && (row ? can("employees.update") : true)}
        canDelete={own && can("employees.delete")}
      />
    </>
  );
}
