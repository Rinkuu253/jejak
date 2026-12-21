export const hashPassword = (plain: string) => Bun.password.hash(plain);
export const verifyPassword = (plain: string, hash: string) => Bun.password.verify(plain, hash);
