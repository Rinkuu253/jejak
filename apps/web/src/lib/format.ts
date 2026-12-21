const TZ = "Asia/Jakarta";
const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const numFmt = new Intl.NumberFormat("id-ID");

export const formatDate = (iso: string | Date) => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string | Date) =>
  `${dateFmt.format(new Date(iso))}, ${timeFmt.format(new Date(iso)).replace(".", ":")}`;
export const formatNumber = (n: number) => numFmt.format(n);
export const dateInputValue = (d = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d); // yyyy-mm-dd

/** "10:42" today, "Kemarin", otherwise "30 Okt". */
export function formatRelativeDay(iso: string | Date) {
  const d = new Date(iso);
  const day = (x: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(x);
  const today = day(new Date());
  if (day(d) === today) return timeFmt.format(d).replace(".", ":");
  if (day(d) === day(new Date(Date.now() - 86_400_000))) return "Kemarin";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: TZ }).format(d);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
/** "Rab, 13 Jan · 09:00" */
export const formatSlot = (iso: string | Date) => `${weekdayFmt.format(new Date(iso)).replace(".", "")} · ${timeFmt.format(new Date(iso)).replace(".", ":")}`;
/** "4 – 25 Jan" (dates as yyyy-mm-dd) */
export function formatRange(from: string, to: string) {
  const f = new Date(`${from}T00:00:00+07:00`);
  const t = new Date(`${to}T00:00:00+07:00`);
  const day = new Intl.DateTimeFormat("id-ID", { day: "numeric", timeZone: TZ });
  const dm = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: TZ });
  return f.getMonth() === t.getMonth() ? `${day.format(f)} – ${dm.format(t)}` : `${dm.format(f)} – ${dm.format(t)}`;
}
/** yyyy-mm-dd and HH:mm in Jakarta time, for date/time inputs. */
export const timeInputValue = (iso: string | Date) => timeFmt.format(new Date(iso)).replace(".", ":");
