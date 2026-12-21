import { jwtVerify, SignJWT } from "jose";
import { env } from "../../config/env";

const key = new TextEncoder().encode(env.jwtSecret);

/** The token only identifies the user; role, unit and permissions are read fresh on every request. */
export const signToken = (userId: string) =>
  new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime(env.jwtExpiresIn).sign(key);

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
