"use client";

import { useEffect, useRef } from "react";
import { changePasswordAction, type PasswordState } from "@/actions/account";
import { Card } from "@/components/elements/Card";
import { FormField, RequiredNote } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { PasswordField } from "@/components/blocks/PasswordField";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { useFormAction } from "@/lib/use-form-action";

export function PasswordForm() {
  const [state, onSubmit, pending] = useFormAction<PasswordState>(changePasswordAction, {});
  const form = useRef<HTMLFormElement>(null);
  // Clear the fields only after a successful change; on an error they stay so the user can fix them.
  useEffect(() => {
    if (state.notice) form.current?.reset();
  }, [state]);
  return (
    <Card as="section" aria-labelledby="h-password" className="flex-[1_1_380px] gap-4">
      <h2 id="h-password" className="t-section m-0">Ganti password</h2>
      <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormField label="Password sekarang">
          <PasswordField name="currentPassword" autoComplete="current-password" required />
        </FormField>
        <FormField label="Password baru" hint="Minimal 10 karakter, jangan yang mudah ditebak.">
          <PasswordField name="newPassword" autoComplete="new-password" minLength={10} required />
        </FormField>
        <FormField label="Ulangi password baru">
          <PasswordField name="confirmPassword" autoComplete="new-password" minLength={10} required />
        </FormField>
        <FormMessage state={state} />
        <div className="flex flex-wrap items-center justify-end gap-3">
          <RequiredNote className="mr-auto" />
          <SubmitButton pending={pending} pendingLabel="Menyimpan…">Simpan password</SubmitButton>
        </div>
      </form>
      <p className="t-caption m-0 text-ink-muted">5 kali salah memasukkan password sekarang menahan percobaan berikutnya selama 15 menit. Setelah diganti, perangkat lain harus masuk lagi.</p>
    </Card>
  );
}
