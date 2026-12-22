import { assertPrivateStorageReady, dataDir, getObjectStorage, resolveDataPath } from "@/lib/object-storage";

export { dataDir, resolveDataPath };

export async function writeDataFile(relativePath: string, bytes: Buffer): Promise<void> {
  assertPrivateStorageReady(process.env);
  await getObjectStorage().putPrivate(relativePath, bytes);
}

export async function readDataFile(relativePath: string): Promise<Buffer> {
  assertPrivateStorageReady(process.env);
  const bytes = await getObjectStorage().getPrivate(relativePath);
  if (bytes === null) {
    const error = new Error(`File not found: ${relativePath}`) as NodeJS.ErrnoException;
    error.code = "ENOENT";
    throw error;
  }
  return bytes;
}

export async function deleteDataFile(relativePath: string): Promise<void> {
  assertPrivateStorageReady(process.env);
  await getObjectStorage().deletePrivate(relativePath);
}
