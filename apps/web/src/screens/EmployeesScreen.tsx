import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireWith, selectedUnit, type EmployeeRow, type Page } from "@/lib/api";

export interface EmployeesParams { q?: string; status?: string; department?: string; page?: string; pageSize?: string }

const Sub = ({ children }: { children: ReactNode }) => <span className="block t-caption text-ink-muted">{children}</span>;

export async function EmployeesScreen({ params }: { params: EmployeesParams }) {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 10;
  const { q, status, department } = params;
  const [session, { items, total, departments }] = await requireWith("employees.view", async () =>
    api<Page<EmployeeRow> & { departments: string[] }>("/employees", {
      unitId: await selectedUnit(), q, status, department, page, pageSize,
    }),
  );

  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, department, pageSize: params.pageSize })) if (v) qs.set(k, v);
    if (p > 1) qs.set("page", String(p));
    return `/employees${qs.size ? `?${qs}` : ""}`;
  };
  const add = session.permissions.includes("employees.create") && <ButtonLink variant="primary" href="/employees/new"><Icon name="plus" />Tambah karyawan</ButtonLink>;

  return (
    <>
      <PageHeader title="Karyawan" subtitle="Orang yang memegang aset dan email. Nama baru yang diketik di form aset atau email otomatis masuk ke sini." actions={add} />
      <FilterForm
        basePath="/employees"
        fields={[
          { kind: "search", name: "q", label: "Cari", placeholder: "Nama, NIK, departemen, atau jabatan…", flex: "flex-[1_1_320px]" },
          { kind: "select", name: "department", label: "Departemen", all: "Semua departemen", options: departments.map((d) => ({ value: d, label: d })), flex: "flex-[0_1_220px]" },
          { kind: "select", name: "status", label: "Status", all: "Semua status", options: [{ value: "active", label: "Aktif" }, { value: "inactive", label: "Nonaktif" }, { value: "holding", label: "Nonaktif, perlu ditarik" }], flex: "flex-[0_1_220px]" },
        ]}
        values={{ q, status, department }}
        hidden={params.pageSize ? { pageSize: params.pageSize } : undefined}
      />
      {total === 0 ? (
        q || status || department ? (
          <EmptyState title={status === "holding" ? "Tidak ada yang perlu ditarik" : "Tidak ada karyawan yang cocok"}>
            {status === "holding" ? "Semua karyawan nonaktif sudah tidak memegang aset atau email aktif." : "Coba kata lain atau longgarkan filternya."}
          </EmptyState>
        ) : (
          <EmptyState title="Belum ada karyawan">Terisi sendiri begitu ada nama pemakai yang dicatat, atau tambahkan satu per satu.</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[14px] leading-5 text-ink">
              <thead>
                <tr>{["Nama", "Departemen", "Unit", "Aset", "Email", "Status"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="group">
                    <td className={TD}>
                      <Link href={`/employees/${r.id}`} className="t-strong">{r.fullName}</Link>
                      {r.employeeNo && <Sub>NIK {r.employeeNo}</Sub>}
                    </td>
                    <td className={TD}>{r.department ?? "—"}{r.jobTitle && <Sub>{r.jobTitle}</Sub>}</td>
                    <td className={`${TD} whitespace-nowrap`}>{r.unitCode}</td>
                    <td className={TD}>{r.assetCount || "—"}</td>
                    <td className={TD}>{r.emailCount || "—"}</td>
                    <td className={TD}><Chip tone={r.isActive ? "success" : r.assetCount + r.emailCount ? "warning" : "neutral"}>{r.isActive ? "Aktif" : "Nonaktif"}</Chip></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} noun="karyawan" href={href} />
        </div>
      )}
    </>
  );
}
