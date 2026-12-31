import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { upscaleApprovedPreview } from "@/lib/topaz";
import { signedPrintUrl, verifyPrintSignature } from "@/lib/signed-url";

const originalKey = process.env.TOPAZ_API_KEY;
const originalBase = process.env.TOPAZ_API_BASE;
afterEach(() => {
  if (originalKey === undefined) delete process.env.TOPAZ_API_KEY;
  else process.env.TOPAZ_API_KEY = originalKey;
  if (originalBase === undefined) delete process.env.TOPAZ_API_BASE;
  else process.env.TOPAZ_API_BASE = originalBase;
});

async function sourceJpeg(): Promise<Buffer> {
  return sharp({ create: { width: 180, height: 240, channels: 3, background: "#915c3c" } }).jpeg().toBuffer();
}

describe("post-purchase upscale", () => {
  it("only polls the persisted process after a retry, never submits a new job", async () => {
    process.env.TOPAZ_API_KEY = "local-test";
    process.env.TOPAZ_API_BASE = "https://topaz.example/image/v1";
    const calls: string[] = [];
    await expect(upscaleApprovedPreview(await sourceJpeg(), {
      resumeProcessId: "saved-1",
      fetchImpl: async (url) => {
        calls.push(String(url));
        return new Response("offline", {status:503});
      },
    })).rejects.toThrow("Topaz status check failed");
    expect(calls).toEqual(["https://topaz.example/image/v1/status/saved-1"]);
  });
  it("uses the local exact-preview fallback when no Topaz key is configured", async () => {
    delete process.env.TOPAZ_API_KEY;
    const result = await upscaleApprovedPreview(await sourceJpeg());
    expect(result.provider).toBe("local");
    expect(result.model).toBe("local-lanczos-mock");
    const meta = await sharp(result.bytes).metadata();
    expect(meta.width).toBe(3675);
    expect(meta.height).toBe(4875);
    expect(Math.round(meta.density ?? 0)).toBe(300);
  });

  it("submits the approved preview to Topaz, polls status, downloads and normalizes the master", async () => {
    process.env.TOPAZ_API_KEY = "topaz-test-key";
    process.env.TOPAZ_API_BASE = "https://topaz.example/image/v1";
    const calls: string[] = [];
    let submitted: FormData | undefined;
    let statusCount = 0;
    const jpeg = await sourceJpeg();
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/enhance/async")) {
        submitted = init?.body as FormData;
        expect((init?.headers as Record<string, string>)["X-API-Key"]).toBe("topaz-test-key");
        return new Response(JSON.stringify({ process_id: "proc-1", source_id: "s", eta: 1 }), { status: 200 });
      }
      if (url.endsWith("/status/proc-1")) {
        statusCount += 1;
        return new Response(JSON.stringify({ status: statusCount === 1 ? "Processing" : "Completed" }), { status: 200 });
      }
      if (url.endsWith("/download/proc-1")) {
        return new Response(JSON.stringify({ download_url: "https://files.example/proc-1.jpg" }), { status: 200 });
      }
      if (url === "https://files.example/proc-1.jpg") {
        return new Response(new Uint8Array(jpeg), { status: 200, headers: { "Content-Type": "image/jpeg" } });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const result = await upscaleApprovedPreview(jpeg, {
      fetchImpl,
      sleep: async () => undefined,
      now: () => 1000,
      timeoutMs: 100_000,
    });
    expect(result).toMatchObject({ provider: "topaz", model: "Upscale High Fidelity V3", processId: "proc-1" });
    expect(statusCount).toBe(2);
    expect(calls).toEqual([
      "https://topaz.example/image/v1/enhance/async",
      "https://topaz.example/image/v1/status/proc-1",
      "https://topaz.example/image/v1/status/proc-1",
      "https://topaz.example/image/v1/download/proc-1",
      "https://files.example/proc-1.jpg",
    ]);
    expect(submitted?.get("model")).toBe("Upscale High Fidelity V3");
    expect(submitted?.get("output_width")).toBe("3675");
    expect(submitted?.get("output_height")).toBe("4875");
    expect(submitted?.get("output_format")).toBe("jpeg");
    expect(submitted?.get("crop_to_fill")).toBe("true");
    const image = submitted?.get("image") as File;
    expect(image.type).toBe("image/jpeg");
    expect(image.size).toBe(jpeg.length);
    const meta = await sharp(result.bytes).metadata();
    expect(meta.width).toBe(3675);
    expect(meta.height).toBe(4875);
    expect(Math.round(meta.density ?? 0)).toBe(300);
  }, 30_000);
});

describe("signed print URLs", () => {
  it("accepts only a valid, unexpired HMAC signature", () => {
    const nowMs = 1_800_000_000_000;
    const url = new URL(signedPrintUrl("a".repeat(32), { baseUrl: "https://posterlab.example", ttlSeconds: 900, nowMs }));
    expect(url.pathname).toBe(`/api/print/${"a".repeat(32)}`);
    const expires = url.searchParams.get("expires");
    const signature = url.searchParams.get("signature");
    expect(verifyPrintSignature("a".repeat(32), expires, signature, nowMs + 10_000)).toBe(true);
    expect(verifyPrintSignature("b".repeat(32), expires, signature, nowMs + 10_000)).toBe(false);
    expect(verifyPrintSignature("a".repeat(32), expires, `${signature}x`, nowMs + 10_000)).toBe(false);
    expect(verifyPrintSignature("a".repeat(32), expires, signature, nowMs + 1_000_000)).toBe(false);
  });
});
