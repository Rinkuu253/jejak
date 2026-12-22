import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/blocks/CopyButton";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireWith, selectedUnit, type EmailRow, type Page } from "@/lib/api";

export interface EmailsParams { q?: string; status?: string; kind?: string; department?: string; page?: string; pageSize?: string }

const Sub = ({ children }: { children: ReactNode }) => <span className="block t-caption text-ink-muted">{children}</span>;

export async function EmailsScreen({ params }: { params: EmailsParams }) {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 10;
  const { q, status, kind, department } = params;
  const [session, { items, total, departments }] = await requireWith("email.view", async () =>
    api<Page<EmailRow> & { departments: string[] }>("/emails", {
      unitId: await selectedUnit(), q, status, kind, department, page, pageSize,
    }),
  );
  const can = (p: string) => session.permissions.includes(p);
  const canOpen = can("email.update") || can("email.delete");

  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, kind, department, pageSize: params.pageSize })) if (v) qs.set(k, v);
    if (p > 1) qs.set("page", String(p));
    return `/emails${qs.size ? `?${qs}` : ""}`;
  };
  const add = can("email.create") && <ButtonLink variant="primary" href="/emails/new"><Icon name="plus" />Tambah email</ButtonLink>;

  return (
    <>
      <PageHeader title="Database email" subtitle="Akun email kantor dan siapa pemakainya. Password tidak disimpan di sini." actions={add} />
      <FilterForm
        basePath="/emails"
        fields={[
          { kind: "search", name: "q", label: "Cari", placeholder: "Alamat, pemakai, atau departemen…", flex: "flex-[1_1_320px]" },
          { kind: "select", name: "department", label: "Departemen", all: "Semua departemen", options: departments.map((d) => ({ value: d, label: d })), flex: "flex-[0_1_220px]" },
          { kind: "select", name: "kind", label: "Jenis", all: "Semua jenis", options: [{ value: "personal", label: "Pribadi" }, { value: "shared", label: "Bersama" }], flex: "flex-[0_1_160px]" },
          { kind: "select", name: "status", label: "Status", all: "Semua status", options: [{ value: "active", label: "Aktif" }, { value: "inactive", label: "Nonaktif" }], flex: "flex-[0_1_180px]" },
        ]}
        values={{ q, status, kind, department }}
        hidden={params.pageSize ? { pageSize: params.pageSize } : undefined}
      />
      {total === 0 ? (
        q || status || kind || department ? (
          <EmptyState title="Tidak ada email yang cocok">Coba kata lain atau longgarkan filternya.</EmptyState>
        ) : (
          <EmptyState title="Belum ada email">{can("email.create") ? "Mulai dengan Tambah email." : "Email yang dicatat akan muncul di sini."}</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[14px] leading-5 text-ink">
              <thead>
                <tr>{["Alamat email", "Pemakai", "Departemen", "Unit", "Lisensi", "Status", ...(canOpen ? [""] : [])].map((h) => <th key={h} scope="col" className={TH}>{h || <span className="sr-only">Aksi</span>}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="group">
                    <td className={TD}>
                      <span className="-my-2.5 flex items-center gap-1">
                        <span className="t-strong whitespace-nowrap">{r.address}</span>
                        <CopyButton value={r.address} label={`Salin ${r.address}`} />
                      </span>
                      {r.note && <Sub>{r.note}</Sub>}
                    </td>
                    <td className={TD}>
                      {r.employeeName ? (can("employees.view") ? <Link href={`/employees/${r.employeeId}`}>{r.employeeName}</Link> : r.employeeName) : "—"}
                      {r.kind === "shared" && <Sub>{r.employeeName ? "Penanggung jawab" : "Email bersama"}</Sub>}
                      {r.isActive && r.employeeActive === false && <Chip tone="warning">Karyawan nonaktif</Chip>}
                    </td>
                    <td className={TD}>{r.department ?? "—"}</td>
                    <td className={`${TD} whitespace-nowrap`}>{r.unitCode}</td>
                    <td className={TD}>{r.licenses.join(", ") || "—"}</td>
                    <td className={TD}><Chip tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Aktif" : "Nonaktif"}</Chip></td>
                    {canOpen && <td className={TD}><Link href={`/emails/${r.id}`} aria-label={`Ubah ${r.address}`}>Ubah</Link></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} noun="email" href={href} />
        </div>
      )}
    </>
  );
}
