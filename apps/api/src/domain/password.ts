import { DomainError } from "./asset";

export const PASSWORD_MIN = 10;

/** Words that open most guessed passwords here; a password that is one of these plus digits or symbols is refused. */
const COMMON = ["password", "passw0rd", "p@ssw0rd", "p@ssword", "katasandi", "sandi", "rahasia", "admin", "administrator", "qwerty", "qwertyuiop", "welcome", "letmein", "iloveyou", "bismillah", "indonesia", "jakarta", "sayang", "jejak", "satuinti", "komputer", "laptop"];

/** For a new password; one already in use keeps working. `personal`: the username, email and name of its owner. */
export function checkNewPassword(password: string | undefined, personal: (string | null | undefined)[]): string {
  if (!password || password.length < PASSWORD_MIN) throw new DomainError(`Password minimal ${PASSWORD_MIN} karakter`);
  if (password.length > 200) throw new DomainError("Password maksimal 200 karakter");
  const lower = password.toLowerCase();
  // Without the digits and symbols around it: "Admin12345!" is still "admin". Empty for digits only.
  const word = lower.replace(/^[^a-z]+|[^a-z]+$/g, "");
  if (new Set(lower).size < 5 || !word || COMMON.includes(word) || (word.length > 3 && "abcdefghijklmnopqrstuvwxyz".includes(word))) {
    throw new DomainError("Password ini terlalu mudah ditebak. Pakai beberapa kata yang tidak berhubungan, atau password acak.");
  }
  const own = personal.flatMap((p) => (p ?? "").toLowerCase().split(/[^a-z0-9]+/)).filter((p) => p.length >= 4);
  if (own.some((p) => lower.includes(p))) throw new DomainError("Password tidak boleh memuat username, email, atau nama pemiliknya");
  return password;
}
