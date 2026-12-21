export type PrintAddress = {
  name: string; street1: string; street2?: string; city: string; state: string; zipcode: string; country: "US"; email?: string; phone?: string;
};
export type ArteloCosts = { arteloShipping: number; productionCost: number; usSalesTax: number };
export type ArteloOrder = { id: string; orderId: string; status: string; productionStatus?: string; shippingStatus?: string; details?: ArteloCosts };

export const PRINT_FILE = { width: 3675, height: 4875, dpi: 300 } as const; // (12 + 0.25) x (16 + 0.25) in at 300 DPI

const BASE = "https://www.artelo.com/api/open";

export function buildArteloOrder(input: {
  orderId: string; createdAt: string; frame: "black" | "oak"; quantity: 1 | 2; totalUsd: number; unitPriceUsd: number;
  artworkUrl: string; address: PrintAddress; isTestOrder: boolean; paperType: "ArchivalMatteFineArt" | "MattePoster";
}) {
  if (input.orderId.length > 40) throw new Error("Artelo orderId is limited to 40 characters");
  if (!input.artworkUrl.startsWith("https://")) throw new Error("Artelo needs a public https artwork URL");
  const { email, ...address } = input.address;
  return {
    orderId: input.orderId, createdAt: input.createdAt, currency: "USD" as const, total: input.totalUsd,
    shippingCost: 0, tax: 0, isTestOrder: input.isTestOrder, channelName: "Posterlab", companyName: "Posterlab",
    // The schema caps email at 50 characters and it is optional: leave a longer one out rather than lose the order.
    customerAddress: { ...address, ...(email && email.length <= 50 ? { email } : {}) },
    items: [{
      orderItemId: `${input.orderId}-1`, quantity: input.quantity, unitPrice: input.unitPriceUsd,
      productInfo: {
        catalogProductId: "IndividualArtPrint" as const, size: "x12x16" as const, orientation: "Vertical" as const,
        frameColor: input.frame === "black" ? ("BlackOak" as const) : ("NaturalOak" as const),
        paperType: input.paperType, includeFramingService: true, includeHangingPins: false, includeMats: false,
        designs: [{ sourceImage: { url: input.artworkUrl }, fitOptions: { style: "Outside" as const, canvas: "Paper" as const } }],
      },
    }],
  };
}
export type ArteloOrderBody = ReturnType<typeof buildArteloOrder>;

export class ArteloClient {
  constructor(private readonly key: string, private readonly fetchImpl: typeof fetch = fetch) {
    if (!key) throw new Error("ARTELO_API_KEY missing: refuse to accept paid orders"); // fail closed
  }

  private async call<T>(path: string, body?: unknown): Promise<{ status: number; data: T }> {
    const res = await this.fetchImpl(`${BASE}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${this.key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    return { status: res.status, data: (await res.json().catch(() => ({}))) as T };
  }

  /** Real landed cost for this address, including any usSalesTax. Creates nothing. */
  /** Creates nothing. Read usSalesTax and holidayFees here instead of assuming that they are 0. */
  async priceCheck(body: ArteloOrderBody): Promise<{ orderCosts: Record<string, number> }> {
    const r = await this.call<{ orderCosts: Record<string, number> }>("/orders/price-check", body);
    if (r.status !== 200 || !r.data.orderCosts) throw new Error(`ARTELO_PRICE_${r.status}`);
    return r.data;
  }

  /** The same orderId on every retry. A duplicate answers 400, so look the order up before giving up. */
  async createOnce(body: ArteloOrderBody): Promise<ArteloOrder> {
    const r = await this.call<ArteloOrder>("/orders/create", body);
    if (r.status >= 200 && r.status < 300 && r.data.id) return r.data;
    if (r.status === 400 || r.status === 409) {
      const existing = await this.findByOrderId(body.orderId);
      if (existing) return existing;
    }
    throw new Error(`ARTELO_CREATE_${r.status}`);
  }

  async findByOrderId(orderId: string): Promise<ArteloOrder | undefined> {
    const r = await this.call<ArteloOrder[] | { orders?: ArteloOrder[] }>(`/orders/get?name=${encodeURIComponent(orderId)}&limit=20`);
    const list = Array.isArray(r.data) ? r.data : (r.data.orders ?? []);
    return list.find((o) => o.orderId === orderId);
  }
}
