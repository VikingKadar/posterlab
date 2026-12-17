import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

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

export async function writeDataFile(relativePath: string, bytes: Buffer): Promise<void> {
  const full = resolveDataPath(relativePath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function readDataFile(relativePath: string): Promise<Buffer> {
  return readFile(resolveDataPath(relativePath));
}
