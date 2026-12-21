import { ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { FilterForm, type FilterField } from "@/components/sections/FilterForm";
import { UsersTable } from "@/components/sections/UsersTable";
import { api, getUnits, requireCan, type ManagedUser, type Page, type RoleOption } from "@/lib/api";

export interface UsersParams { q?: string; roleId?: string; unitId?: string; status?: string; page?: string; pageSize?: string }

export async function UsersScreen({ params }: { params: UsersParams }) {
  const session = await requireCan("users.view");
  const list = { q: params.q, roleId: params.roleId, unitId: params.unitId, status: params.status, page: params.page, pageSize: params.pageSize };
  const [users, roles, units] = await Promise.all([
    api<Page<ManagedUser>>("/master/users", list),
    api<RoleOption[]>("/master/role-options"),
    getUnits(),
  ]);

  const can = (p: string) => session.permissions.includes(p);
  const href = (patch: Partial<UsersParams>) => {
    const out = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...list, ...patch })) if (v) out.set(k, v);
    return `/users${out.size ? `?${out}` : ""}`;
  };
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 10));

  const fields: FilterField[] = [
    { kind: "search", name: "q", label: "Cari", placeholder: "Nama, username, atau email…", flex: "flex-[2_1_260px]" },
    { kind: "select", name: "roleId", label: "Role", all: "Semua role", options: roles.map((r) => ({ value: r.id, label: r.name })), flex: "flex-[1_1_160px]" },
    { kind: "select", name: "status", label: "Status", all: "Semua", options: [{ value: "active", label: "Aktif" }, { value: "inactive", label: "Nonaktif" }], flex: "flex-[1_1_140px]" },
  ];
  // Unit-bound admins only ever see their own unit, so the filter would be noise.
  if (!session.unitId) {
    fields.splice(2, 0, { kind: "select", name: "unitId", label: "Unit", all: "Semua unit", options: units.map((u) => ({ value: u.id, label: u.name })), flex: "flex-[1_1_160px]" });
  }

  return (
    <>
      <PageHeader
        title="Pengguna"
        subtitle="Akun untuk masuk ke aplikasi. Setiap pengguna punya satu role dan satu unit."
        actions={can("users.create") && <ButtonLink variant="primary" href="/users/new"><Icon name="plus" />Tambah pengguna</ButtonLink>}
      />
      <FilterForm basePath="/users" values={{ q: params.q, roleId: params.roleId, unitId: params.unitId, status: params.status }} fields={fields} />
      <UsersTable
        users={users.items}
        hrefFor={(id) => `/users/${id}`}
        footer={users.total > 0 && <Pagination page={page} pageSize={pageSize} total={users.total} noun="pengguna" href={(p) => href({ page: String(p) })} />}
      />
    </>
  );
}
