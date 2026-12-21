import { PRODUCT } from "@/lib/product";
import { AppError } from "@/lib/errors";
import type { ShippingAddress } from "@/lib/types";

export type ArteloDesign = {
  sourceImage: { url: string };
};

export type ArteloProductInfo = {
  catalogProductId: typeof PRODUCT.artelo.catalogProductId;
  size: typeof PRODUCT.artelo.size;
  orientation: typeof PRODUCT.artelo.orientation;
  frameColor: typeof PRODUCT.artelo.frameColor;
  paperType: typeof PRODUCT.artelo.paperType;
  includeFramingService: boolean;
  includeHangingPins: boolean;
  includeMats: boolean;
  designs: ArteloDesign[];
};

export type ArteloCreateOrderRequest = {
  orderId: string;
  createdAt: string;
  currency: "USD";
  total: number;
  shippingCost: number;
  tax: number;
  isTestOrder: boolean;
  channelName: string;
  companyName: string;
  instructions: string;
  customerAddress: {
    name: string;
    email: string;
    phone?: string;
    street1: string;
    street2?: string;
    city: string;
    state: string;
    zipcode: string;
    country: "US";
  };
  items: {
    orderItemId: string;
    quantity: number;
    unitPrice: number;
    productInfo: ArteloProductInfo;
  }[];
};

export type ArteloOrderResult = {
  mode: "mock" | "api";
  id: string;
  status: string;
  isTestOrder: boolean;
  orderId: string;
};

export type ArteloMode = { mode: "mock" | "api"; isTestOrder: boolean };

/**
 * Live orders stay off unless ARTELO_ALLOW_LIVE_ORDERS=true and a key is set.
 * Test orders are created with status Ignored and are not billed or shipped.
 * https://www.artelo.com/artelo-api/documentation/orders/create
 */
export function resolveArteloMode(): ArteloMode {
  const hasKey = Boolean(process.env.ARTELO_API_KEY);
  if (!hasKey) return { mode: "mock", isTestOrder: true };
  return {
    mode: "api",
    isTestOrder: process.env.ARTELO_ALLOW_LIVE_ORDERS !== "true",
  };
}

export function artworkUrlForPreview(previewId: string): string {
  const base = (
    process.env.PRINT_IMAGE_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return `${base}/api/previews/${previewId}/image?variant=print`;
}

export function buildArteloCreateOrder(input: {
  orderId: string;
  createdAt: string;
  shipping: ShippingAddress;
  artworkUrl: string;
  isTestOrder: boolean;
}): ArteloCreateOrderRequest {
  return {
    orderId: input.orderId,
    createdAt: input.createdAt,
    currency: "USD",
    total: PRODUCT.priceUsd,
    shippingCost: 0,
    tax: 0,
    isTestOrder: input.isTestOrder,
    channelName: "Posterlab",
    companyName: "Posterlab",
    instructions:
      "Custom AI portrait. Single framed 12x16 poster in an oak frame. Hold for review if the integration is not in live mode.",
    customerAddress: {
      name: input.shipping.name,
      email: input.shipping.email,
      phone: input.shipping.phone,
      street1: input.shipping.street1,
      street2: input.shipping.street2,
      city: input.shipping.city,
      state: input.shipping.state,
      zipcode: input.shipping.zipcode,
      country: "US",
    },
    items: [
      {
        orderItemId: `${input.orderId}-1`.slice(0, 40),
        quantity: 1,
        unitPrice: PRODUCT.priceUsd,
        productInfo: {
          ...PRODUCT.artelo,
          designs: [{ sourceImage: { url: input.artworkUrl } }],
        },
      },
    ],
  };
}

function isLocalArtworkUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/.test(url);
}

export async function createArteloOrder(
  body: ArteloCreateOrderRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<ArteloOrderResult> {
  const mode = resolveArteloMode();
  const payload: ArteloCreateOrderRequest = { ...body, isTestOrder: mode.isTestOrder };
  if (mode.mode === "mock") {
    return {
      mode: "mock",
      id: `mock_${payload.orderId}`,
      status: "Ignored",
      isTestOrder: true,
      orderId: payload.orderId,
    };
  }

  const artworkUrl = payload.items[0]?.productInfo.designs[0]?.sourceImage.url ?? "";
  if (isLocalArtworkUrl(artworkUrl)) {
    throw new AppError(
      "Artelo needs a publicly reachable print file. Set PRINT_IMAGE_PUBLIC_BASE_URL to an https URL Artelo can download.",
      400,
    );
  }

  const apiKey = process.env.ARTELO_API_KEY;
  if (!apiKey) throw new AppError("ARTELO_API_KEY is not set.", 500);
  const base = (process.env.ARTELO_API_BASE || "https://www.artelo.com/api/open").replace(/\/$/, "");
  const response = await fetchImpl(`${base}/orders/create`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let parsed: { id?: string; status?: string; orderId?: string } = {};
  try {
    parsed = text ? (JSON.parse(text) as { id?: string; status?: string; orderId?: string }) : {};
  } catch {
    parsed = {};
  }
  if (!response.ok || !parsed.id) {
    throw new AppError(`Artelo rejected the order (${response.status}).`, 502);
  }
  return {
    mode: "api",
    id: parsed.id,
    status: parsed.status ?? "unknown",
    isTestOrder: mode.isTestOrder,
    orderId: parsed.orderId ?? payload.orderId,
  };
}
