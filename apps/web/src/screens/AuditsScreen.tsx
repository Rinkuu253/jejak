import Link from "@/components/elements/Link";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { CreateAuditForm } from "@/components/sections/CreateAuditForm";
import { api, getUnits, requireCan, selectedUnit, type AuditCandidate, type AuditSummary } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

export async function AuditsScreen() {
  const [session, unitId, units] = await Promise.all([requireCan("assets.view"), selectedUnit(), getUnits()]);
  const canEdit = session.permissions.includes("assets.update");
  const [audits, candidates] = await Promise.all([
    api<AuditSummary[]>("/audits", { unitId }),
    canEdit ? api<AuditCandidate[]>("/audits/candidates", { unitId }) : Promise.resolve([]),
  ]);
  // Same rule as the API: the top-bar unit, else the user's home unit.
  const auditUnit = units.find((u) => u.id === (session.unitId ?? unitId ?? session.homeUnitId));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit fisik" subtitle="Cek keberadaan setiap aset di lapangan. Scan label, tandai hasilnya, lalu selesaikan audit." />

      {canEdit && (
        <Card as="section" aria-labelledby="h-new">
          <h2 id="h-new" className="t-section m-0">Mulai audit baru</h2>
          <CreateAuditForm candidates={candidates} unitId={auditUnit?.id ?? session.homeUnitId} unitName={auditUnit?.name ?? "unit kamu"} />
        </Card>
      )}

      {audits.length === 0 ? (
        <EmptyState title="Belum ada audit">
          Audit mencatat aset yang dipilih (atau semua aset di unit) sebagai &ldquo;belum dicek&rdquo;, lalu Anda menandai hasil satu per satu.
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {audits.map((a) => {
            const c = a.counts;
            const done = c.total - c.pending;
            const pct = c.total ? Math.round((done / c.total) * 100) : 0;
            return (
              <li key={a.id}>
                <Link href={`/audits/${a.id}`} scroll={false} className="focus-ring block rounded-lg no-underline">
                  <Card className="gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-semibold text-primary">{a.title}</span>
                        <span className="t-caption text-ink-muted">
                          {[a.location, `mulai ${formatDateTime(a.startedAt)}`].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      {a.finishedAt ? <Chip tone="success">Selesai</Chip> : <Chip tone="info">Berjalan</Chip>}
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-line-subtle" aria-hidden="true">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="t-caption text-ink-muted">
                      {done} dari {c.total} sudah dicek · {c.found} ditemukan · {c.wrongLocation} beda lokasi · {c.missing} tidak ada
                    </span>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
