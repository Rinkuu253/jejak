import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { env } from "../../config/env";
import { DomainError } from "../../domain/asset";

const derive = (use: string) => Buffer.from(hkdfSync("sha256", env.bitlockerSecret, "jejak:bitlocker", use, 32));
const encryptKey = derive("encrypt");
const lookupKey = derive("lookup");

/** Every sealed value starts with this: format version plus a fingerprint of the secret, so a changed secret is noticed. */
export const SEALED_PREFIX = `v1.${createHmac("sha256", lookupKey).update("fingerprint").digest("hex").slice(0, 12)}.`;

/** AES-256-GCM, bound to the asset: a sealed key copied to another asset's row does not open. */
export function sealRecoveryKey(assetId: string, plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptKey, iv).setAAD(Buffer.from(assetId));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return `${SEALED_PREFIX}${iv.toString("base64url")}.${body.toString("base64url")}`;
}

export function openRecoveryKey(assetId: string, sealed: string) {
  if (!sealed.startsWith(SEALED_PREFIX)) {
    throw new DomainError("Recovery key ini dikunci dengan BITLOCKER_SECRET yang berbeda. Hubungi admin Jejak.");
  }
  const [iv, body] = sealed.slice(SEALED_PREFIX.length).split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", encryptKey, iv).setAAD(Buffer.from(assetId)).setAuthTag(body.subarray(-16));
  return Buffer.concat([decipher.update(body.subarray(0, -16)), decipher.final()]).toString("utf8");
}

/** Sealing the same key twice gives different text, so repeats are recognised by this keyed hash instead. */
export const recoveryKeyHash = (plain: string) => createHmac("sha256", lookupKey).update(plain).digest("base64url");
