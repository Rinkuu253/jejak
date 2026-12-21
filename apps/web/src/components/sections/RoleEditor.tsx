"use client";

import { useState } from "react";
import { deleteRoleAction, saveRoleAction, type FormState } from "@/actions/master";
import { ButtonLink } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Checkbox, Input } from "@/components/elements/Input";
import { ChoiceCard } from "@/components/blocks/ChoiceCard";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { PermissionCatalog, Role } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

const ACTION_LABEL: Record<string, string> = { view: "Lihat", create: "Tambah", update: "Ubah", delete: "Hapus", export: "Unduh / cetak" };
const TH = "border-b border-line px-4 py-3 text-center text-[12px] leading-4 font-semibold tracking-[0.04em] text-ink-muted uppercase whitespace-nowrap";

interface Props { role?: Role; catalog: PermissionCatalog; canEdit: boolean; canDelete: boolean; isOwnRole: boolean }

export function RoleEditor({ role, catalog, canEdit, canDelete, isOwnRole }: Props) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveRoleAction, {});
  const [perms, setPerms] = useState(() => new Set(role?.permissions ?? ["home.view"]));
  const [scope, setScope] = useState<"own" | "all">(role?.allUnits ? "all" : "own");

  const toggle = (menu: string, action: string) =>
    setPerms((prev) => {
      const next = new Set(prev);
      const key = `${menu}.${action}`;
      if (next.has(key)) {
        next.delete(key);
        // Removing "Lihat" removes everything else on that menu; it can't work without it.
        if (action === "view") for (const a of catalog.actions) next.delete(`${menu}.${a}`);
      } else {
        next.add(key);
        next.add(`${menu}.view`);
      }
      return next;
    });

  return (
    <Card as="section" aria-labelledby="h-role" className="flex-[3_1_640px] gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="h-role" className="t-section m-0">{role ? role.name : "Role baru"}</h2>
        {role && (
          <span className="flex flex-wrap items-center gap-2">
            {role.isSystem && <Chip tone="neutral">Bawaan</Chip>}
            <Chip tone="accent">{role.userCount} pengguna</Chip>
          </span>
        )}
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <fieldset disabled={!canEdit} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
          <input type="hidden" name="id" value={role?.id ?? ""} />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-5 gap-y-4">
            <FormField label="Nama role"><Input name="name" defaultValue={role?.name} required minLength={2} maxLength={40} /></FormField>
            <FormField label="Keterangan"><Input name="description" defaultValue={role?.description ?? ""} /></FormField>
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" disabled={isOwnRole}>
            <legend className="mb-1 p-0 text-[13px] leading-[18px] font-medium">Data yang bisa dilihat</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3" role="radiogroup" aria-label="Data yang bisa dilihat">
              <ChoiceCard radio label="Hanya unit sendiri" description="Pengguna melihat aset dan data unitnya saja." selected={scope === "own"} onSelect={() => setScope("own")} />
              <ChoiceCard radio label="Semua unit" description="Pengguna melihat data semua unit." selected={scope === "all"} onSelect={() => setScope("all")} />
            </div>
          </fieldset>
          {/* Outside the disabled fieldset, otherwise it would not be submitted. */}
          <input type="hidden" name="scope" value={isOwnRole ? "all" : scope} />

          <div className="flex flex-col gap-2">
            <h3 className="t-strong m-0">Menu dan aktivitas</h3>
            <div className="overflow-x-auto rounded-lg border border-line bg-card">
              <table className="w-full min-w-[640px] border-collapse text-[14px] leading-5 text-ink">
                <thead>
                  <tr>
                    <th scope="col" className={`${TH} text-left!`}>Menu</th>
                    {catalog.actions.map((a) => (
                      <th key={a} scope="col" className={TH}>{ACTION_LABEL[a] ?? a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {catalog.menus.map((m) => (
                    <tr key={m.key} className="group">
                      <th scope="row" className="t-strong border-b border-line-subtle px-4 py-1.5 text-left align-middle whitespace-nowrap group-last:border-b-0">
                        {m.label}
                        <span className="t-caption ml-2 font-normal text-ink-muted">{m.group}</span>
                      </th>
                      {catalog.actions.map((a) => {
                        const key = `${m.key}.${a}`;
                        return (
                          <td key={a} className="border-b border-line-subtle px-4 py-1 text-center align-middle group-last:border-b-0">
                            {m.actions.includes(a) ? (
                              <Checkbox
                                name="perm"
                                value={key}
                                label={`${ACTION_LABEL[a]} ${m.label}`}
                                className="justify-center [&>span]:sr-only"
                                checked={perms.has(key)}
                                onChange={() => toggle(m.key, a)}
                              />
                            ) : (
                              <span className="text-ink-muted" aria-label="Tidak berlaku">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <span className="block t-caption text-ink-muted">Menu yang tidak dicentang &ldquo;Lihat&rdquo; tidak akan muncul di sidebar pengguna dengan role ini.</span>
          </div>
        </fieldset>

        <FormMessage state={state} />
        {canEdit && (
          <div className="flex justify-end gap-3">
            <ButtonLink href={role ? `/roles?sel=${role.id}` : "/roles"}>Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{role ? "Simpan perubahan" : "Tambah role"}</SubmitButton>
          </div>
        )}
      </form>

      {role && canDelete && !isOwnRole && !role.isSystem && (
        <div className="border-t border-line-subtle pt-3">
          <DeleteButton action={deleteRoleAction} id={role.id} label="Hapus role" confirmText={`Hapus role ${role.name}?`} />
        </div>
      )}
    </Card>
  );
}
