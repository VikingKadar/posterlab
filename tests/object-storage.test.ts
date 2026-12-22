import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertPrivateStorageReady,
  getObjectStorage,
  InMemoryObjectStorage,
  LocalFsObjectStorage,
  setObjectStorageForTests,
  VercelBlobObjectStorage,
} from "@/lib/object-storage";
import { deleteDataFile, readDataFile, writeDataFile } from "@/lib/storage";

let dir: string | undefined;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "object-storage-"));
  vi.stubEnv("DATA_DIR", dir);
  delete process.env.BLOB_READ_WRITE_TOKEN;
  setObjectStorageForTests(null);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  setObjectStorageForTests(null);
  if (dir) {
    await rm(dir, { recursive: true, force: true });
    dir = undefined;
  }
});

describe("object storage", () => {
  it("LocalFsObjectStorage round-trips and deletes privately", async () => {
    const store = new LocalFsObjectStorage();
    await store.putPrivate("uploads/a.jpg", Buffer.from("hello"));
    expect((await store.getPrivate("uploads/a.jpg"))?.toString()).toBe("hello");
    await store.deletePrivate("uploads/a.jpg");
    expect(await store.getPrivate("uploads/a.jpg")).toBeNull();
  });

  it("InMemoryObjectStorage round-trips for dependency-injected tests", async () => {
    const store = new InMemoryObjectStorage();
    await store.putPrivate("previews/b.jpg", Buffer.from("preview"));
    expect((await store.getPrivate("previews/b.jpg"))?.toString()).toBe("preview");
    await store.deletePrivate("previews/b.jpg");
    expect(await store.getPrivate("previews/b.jpg")).toBeNull();
  });

  it("the storage.ts wrappers delegate to the configured store", async () => {
    await writeDataFile("previews/c.jpg", Buffer.from("wrapped"));
    expect((await readDataFile("previews/c.jpg")).toString()).toBe("wrapped");
    await deleteDataFile("previews/c.jpg");
    await expect(readDataFile("previews/c.jpg")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("selects Vercel Blob when BLOB_READ_WRITE_TOKEN is set", () => {
    expect(getObjectStorage()).toBeInstanceOf(LocalFsObjectStorage);
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_token";
    setObjectStorageForTests(null);
    expect(getObjectStorage()).toBeInstanceOf(VercelBlobObjectStorage);
  });

  it("blocks local .data storage in production without a Blob token", () => {
    expect(() => assertPrivateStorageReady({ NODE_ENV: "production" })).toThrow(/BLOB_READ_WRITE_TOKEN/);
    expect(() => assertPrivateStorageReady({ NODE_ENV: "production", BLOB_READ_WRITE_TOKEN: "x" })).not.toThrow();
    expect(() => assertPrivateStorageReady({ NODE_ENV: "test" })).not.toThrow();
  });
});
