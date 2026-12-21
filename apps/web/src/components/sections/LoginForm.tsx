"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { loginAction, type LoginState } from "@/actions/auth";
import { Button } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Checkbox, Input } from "@/components/elements/Input";
import { Icon } from "@/components/elements/Icon";
import { FormField } from "@/components/blocks/FormField";
import { PasswordField } from "@/components/blocks/PasswordField";
import { SubmitButton } from "@/components/blocks/SubmitButton";

interface Props {
  onTyping: () => void;
  onPasswordFocus: (on: boolean) => void;
  onFail: () => void;
  onSuccess: () => Promise<void>;
}

const BIG = "h-[52px] text-[16px] leading-6";

export function LoginForm({ onTyping, onPasswordFocus, onFail, onSuccess }: Props) {
  const router = useRouter();
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const handled = useRef<LoginState | null>(null);

  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (state.error) onFail();
    if (state.name) void onSuccess().then(() => router.replace("/"));
  }, [state, onFail, onSuccess, router]);

  return (
    <Card className="w-full max-w-[524px] gap-0 p-10">
      {state.name ? (
        <div className="flex flex-col items-start gap-4">
          <div className="flex size-[52px] items-center justify-center rounded-full bg-success-bg text-success-solid">
            <Icon name="check" size={26} strokeWidth={2.5} />
          </div>
          <div className="flex flex-col gap-1.5" role="status">
            <h1 className="m-0 text-[32px] leading-10 font-semibold">Berhasil masuk</h1>
            <p className="m-0 text-[16px] leading-6 text-ink-muted">
              Halo, <span className="font-semibold text-ink">{state.name}</span>. Mengarahkan ke data aset unit kamu…
            </p>
          </div>
          <Button onClick={() => router.replace("/")}>Lanjut sekarang</Button>
        </div>
      ) : (
        <form action={action} noValidate className="flex flex-col gap-[22px]">
          <div className="flex flex-col gap-1.5">
            <h1 id="h-login" className="m-0 text-[32px] leading-10 font-semibold">Masuk</h1>
            <p className="m-0 text-[16px] leading-6 text-ink-muted">Gunakan akun yang dibuat oleh admin IT.</p>
          </div>
          <FormField label="Username atau email">
            <Input name="identifier" defaultValue={state.identifier} autoComplete="username" placeholder="mis. dimas.m" autoFocus className={BIG} onChange={onTyping} />
          </FormField>
          <FormField label="Password">
            <PasswordField
              name="password"
              className={BIG}
              aria-invalid={!!state.error}
              aria-describedby="login-error"
              onFocus={() => onPasswordFocus(true)}
              onBlur={() => onPasswordFocus(false)}
            />
            <span id="login-error" role="alert">
              {state.error && (
                <span className="mt-1.5 flex items-start gap-2 text-[14px] leading-5 text-danger-fg">
                  <span className="mt-0.5"><Icon name="alert" /></span>
                  {state.error}
                </span>
              )}
            </span>
          </FormField>
          <Checkbox name="remember" label="Ingat saya di perangkat ini" className="text-[16px]" />
          <SubmitButton block pending={pending} pendingLabel="Memeriksa…" className="h-[52px] text-[16px] font-semibold">
            Masuk
          </SubmitButton>
          <p className="m-0 text-[14px] leading-[22px] text-ink-muted">Lupa password atau akun terkunci? Hubungi admin IT di unit kamu.</p>
        </form>
      )}
    </Card>
  );
}
