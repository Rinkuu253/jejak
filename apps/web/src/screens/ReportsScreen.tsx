import { buttonClass } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { EmptyState } from "@/components/blocks/EmptyState";
import { KpiCard } from "@/components/blocks/KpiCard";
import { PageHeader } from "@/components/blocks/PageHeader";
import { TD, TH } from "@/components/sections/AssetTable";
import { api, requireCan, type ReportOverview } from "@/lib/api";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";

export interface ReportsParams { campaign?: string }

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

export async function ReportsScreen({ params }: { params: ReportsParams }) {
  const session = await requireCan("report.view");
  const canExport = session.permissions.includes("report.export");
  const r = await api<ReportOverview>("/reports/overview", { campaignId: params.campaign });
  const c = r.compliance;

  // "Due" = the schedule's window has already closed. Only those can be judged on time or late.
  const due = c.onTime + c.late + c.overdue;
  const onTimeRate = pct(c.onTime, due);
  const agesTotal = r.ages.lt3 + r.ages.mid + r.ages.gt5 + r.ages.unknown;
  const bar = (n: number) => (agesTotal ? Math.max(2, Math.round((n / agesTotal) * 100)) : 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Laporan"
        subtitle="Seberapa rapi perawatan berjalan, dan aset mana yang perlu perhatian."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <form action="/reports" method="get" className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-[14px]">
                <span className="text-ink-muted">Periode</span>
                <select
                  name="campaign"
                  defaultValue={r.selected?.id ?? ""}
                  className="h-[var(--control-height)] rounded-md border border-line-control bg-card px-3 text-[14px] text-ink"
                >
                  <option value="">Semua kampanye</option>
                  {r.campaigns.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={buttonClass({})}>
                Tampilkan
              </button>
            </form>
            {canExport && r.selected && (
              <a href={`/api/reports/pm-schedule?campaignId=${r.selected.id}`} className={buttonClass({ variant: "primary" })}>
                Unduh jadwal (Excel)
              </a>
            )}
          </div>
        }
      />

      {r.campaigns.length === 0 && (
        <EmptyState title="Belum ada jadwal perawatan">Laporan terisi setelah kampanye perawatan dibuat.</EmptyState>
      )}

      {/* 1. Compliance */}
      <section aria-labelledby="h-comp" className="flex flex-col gap-4">
        <h2 id="h-comp" className="t-section m-0">Perawatan berkala</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <KpiCard
            label="Selesai tepat waktu"
            value={onTimeRate === null ? "—" : `${onTimeRate}%`}
            sub={`dari ${formatNumber(due)} jadwal yang sudah lewat batas`}
            color="var(--success-solid)"
          />
          <KpiCard label="Selesai terlambat" value={formatNumber(c.late)} sub="dikerjakan setelah batas" color="var(--warning-solid)" />
          <KpiCard label="Terlewat" value={formatNumber(c.overdue)} sub="belum dikerjakan sampai batas" color="var(--danger-fg)" />
          <KpiCard label="Belum waktunya" value={formatNumber(c.open)} sub="masih dalam periode" />
        </div>
        <Card className="gap-3">
          <div className="flex h-3 overflow-hidden rounded-full bg-line-subtle" role="img" aria-label="Komposisi jadwal">
            <Segment n={c.onTime} total={c.total} color="var(--success-solid)" />
            <Segment n={c.late} total={c.total} color="var(--warning-solid)" />
            <Segment n={c.overdue} total={c.total} color="var(--danger-fg)" />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-ink-muted">
            <Legend color="var(--success-solid)" label={`Tepat waktu ${c.onTime}`} />
            <Legend color="var(--warning-solid)" label={`Terlambat ${c.late}`} />
            <Legend color="var(--danger-fg)" label={`Terlewat ${c.overdue}`} />
            <Legend color="var(--line-subtle)" label={`Belum waktunya ${c.open}`} />
            {c.cancelled > 0 && <span>Dibatalkan {c.cancelled} (tidak dihitung)</span>}
          </div>
        </Card>
      </section>

      {/* 2. Age and refresh */}
      <section aria-labelledby="h-age" className="grid gap-4 lg:grid-cols-[0.9fr_1.5fr]">
        <Card as="section" aria-labelledby="h-age" className="gap-4">
          <h2 id="h-age" className="t-section m-0">Umur aset</h2>
          <p className="m-0 text-[14px] text-ink-muted">
            Dihitung dari tahun pembuatan yang tercatat di data aset. Aset tanpa tahun dicatat terpisah.
          </p>
          <AgeRow label="Kurang dari 3 tahun" n={r.ages.lt3} width={bar(r.ages.lt3)} color="var(--success-solid)" />
          <AgeRow label="3 sampai 5 tahun" n={r.ages.mid} width={bar(r.ages.mid)} color="var(--primary)" />
          <AgeRow label="Lebih dari 5 tahun" n={r.ages.gt5} width={bar(r.ages.gt5)} color="var(--warning-solid)" />
          <AgeRow label="Tahun pembuatan belum diisi" n={r.ages.unknown} width={bar(r.ages.unknown)} color="var(--line-subtle)" />
          {r.refresh.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-line-subtle pt-4">
              <span className="text-[14px] font-semibold">Pertimbangkan peremajaan</span>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[14px]">
                {r.refresh.map((g) => (
                  <li key={g.group ?? "-"} className="flex justify-between gap-3">
                    <span>{g.group ?? "Tanpa kelompok"}</span>
                    <span className="text-ink-muted">{g.count} aset lebih dari 5 tahun</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card flush as="section" aria-labelledby="h-old">
          <div className="px-5 pt-5 pb-3">
            <h2 id="h-old" className="t-section m-0">Aset tertua</h2>
          </div>
          {r.oldest.length === 0 ? (
            <p className="m-0 px-5 pb-5 text-ink-muted">Belum ada aset dengan tahun pembuatan yang tercatat.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-[14px]">
                <thead>
                  <tr>
                    {["Nomor aset", "Model", "Tahun", "Usia", "Pemakai"].map((h) => (
                      <th key={h} scope="col" className={TH}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.oldest.map((a) => (
                    <tr key={a.assetNumber}>
                      <td className={`${TD} font-mono whitespace-nowrap`}>{a.assetNumber}</td>
                      <td className={TD}>{a.model ?? "—"}</td>
                      <td className={`${TD} whitespace-nowrap`}>{a.year}</td>
                      <td className={`${TD} whitespace-nowrap`}>{a.age} tahun</td>
                      <td className={TD}>{a.picName ?? "Stok IT"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      {/* 3. Problems */}
      <section aria-labelledby="h-prob" className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card flush as="section" aria-labelledby="h-prob">
          <div className="flex flex-col gap-1 px-5 pt-5 pb-3">
            <h2 id="h-prob" className="t-section m-0">Aset yang sering bermasalah</h2>
            <span className="text-[13px] text-ink-muted">Diurutkan dari jumlah temuan terbanyak. Ditandai &ldquo;berulang&rdquo; kalau lebih dari satu temuan.</span>
          </div>
          {r.problems.length === 0 ? (
            <p className="m-0 px-5 pb-5 text-ink-muted">Belum ada temuan dari perawatan berkala.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-[14px]">
                <thead>
                  <tr>
                    {["Nomor aset", "Temuan", "Temuan terakhir"].map((h) => (
                      <th key={h} scope="col" className={TH}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.problems.map((p) => (
                    <tr key={p.assetNumber}>
                      <td className={TD}>
                        <span className="font-mono">{p.assetNumber}</span>
                        <span className="block text-[12px] text-ink-muted">{p.model ?? ""}</span>
                      </td>
                      <td className={TD}>
                        <span className="flex items-center gap-2">
                          {p.findings}
                          {p.findings > 1 && <Chip tone="danger">berulang</Chip>}
                        </span>
                      </td>
                      <td className={TD}>
                        {p.lastDescription ?? "—"}
                        {p.lastAt && <span className="block text-[12px] text-ink-muted">{formatDate(p.lastAt)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card as="section" aria-labelledby="h-items" className="gap-4">
          <h2 id="h-items" className="t-section m-0">Item yang paling sering bermasalah</h2>
          {r.items.length === 0 ? (
            <p className="m-0 text-ink-muted">Belum ada item yang ditandai bermasalah.</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {r.items.map((it) => (
                <li key={`${it.group}-${it.label}`} className="flex items-start justify-between gap-3 text-[14px]">
                  <span>
                    <span className="block font-semibold">{it.label}</span>
                    <span className="text-[12px] text-ink-muted">{it.group}</span>
                  </span>
                  <Chip tone="warning">{it.count}×</Chip>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </section>

      <p className="m-0 text-[13px] text-ink-muted">
        Dibuat {formatDateTime(new Date().toISOString())}.
      </p>
    </div>
  );
}

function Segment({ n, total, color }: { n: number; total: number; color: string }) {
  const w = total ? (n / total) * 100 : 0;
  return <div style={{ width: `${w}%`, background: color }} />;
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-block size-2.5 rounded-sm" style={{ background: color }} aria-hidden="true" />
      {label}
    </span>
  );
}

function AgeRow({ label, n, width, color }: { label: string; n: number; width: number; color: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-[14px]">
        <span>{label}</span>
        <span className="font-semibold">{formatNumber(n)} aset</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-line-subtle" aria-hidden="true">
        <div className="h-full" style={{ width: `${width}%`, background: color }} />
      </div>
    </div>
  );
}
