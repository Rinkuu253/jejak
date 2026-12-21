export class AuthError extends Error {}
export class NotFoundError extends Error {}
export class ForbiddenError extends Error {}
/** The file store (S3) refused or could not be reached. The cause is logged, not shown to people. */
export class StorageError extends Error {}
