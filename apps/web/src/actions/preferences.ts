"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { cookieBase, THEME_COOKIE, UNIT_COOKIE } from "@/lib/cookies";

const YEAR = 60 * 60 * 24 * 365;

export async function setUnitAction(unitId: string) {
  (await cookies()).set(UNIT_COOKIE, unitId, { ...cookieBase, maxAge: YEAR });
  revalidatePath("/", "layout");
}

export async function setThemeAction(theme: "light" | "dark") {
  (await cookies()).set(THEME_COOKIE, theme, { ...cookieBase, maxAge: YEAR });
}
