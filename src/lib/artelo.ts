import { AppError } from "@/lib/errors";
import { getFrame, PRODUCT, quoteOrder, type OrderSelection } from "@/lib/product";
import type { OrderAmounts, ShippingAddress } from "@/lib/types";

export type ArteloDesign = {
  sourceImage: { url: string };
};

export type ArteloProductInfo = {
  catalogProductId: typeof PRODUCT.artelo.catalogProductId;
  size: typeof PRODUCT.sizeApi;
  orientation: typeof PRODUCT.artelo.orientation;
  frameColor: "BlackOak" | "NaturalOak";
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
    email?: string;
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

/**
 * Artelo productInfo payload for a paid Posterlab order.
 * Black frame maps to Artelo's BlackOak enum; Natural Oak maps to NaturalOak.
 * A 2-pack is ONE item with quantity 2 to the same US address; unitPrice is half of $149.
 */
export function buildArteloCreateOrder(input: {
  orderId: string;
  createdAt: string;
  shipping: ShippingAddress;
  artworkUrl: string;
  isTestOrder: boolean;
  selection: OrderSelection;
  amounts?: OrderAmounts;
  styleName?: string;
}): ArteloCreateOrderRequest {
  const quote = quoteOrder(input.selection, input.styleName);
  const frame = getFrame(input.selection.frame);
  const framedProduct = {
    ...PRODUCT.artelo,
    size: PRODUCT.sizeApi,
    frameColor: frame.arteloFrameColor,
    designs: [{ sourceImage: { url: input.artworkUrl } }],
  } as ArteloProductInfo;
  return {
    orderId: input.orderId,
    createdAt: input.createdAt,
    currency: "USD",
    total: input.amounts ? input.amounts.subtotalCents / 100 : quote.valueDollars,
    shippingCost: 0,
    tax: 0,
    isTestOrder: input.isTestOrder,
    channelName: "Posterlab",
    companyName: "Posterlab",
    instructions: "Custom AI-created pet portrait. 12×16 framed print. Printed & framed in the USA.",
    customerAddress: {
      name: input.shipping.name,
      // Artelo caps email at 50 characters and it is optional: omit a longer one rather than lose the order.
      ...(input.shipping.email.length <= 50 ? { email: input.shipping.email } : {}),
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
        quantity: quote.frameCount,
        unitPrice: input.amounts ? input.amounts.physicalCents / (100 * quote.frameCount) : quote.arteloUnitPriceDollars,
        productInfo: framedProduct,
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
  const payload: ArteloCreateOrderRequest = { ...body, isTestOrder: body.isTestOrder || mode.isTestOrder };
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
  if (isLocalArtworkUrl(artworkUrl) || !artworkUrl.startsWith("https://")) {
    throw new AppError(
      "Artelo needs a publicly reachable https print file. Set PRINT_IMAGE_PUBLIC_BASE_URL to an https URL Artelo can download.",
      400,
      "PRINT_URL_NOT_PUBLIC",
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
    throw new AppError(`Artelo rejected the order (${response.status}).`, 502, "ARTELO_REJECTED");
  }
  return {
    mode: "api",
    id: parsed.id,
    status: parsed.status ?? "unknown",
    isTestOrder: payload.isTestOrder,
    orderId: parsed.orderId ?? payload.orderId,
  };
}

/**
 * Poll the print partner for delivery state. The daily retention cron uses this to
 * start the "30 days after delivery" deletion clock for live Artelo orders.
 * https://www.artelo.com/artelo-api/documentation/orders/get-by-id
 */
export async function getArteloOrderStatus(
  arteloOrderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; status: string } | null> {
  const apiKey = process.env.ARTELO_API_KEY;
  if (!apiKey) return null;
  const base = (process.env.ARTELO_API_BASE || "https://www.artelo.com/api/open").replace(/\/$/, "");
  const response = await fetchImpl(`${base}/orders/get-by-id?orderId=${encodeURIComponent(arteloOrderId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new AppError(`Artelo order lookup failed (${response.status}).`, 502, "ARTELO_LOOKUP_FAILED");
  }
  const parsed = (await response.json()) as { id?: string; status?: string };
  if (!parsed.id || !parsed.status) return null;
  return { id: parsed.id, status: parsed.status };
}
