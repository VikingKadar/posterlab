import { AppError } from "@/lib/errors";
import { localUpscale, toPrintMaster } from "@/lib/images";
import { PRODUCT } from "@/lib/product";
import { detectImageMime } from "@/lib/uploads";

const DEFAULT_BASE = "https://api.topazlabs.com/image/v1";
const DEFAULT_MODEL = "Upscale High Fidelity V3";

export type UpscaleResult = {
  bytes: Buffer;
  provider: "topaz" | "local";
  model: string;
  processId?: string;
};

export function topazConfig() {
  return {
    apiKey: process.env.TOPAZ_API_KEY?.trim() || "",
    base: (process.env.TOPAZ_API_BASE || DEFAULT_BASE).replace(/\/$/, ""),
    model: process.env.TOPAZ_UPSCALE_MODEL || DEFAULT_MODEL,
    pollIntervalMs: Number(process.env.TOPAZ_POLL_INTERVAL_MS || 2000),
    timeoutMs: Number(process.env.TOPAZ_POLL_TIMEOUT_MS || 240_000),
  };
}

type FetchLike = typeof fetch;

/**
 * Upscales the exact approved, unwatermarked preview (never a regenerated image)
 * to the 3675×4875 @ 300 DPI Artelo master.
 *
 * Topaz Image API: POST /enhance/async (multipart) → GET /status/{id} → GET /download/{id}.
 * Docs: https://developer.topazlabs.com/image-models/upscaling-and-enhancement/precision/high-fidelity-3
 * Without TOPAZ_API_KEY the local pipeline resamples the same preview with sharp so
 * the end-to-end flow can be tested without spending money.
 */
export async function upscaleApprovedPreview(
  approvedPreview: Buffer,
  options: {
    fetchImpl?: FetchLike;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
    timeoutMs?: number;
    /** Called with the Topaz process id BEFORE polling, so a retry can persist it and never pay twice. */
    resumeProcessId?: string;
    onSubmitted?: (processId: string) => Promise<void>;
  } = {},
): Promise<UpscaleResult> {
  const config = topazConfig();
  if (!config.apiKey) {
    if (options.resumeProcessId) throw new AppError("Cannot resume Topaz without credentials.", 503);
    const bytes = await localUpscale(approvedPreview);
    return { bytes, provider: "local", model: "local-lanczos-mock" };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;

  let processId = options.resumeProcessId;
  if (!processId) {
    const inputMime = detectImageMime(approvedPreview);
    const isPng = inputMime === "image/png";
    const form = new FormData();
    form.append(
      "image",
      new Blob([new Uint8Array(approvedPreview)], { type: isPng ? "image/png" : "image/jpeg" }),
      isPng ? "approved-preview.png" : "approved-preview.jpg",
    );
    form.append("model", config.model);
    form.append("output_width", String(PRODUCT.printWidth));
    form.append("output_height", String(PRODUCT.printHeight));
    form.append("output_format", "jpeg");
    form.append("crop_to_fill", "true");

    const submit = await fetchImpl(`${config.base}/enhance/async`, {
      method: "POST",
      headers: { "X-API-Key": config.apiKey },
      body: form,
      signal: AbortSignal.timeout(60_000),
    });
    if (!submit.ok) {
      throw new AppError(`Topaz rejected the upscale request (${submit.status}).`, 502, "TOPAZ_SUBMIT_FAILED");
    }
    const submitted = (await submit.json()) as { process_id?: string };
    processId = submitted.process_id;
    if (!processId) throw new AppError("Topaz did not return a process id.", 502, "TOPAZ_SUBMIT_FAILED");
    if (options.onSubmitted) await options.onSubmitted(processId);
  }

  const deadline = now() + timeoutMs;
  for (;;) {
    const statusResponse = await fetchImpl(`${config.base}/status/${encodeURIComponent(processId)}`, {
      headers: { "X-API-Key": config.apiKey },
      signal: AbortSignal.timeout(15_000),
    });
    if (!statusResponse.ok) {
      throw new AppError(`Topaz status check failed (${statusResponse.status}).`, 502, "TOPAZ_STATUS_FAILED");
    }
    const statusPayload = (await statusResponse.json()) as { status?: string };
    const status = statusPayload.status;
    if (status === "Completed") break;
    if (status === "Failed" || status === "Cancelled") {
      throw new AppError("Topaz could not upscale this preview. The order needs a retry.", 502, "TOPAZ_FAILED");
    }
    if (now() >= deadline) {
      throw new AppError("Topaz upscale timed out. Stripe will retry the webhook.", 504, "TOPAZ_TIMEOUT");
    }
    await sleep(config.pollIntervalMs);
  }

  const downloadResponse = await fetchImpl(`${config.base}/download/${encodeURIComponent(processId)}`, {
    headers: { "X-API-Key": config.apiKey },
    signal: AbortSignal.timeout(15_000),
  });
  if (!downloadResponse.ok) {
    throw new AppError(`Topaz download lookup failed (${downloadResponse.status}).`, 502, "TOPAZ_DOWNLOAD_FAILED");
  }
  const download = (await downloadResponse.json()) as { download_url?: string };
  if (!download.download_url) throw new AppError("Topaz did not return a download URL.", 502, "TOPAZ_DOWNLOAD_FAILED");
  const fileResponse = await fetchImpl(download.download_url, { signal: AbortSignal.timeout(120_000) });
  if (!fileResponse.ok) {
    throw new AppError(`Topaz result download failed (${fileResponse.status}).`, 502, "TOPAZ_DOWNLOAD_FAILED");
  }
  const downloaded = Buffer.from(await fileResponse.arrayBuffer());
  const bytes = await toPrintMaster(downloaded);
  return { bytes, provider: "topaz", model: config.model, processId };
}
