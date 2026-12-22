export interface RecoveryKey {
  /** Mount point as Windows reports it, e.g. "C:". */
  drive: string;
  /** Key protector GUID without braces: the "Recovery key ID" the locked laptop shows. */
  keyId: string | null;
  recoveryKey: string;
}

const FIELD = /^bitlocker_(\d+)_recovery_key(?:_(\d+))?$/i;
const PASSWORD = /\d{6}(?:-\d{6}){7}/;
const GUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;
export const MASKED_KEY = "[disimpan di BitLocker database]";

/**
 * Takes the BitLocker recovery keys out of a PM tool report. `clean` is the same report without them, so it is safe to
 * store and show anywhere; a recovery key that turns up in any other text is masked too.
 */
export function splitRecoveryKeys(raw: unknown): { clean: unknown; keys: RecoveryKey[] } {
  const keys: RecoveryKey[] = [];
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(new RegExp(PASSWORD, "g"), MASKED_KEY);
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const entries = Object.entries(v);
    const out: Record<string, unknown> = {};
    for (const [k, value] of entries) {
      const field = FIELD.exec(k);
      if (!field) {
        out[k] = walk(value);
        continue;
      }
      const recoveryKey = PASSWORD.exec(String(value))?.[0];
      if (!recoveryKey) continue;
      // "C: FullyEncrypted (Protection: On), ID recovery key {id 1}, {id 2}"
      const status = String(entries.find(([n]) => n.toLowerCase() === `bitlocker_${field[1]}`)?.[1] ?? "");
      keys.push({
        drive: status.split(/\s/)[0] || `Drive ${field[1]}`,
        keyId: status.match(GUID)?.[Number(field[2] ?? 1) - 1]?.toUpperCase() ?? null,
        recoveryKey,
      });
    }
    return out;
  };
  return { clean: walk(raw), keys };
}
