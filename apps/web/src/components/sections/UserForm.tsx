"use client";

import { useActionState } from "react";
import { deleteUserAction, resetPasswordAction, saveUserAction, type FormState } from "@/actions/master";
import { Button, ButtonLink } from "@/components/elements/Button";
import { Checkbox, Input, Select } from "@/components/elements/Input";
import { SuggestInput } from "@/components/elements/SuggestInput";
import { CopyButton } from "@/components/blocks/CopyButton";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { isLocked } from "@/components/sections/UsersTable";
import type { ManagedUser, RoleOption } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useFormAction } from "@/lib/use-form-action";

interface Props {
  user?: ManagedUser;
  departments: string[];
  roles: RoleOption[];
  units: { id: string; name: string }[];
  canEdit: boolean;
  canDelete: boolean;
  isSelf: boolean;
}

export function UserForm({ user, departments, roles, units, canEdit, canDelete, isSelf }: Props) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveUserAction, {});
  const [reset, resetAction, resetting] = useActionState<FormState, FormData>(resetPasswordAction, {});
  // A deactivated unit stays selectable on the account that already uses it.
  const unitOptions = user && !units.some((u) => u.id === user.unitId) ? [...units, { id: user.unitId, name: user.unitName }] : units;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-6 border-0 p-0">
          <FormSection title="Akun">
            <FormField label="Nama lengkap"><Input name="fullName" defaultValue={user?.fullName} required /></FormField>
            <FormField label="Username"><Input name="username" defaultValue={user?.username} autoComplete="off" required /></FormField>
            <FormField label="Email" hint="Bisa dipakai untuk masuk selain username.">
              <Input name="email" type="email" defaultValue={user?.email ?? ""} />
            </FormField>
            <FormField label="Departemen" hint="Tampil di samping nama saat jadi pemakai aset.">
              <SuggestInput name="department" options={departments} defaultValue={user?.department ?? ""} placeholder="Cari atau ketik, mis. Finance" />
            </FormField>
            {!user && (
              <FormField label="Password awal" hint="Minimal 10 karakter, jangan yang mudah ditebak. Berikan ke pengguna, lalu minta diganti.">
                <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
              </FormField>
            )}
          </FormSection>

          <FormSection title="Akses">
            <FormField label="Role" hint="Role menentukan menu dan apa saja yang boleh dilakukan.">
              <Select name="roleId" defaultValue={user?.roleId ?? ""} required disabled={isSelf}>
                {!user && <option value="" disabled>Pilih role</option>}
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}{r.allUnits ? " · semua unit" : ""}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Unit" hint="Pengguna hanya melihat data unit ini, kecuali role-nya punya akses semua unit.">
              <Select name="unitId" defaultValue={user?.unitId ?? ""} required disabled={isSelf}>
                {!user && <option value="" disabled>Pilih unit</option>}
                {unitOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
            </FormField>
            <Checkbox name="active" label="Akun aktif (boleh masuk)" defaultChecked={user?.isActive ?? true} disabled={isSelf} />
          </FormSection>
          <input type="hidden" name="id" value={user?.id ?? ""} />
        </fieldset>

        {/* Outside the disabled fieldset, otherwise they would not be submitted. */}
        {isSelf && user && (
          <>
            <input type="hidden" name="roleId" value={user.roleId} />
            <input type="hidden" name="unitId" value={user.unitId} />
            <input type="hidden" name="active" value="on" />
          </>
        )}
        {user && isLocked(user) && (
          <p className="t-label m-0 rounded-md bg-warning-bg px-4 py-3 text-warning-fg">
            Login ditahan sampai {formatDateTime(user.lockedUntil!)} karena terlalu banyak salah password. Sesi yang sudah masuk tetap jalan. &ldquo;Atur ulang password&rdquo; membuka kuncinya.
          </p>
        )}
        <FormMessage state={state} />

        {user && (
          <FormSection title="Keamanan">
            {canEdit && (
              <div className="flex flex-col gap-2">
                <FormMessage state={reset} />
                <Button
                  disabled={resetting}
                  className="self-start"
                  onClick={() => {
                    if (!confirm(`Buat password sementara baru untuk ${user.fullName}? Password lama tidak berlaku lagi.`)) return;
                    const f = new FormData();
                    f.set("id", user.id);
                    resetAction(f);
                  }}
                >
                  {resetting ? "Memproses…" : "Atur ulang password"}
                </Button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1">
              <span className="t-caption text-ink-muted">ID pengguna</span>
              <span className="t-uuid text-ink-muted">{user.id}</span>
              <CopyButton value={user.id} label="Salin kode pengguna" />
            </div>
          </FormSection>
        )}

        {canEdit && (
          <FormFooter>
            <ButtonLink href="/users" scroll={false}>Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{user ? "Simpan perubahan" : "Tambah pengguna"}</SubmitButton>
          </FormFooter>
        )}
      </form>

      {user && canDelete && !isSelf && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton action={deleteUserAction} id={user.id} back="/users" label="Hapus pengguna" confirmText={`Hapus ${user.fullName}? Tindakan ini tidak bisa dibatalkan.`} />
        </div>
      )}
    </div>
  );
}
