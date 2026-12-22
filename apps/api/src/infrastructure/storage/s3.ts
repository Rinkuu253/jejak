import type { S3Client } from "@aws-sdk/client-s3";
import { env } from "../../config/env";
import { StorageError } from "../../application/errors";
import type { FileStorage } from "../../application/ports";

const { s3 } = env;

/** Log the real S3 error for the operator, and raise one that routes can turn into a readable message. */
async function guarded<T>(action: string, key: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    console.error(`[storage] ${action} ${key} failed:`, err);
    throw new StorageError(`${action} ${key}`, { cause: err });
  }
}

/** The SDK is big, so it is loaded with the first file and not at every cold start of the API. */
const sdk = () => import("@aws-sdk/client-s3");
let shared: S3Client | undefined;
const connect = async () => {
  const { S3Client } = await sdk();
  return (shared ??= new S3Client({
    region: s3.region,
    endpoint: s3.endpoint || undefined,
    forcePathStyle: s3.forcePathStyle,
    // Empty keys → fall back to the default AWS credential chain (IAM role etc).
    credentials: s3.accessKeyId ? { accessKeyId: s3.accessKeyId, secretAccessKey: s3.secretAccessKey } : undefined,
  }));
};

export const s3Storage: FileStorage = {
  async put(key, body, contentType) {
    // The SDK must know the length and hash of the body to sign it, which a streamed File can't give: read it first.
    const data = body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body;
    const [{ PutObjectCommand }, client] = await Promise.all([sdk(), connect()]);
    await guarded("put", key, () =>
      client.send(new PutObjectCommand({ Bucket: s3.bucket, Key: key, Body: data, ContentType: contentType, ContentLength: data.byteLength })),
    );
  },
  async get(key) {
    const [{ GetObjectCommand }, client] = await Promise.all([sdk(), connect()]);
    const res = await guarded("get", key, () => client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: key })));
    if (!res.Body) throw new Error(`Empty object ${key}`);
    return res.Body.transformToByteArray();
  },
  async signedUrl(key, fileName) {
    const [{ GetObjectCommand }, { getSignedUrl }, client] = await Promise.all([sdk(), import("@aws-sdk/s3-request-presigner"), connect()]);
    return getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${encodeURIComponent(fileName)}"`,
      }),
      { expiresIn: s3.signedUrlTtl },
    );
  },
};
