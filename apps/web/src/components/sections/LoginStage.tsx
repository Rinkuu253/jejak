"use client";

import { useCallback, useRef } from "react";
import { LoginForm } from "@/components/sections/LoginForm";
import { LoginHero, type LoginHeroHandle } from "@/components/sections/LoginHero";

/** Hero tiles react to what happens in the form: typing, password focus, a wrong password, success. */
export function LoginStage({ children }: { children: React.ReactNode }) {
  const hero = useRef<LoginHeroHandle>(null);
  const onTyping = useCallback(() => hero.current?.typing(), []);
  const onPasswordFocus = useCallback((on: boolean) => hero.current?.passwordFocus(on), []);
  const onFail = useCallback(() => hero.current?.fail(), []);
  const onSuccess = useCallback(() => hero.current?.succeed() ?? Promise.resolve(), []);
  return (
    <div className="flex min-h-screen flex-wrap">
      <LoginHero ref={hero} />
      <section aria-labelledby="h-login" className="relative box-border flex flex-[1_1_480px] flex-col items-center justify-center gap-5 bg-page px-6 pt-24 pb-12">
        {children}
        <LoginForm onTyping={onTyping} onPasswordFocus={onPasswordFocus} onFail={onFail} onSuccess={onSuccess} />
        <p className="m-0 text-[14px] leading-5 text-ink-muted">Jejak · versi 1.0 · Created with SatuInti</p>
      </section>
    </div>
  );
}
