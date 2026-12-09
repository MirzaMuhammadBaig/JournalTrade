// Cloudflare R2 (S3-compatible) object storage for chart screenshots.
// Active only when all four R2_* variables are set; otherwise charts stay in MongoDB.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export function r2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET,
  );
}

/** R2's free tier is 10 GB of Standard storage; override with R2_LIMIT_GB if you pay for more. */
export const R2_LIMIT_BYTES = Number(process.env.R2_LIMIT_GB || 10) * 1024 ** 3;

const g = globalThis as unknown as { _r2?: S3Client };

function client(): S3Client {
  if (!r2Configured()) throw new Error("Cloudflare R2 is not configured");
  if (!g._r2) {
    g._r2 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
      // Newer SDK versions add checksum parameters by default. Presigned browser
      // uploads cannot send them, so only include checksums where S3 requires one.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return g._r2;
}

const bucket = () => process.env.R2_BUCKET!;

/** A short-lived URL the browser can PUT one object to directly, with this exact Content-Type. */
export function presignPut(key: string, contentType: string, expiresInSeconds = 600): Promise<string> {
  return getSignedUrl(client(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }), {
    expiresIn: expiresInSeconds,
    signableHeaders: new Set(["content-type"]),
  });
}

/** Server-side upload, used when the browser cannot reach R2 directly (e.g. a network that blocks it). */
export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await client().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }));
}

const isNotFound = (e: unknown) => {
  const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
  return err?.name === "NotFound" || err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404;
};

export async function headObject(key: string): Promise<{ size: number; contentType: string | undefined } | null> {
  try {
    const r = await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: r.ContentLength ?? 0, contentType: r.ContentType };
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

export async function getObjectStream(key: string): Promise<ReadableStream | null> {
  try {
    const r = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    return r.Body ? r.Body.transformToWebStream() : null;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

/** Deletes objects one by one (DeleteObjects needs extra checksum headers some S3-compatible stores reject). */
export async function deleteObjects(keys: string[]): Promise<void> {
  await Promise.all(keys.map((Key) => client().send(new DeleteObjectCommand({ Bucket: bucket(), Key }))));
}
