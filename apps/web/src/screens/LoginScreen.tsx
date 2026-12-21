import { cookies } from "next/headers";
import { ThemeToggle } from "@/components/blocks/ThemeToggle";
import { LoginStage } from "@/components/sections/LoginStage";
import { THEME_COOKIE } from "@/lib/cookies";

export async function LoginScreen() {
  const theme = (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <LoginStage>
      <ThemeToggle initial={theme} className="absolute top-7 right-7 border-line" />
    </LoginStage>
  );
}
