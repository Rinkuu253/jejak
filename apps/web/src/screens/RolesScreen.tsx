import { ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { PageHeader } from "@/components/blocks/PageHeader";
import { RoleEditor } from "@/components/sections/RoleEditor";
import { RoleList } from "@/components/sections/RoleList";
import { api, requireCan, type PermissionCatalog, type Role } from "@/lib/api";

export async function RolesScreen({ params }: { params: { sel?: string; new?: string } }) {
  const session = await requireCan("roles.view");
  const [roles, catalog] = await Promise.all([api<Role[]>("/master/roles"), api<PermissionCatalog>("/master/permission-catalog")]);
  const can = (p: string) => session.permissions.includes(p);
  const creating = params.new === "1" && can("roles.create");
  const selected = creating ? undefined : roles.find((r) => r.id === params.sel) ?? roles[0];

  return (
    <>
      <PageHeader
        title="Role & hak akses"
        subtitle="Atur menu yang bisa dibuka dan apa saja yang boleh dilakukan oleh setiap role."
        actions={can("roles.create") && <ButtonLink variant="primary" href="/roles?new=1"><Icon name="plus" />Tambah role</ButtonLink>}
      />
      <div className="flex flex-wrap items-start gap-5">
        <RoleList roles={roles} selectedId={selected?.id} />
        {(selected || creating) && (
          <RoleEditor
            key={selected?.id ?? "new"}
            role={selected}
            catalog={catalog}
            canEdit={!session.unitId && (selected ? can("roles.update") : can("roles.create"))}
            canDelete={can("roles.delete")}
            isOwnRole={selected?.id === session.roleId}
          />
        )}
      </div>
    </>
  );
}
