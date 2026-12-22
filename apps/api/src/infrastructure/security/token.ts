import { randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { TokenClaims } from "../../application/ports";
import { env } from "../../config/env";

const key = new TextEncoder().encode(env.jwtSecret);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The token identifies the user and the session; role, unit and permissions are read fresh on every request. */
export const signToken = (userId: string, version: number) =>
  new SignJWT({ sv: version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(env.jwtExpiresIn)
    .sign(key);

export async function verifyToken(token: string): Promise<TokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"], requiredClaims: ["sub", "exp"] });
    if (!UUID.test(payload.sub!)) return null;
    return {
      userId: payload.sub!,
      version: typeof payload.sv === "number" ? payload.sv : 0,
      id: payload.jti && UUID.test(payload.jti) ? payload.jti : null,
      expiresAt: new Date(payload.exp! * 1000),
    };
  } catch {
    return null;
  }
}
