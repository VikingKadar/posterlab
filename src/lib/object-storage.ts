import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlobNotFoundError, del, get, put } from "@vercel/blob";
import { AppError } from "@/lib/errors";

/**
 * Private object storage abstraction. Customer uploads, unwatermarked originals,
 * watermarked previews, print masters and Gift Reveal PDFs are all private by
 * default. Never expose a raw customer upload or unwatermarked original publicly.
 *
 * The signed 7-day print URL Artelo downloads is served by the HMAC-signed
 * /api/print/[id] route (src/lib/signed-url.ts), independent of this store.
 */

export type DeleteResult = "deleted" | "missing";

export interface ObjectStorage {
  putPrivate(key: string, bytes: Buffer, contentType?: string): Promise<void>;
  getPrivate(key: string): Promise<Buffer | null>;
  deletePrivate(key: string): Promise<DeleteResult>;
  getSignedUrl(key: string, ttlSeconds: number): Promise<string>;
}

export function dataDir(): string {
  return path.resolve(process.env.DATA_DIR || path.join(process.cwd(), ".data"));
}

export function resolveDataPath(relativePath: string): string {
  const root = dataDir();
  const full = path.resolve(root, relativePath);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Invalid storage path");
  }
  return full;
}

/** Local filesystem fallback for dev/test only. Never used in production. */
export class LocalFsObjectStorage implements ObjectStorage {
  async putPrivate(key: string, bytes: Buffer): Promise<void> {
    const full = resolveDataPath(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, bytes);
  }

  async getPrivate(key: string): Promise<Buffer | null> {
    try {
      return await readFile(resolveDataPath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async deletePrivate(key: string): Promise<DeleteResult> {
    try {
      await unlink(resolveDataPath(key));
      return "deleted";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return "missing";
      throw error;
    }
  }

  async getSignedUrl(): Promise<string> {
    throw new AppError("Local storage has no signed URL. Set BLOB_READ_WRITE_TOKEN in production.", 500);
  }
}

/** Vercel Blob (private access). Activated by BLOB_READ_WRITE_TOKEN. */
export class VercelBlobObjectStorage implements ObjectStorage {
  constructor(private readonly token: string) {}

  async putPrivate(key: string, bytes: Buffer, contentType = "application/octet-stream"): Promise<void> {
    await put(key, bytes, { access: "private", contentType, allowOverwrite: true, token: this.token });
  }

  async getPrivate(key: string): Promise<Buffer | null> {
    const result = await get(key, { access: "private", token: this.token });
    if (!result) return null;
    const body = await new Response(result.stream).arrayBuffer();
    return Buffer.from(body);
  }

  async deletePrivate(key: string): Promise<DeleteResult> {
    try {
      await del(key, { token: this.token });
      return "deleted";
    } catch (error) {
      if (error instanceof BlobNotFoundError) return "missing";
      throw error;
    }
  }

  async getSignedUrl(): Promise<string> {
    throw new AppError("Print files use the HMAC-signed /api/print/[id] route, not an object-store signed URL.", 500);
  }
}

/** In-memory implementation for unit tests. */
export class InMemoryObjectStorage implements ObjectStorage {
  private readonly objects = new Map<string, Buffer>();

  async putPrivate(key: string, bytes: Buffer): Promise<void> {
    this.objects.set(key, Buffer.from(bytes));
  }

  async getPrivate(key: string): Promise<Buffer | null> {
    const value = this.objects.get(key);
    return value ? Buffer.from(value) : null;
  }

  async deletePrivate(key: string): Promise<DeleteResult> {
    return this.objects.delete(key) ? "deleted" : "missing";
  }

  async getSignedUrl(key: string): Promise<string> {
    return `https://example.invalid/${encodeURIComponent(key)}`;
  }
}

let singleton: ObjectStorage | null = null;

export function getObjectStorage(): ObjectStorage {
  if (singleton) return singleton;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  singleton = token ? new VercelBlobObjectStorage(token) : new LocalFsObjectStorage();
  return singleton;
}

export function setObjectStorageForTests(storage: ObjectStorage | null): void {
  singleton = storage;
}

/** Block local filesystem object storage in production. */
export function assertPrivateStorageReady(env: Record<string, string | undefined>): void {
  if (env.NODE_ENV !== "production") return;
  if (!env.BLOB_READ_WRITE_TOKEN) {
    throw new AppError("BLOB_READ_WRITE_TOKEN must be set in production; local .data storage is disabled.", 500);
  }
}
