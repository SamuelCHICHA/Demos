import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { AwsClient } from "aws4fetch";

/**
 * Where uploaded images are kept. In production, an S3-compatible bucket
 * hosted in France (S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID,
 * S3_SECRET_ACCESS_KEY). Otherwise a folder on this computer, UPLOAD_DIR.
 */
type Storage = {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** The stored bytes, or null if there is nothing under `key`. */
  get(key: string): Promise<Uint8Array | null>;
};

function s3Storage(): Storage {
  const endpoint = process.env.S3_ENDPOINT!.replace(/\/$/, "");
  const bucket = process.env.S3_BUCKET!;
  const client = new AwsClient({
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    service: "s3",
    region: process.env.S3_REGION ?? "fr-par",
  });
  const url = (key: string) =>
    `${endpoint}/${bucket}/${encodeURIComponent(key)}`;
  return {
    async put(key, bytes, contentType) {
      const response = await client.fetch(url(key), {
        method: "PUT",
        body: Buffer.from(bytes),
        headers: { "Content-Type": contentType },
      });
      if (!response.ok) {
        throw new Error(`Storage refused the upload: ${response.status}`);
      }
    },
    async get(key) {
      const response = await client.fetch(url(key));
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Storage refused the download: ${response.status}`);
      }
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

function folderStorage(): Storage {
  const folder = path.resolve(
    /* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? ".uploads",
  );
  return {
    async put(key, bytes) {
      await mkdir(/* turbopackIgnore: true */ folder, { recursive: true });
      // The folder is set at run time: nothing to include in the build.
      await writeFile(
        path.join(/* turbopackIgnore: true */ folder, key),
        bytes,
      );
    },
    async get(key) {
      try {
        return await readFile(
          path.join(/* turbopackIgnore: true */ folder, key),
        );
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
  };
}

let storage: Storage | undefined;

export function getStorage(): Storage {
  storage ??=
    process.env.S3_ENDPOINT && process.env.S3_BUCKET
      ? s3Storage()
      : folderStorage();
  return storage;
}

/** Image keys are random: a UUID and the extension. */
export const IMAGE_KEY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
