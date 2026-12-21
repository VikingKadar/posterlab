import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { syncDeliveredOrders } from "@/lib/delivery-sync";
import { readJob, writeJob } from "@/lib/jobs";
import type { PreviewJob } from "@/lib/types";

let directory: string | undefined;
const originalDataDir = process.env.DATA_DIR;
const originalKey = process.env.ARTELO_API_KEY;
const originalBase = process.env.ARTELO_API_BASE;

afterEach(async () => {
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
  if (originalKey === undefined) delete process.env.ARTELO_API_KEY;
  else process.env.ARTELO_API_KEY = originalKey;
  if (originalBase === undefined) delete process.env.ARTELO_API_BASE;
  else process.env.ARTELO_API_BASE = originalBase;
  if (directory) {
    await rm(directory, { recursive: true, force: true });
    directory = undefined;
  }
});

function paidJob(id: string, arteloMode: "api" | "mock"): PreviewJob {
  return {
    id,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    deleteAfter: "2026-12-03T00:00:00.000Z",
    sessionId: "a".repeat(32),
    styleId: "gallery",
    status: "ready",
    uploads: [],
    paidAt: "2026-12-01T01:00:00.000Z",
    fulfillmentStatus: "ordered",
    artelo: {
      mode: arteloMode,
      id: `artelo-${id}`,
      status: "Shipped",
      isTestOrder: arteloMode === "mock",
      orderId: `pl${id}`,
    },
  };
}

describe("delivery sync for retention", () => {
  it("records deliveredAt for live Artelo orders only when status is Delivered", async () => {
    directory = await mkdtemp(path.join(tmpdir(), "posterlab-delivery-"));
    process.env.DATA_DIR = directory;
    process.env.ARTELO_API_KEY = "test-key";
    process.env.ARTELO_API_BASE = "https://artelo.example/api/open";
    const live = paidJob("1".repeat(32), "api");
    const mock = paidJob("2".repeat(32), "mock");
    await writeJob(live);
    await writeJob(mock);
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ id: "artelo-" + "1".repeat(32), status: "Delivered" }), { status: 200 });
    }) as typeof fetch;
    const now = new Date("2027-01-10T00:00:00.000Z");
    const result = await syncDeliveredOrders(fetchImpl, now);
    expect(result).toEqual({ checked: 1, delivered: 1, errors: 0 });
    expect(calls).toEqual([`https://artelo.example/api/open/orders/get-by-id?orderId=artelo-${"1".repeat(32)}`]);
    expect((await readJob(live.id))?.deliveredAt).toBe(now.toISOString());
    expect((await readJob(mock.id))?.deliveredAt).toBeUndefined();
  });
});
