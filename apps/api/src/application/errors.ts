export class AuthError extends Error {}
export class NotFoundError extends Error {}
export class ForbiddenError extends Error {}
/** The file store (S3) refused or could not be reached. The cause is logged, not shown to people. */
export class StorageError extends Error {}
/** Too many wrong passwords from here; try again after waitSeconds. */
export class TooManyAttemptsError extends Error {
  constructor(readonly waitSeconds: number) {
    const minutes = Math.max(1, Math.ceil(waitSeconds / 60));
    super(`Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit atau hubungi admin IT.`);
  }
}
