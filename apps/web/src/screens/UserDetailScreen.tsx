import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { UserForm } from "@/components/sections/UserForm";
import { UserStatusChip } from "@/components/sections/UsersTable";
import { api, ApiError, getUnits, requireCan, type EmployeeOptions, type ManagedUser, type RoleOption } from "@/lib/api";

/** One page for both "Ubah pengguna" (id given) and "Tambah pengguna" (no id). */
export async function UserDetailScreen({ id }: { id?: string }) {
  const session = await requireCan("users.view");
  const can = (p: string) => session.permissions.includes(p);
  if (!id && !can("users.create")) redirect("/users");

  const [roles, units, options, user] = await Promise.all([
    api<RoleOption[]>("/master/role-options"),
    getUnits(),
    can("employees.view") ? api<EmployeeOptions>("/employees/options") : null,
    id
      ? api<ManagedUser>(`/master/users/${encodeURIComponent(id)}`).catch((e) => {
          if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return null;
          throw e;
        })
      : Promise.resolve(null),
  ]);
  if (id && !user) notFound();

  return (
    <>
      <PageHeader
        title={user ? user.fullName : "Tambah pengguna"}
        subtitle={user ? `${user.username} · ${user.roleName} · ${user.unitName}` : "Akun untuk masuk ke aplikasi. Setiap pengguna punya satu role dan satu unit."}
        badge={user && <UserStatusChip user={user} />}
        actions={<ButtonLink href="/users" scroll={false}>Kembali ke daftar</ButtonLink>}
      />
      <UserForm
        key={user?.id ?? "new"}
        user={user ?? undefined}
        departments={options?.departments ?? []}
        roles={roles}
        units={units}
        canEdit={user ? can("users.update") : can("users.create")}
        canDelete={can("users.delete")}
        isSelf={user?.id === session.userId}
      />
    </>
  );
}
