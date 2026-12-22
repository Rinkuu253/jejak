import { DomainError } from "./asset";

export interface NetworkCard {
  mac: string;
  activeMac: string | null;
  isRandom: boolean;
  adapter: string;
  ip: string | null;
}

/** Any usual notation ("aa:bb:…", "AABB.CCDD.EEFF", "AA-BB-…") to "AA-BB-CC-DD-EE-FF"; null when it isn't a MAC address. */
export function parseMac(raw: string): string | null {
  if (!/^[0-9a-f:.\-\s]+$/i.test(raw)) return null;
  const hex = raw.replace(/[^0-9a-f]/gi, "").toUpperCase();
  if (hex.length !== 12 || /^(0+|F+)$/.test(hex)) return null;
  return hex.match(/../g)!.join("-");
}

export function requireMac(raw: string): string {
  const mac = parseMac(raw);
  if (!mac) throw new DomainError("MAC address harus 12 karakter 0–9 dan A–F, mis. 3C-52-82-AA-BB-01");
  return mac;
}

export const isIpv4 = (v: string) => /^(\d{1,3})(\.\d{1,3}){3}$/.test(v) && v.split(".").every((n) => Number(n) <= 255);

/** Reads the PM tool's net_N fields: "Wi-Fi: MAC AA-… [Fixed], Up (10.0.0.5)". Anything else is skipped. */
export function networkCards(device: Record<string, string>): NetworkCard[] {
  const cards = new Map<string, NetworkCard>();
  for (const [key, value] of Object.entries(device)) {
    if (!/^net_\d+$/.test(key)) continue;
    const m = /^(.+): MAC (\S+) \[(.+)\], [^(]*(?:\((.+)\))?$/.exec(value);
    const mac = m && parseMac(m[2]);
    if (!m || !mac) continue;
    const active = /^Randomized \((.+)\)$/.exec(m[3]);
    cards.set(mac, {
      mac,
      activeMac: active ? parseMac(active[1]) : null,
      // The card's own address could not be read, so `mac` itself is the random one.
      isRandom: /^Randomized \/ Local$/.test(m[3]),
      adapter: m[1],
      ip: m[4] && isIpv4(m[4]) ? m[4] : null,
    });
  }
  return [...cards.values()];
}
