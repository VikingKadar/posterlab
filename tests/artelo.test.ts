import { afterEach, describe, expect, it } from "vitest";
import { buildArteloCreateOrder, createArteloOrder, resolveArteloMode } from "@/lib/artelo";
import type { ShippingAddress } from "@/lib/types";

const shipping: ShippingAddress = {
  name: "Maya Chen",
  email: "maya@example.com",
  street1: "1842 Larkin St",
  city: "San Francisco",
  state: "CA",
  zipcode: "94109",
  country: "US",
};

const originalKey = process.env.ARTELO_API_KEY;
const originalLive = process.env.ARTELO_ALLOW_LIVE_ORDERS;

afterEach(() => {
  restore("ARTELO_API_KEY", originalKey);
  restore("ARTELO_ALLOW_LIVE_ORDERS", originalLive);
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

const base = {
  orderId: "plabc",
  createdAt: "2026-12-21T00:00:00.000Z",
  shipping,
  artworkUrl: "https://prints.example/signed-master.jpg",
  isTestOrder: true,
  styleName: "The Gallery",
};

describe("artelo orders", () => {
  it("sends the locked $99 single Black frame with Artelo's BlackOak enum", () => {
    delete process.env.ARTELO_API_KEY;
    delete process.env.ARTELO_ALLOW_LIVE_ORDERS;
    expect(resolveArteloMode()).toEqual({ mode: "mock", isTestOrder: true });

    const body = buildArteloCreateOrder({ ...base, selection: { frame: "black", pack: "single", digitalBump: false } });
    expect(body.total).toBe(99);
    expect(body.currency).toBe("USD");
    expect(body.isTestOrder).toBe(true);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.unitPrice).toBe(99);
    expect(body.items[0]?.quantity).toBe(1);
    expect(body.items[0]?.productInfo).toMatchObject({
      catalogProductId: "IndividualArtPrint",
      size: "x12x16",
      orientation: "Vertical",
      frameColor: "BlackOak",
      paperType: "MattePoster",
      includeFramingService: true,
      includeMats: false,
    });
    expect(body.items[0]?.productInfo.designs[0]?.sourceImage.url).toBe("https://prints.example/signed-master.jpg");
  });

  it("maps Natural Oak, the +$15 digital bump ($114 total) and one 2-pack line quantity 2 at $74.50 each", () => {
    const digital = buildArteloCreateOrder({
      ...base,
      selection: { frame: "oak", pack: "single", digitalBump: true },
    });
    expect(digital.total).toBe(114);
    expect(digital.items[0]?.unitPrice).toBe(99);
    expect(digital.items[0]?.productInfo.frameColor).toBe("NaturalOak");

    const pair = buildArteloCreateOrder({
      ...base,
      selection: { frame: "black", pack: "two_pack", digitalBump: false },
    });
    expect(pair.total).toBe(149);
    expect(pair.items).toHaveLength(1);
    expect(pair.items[0]?.quantity).toBe(2);
    expect(pair.items[0]?.unitPrice).toBe(74.5);
  });

  it("mocks unless a key is set, keeps test mode by default and refuses non-public artwork in API mode", async () => {
    delete process.env.ARTELO_API_KEY;
    const mocked = await createArteloOrder(
      buildArteloCreateOrder({
        ...base,
        artworkUrl: "http://localhost:3000/print.jpg",
        selection: { frame: "black", pack: "single", digitalBump: false },
      }),
    );
    expect(mocked).toMatchObject({ mode: "mock", status: "Ignored", isTestOrder: true });

    process.env.ARTELO_API_KEY = "test-key";
    expect(resolveArteloMode()).toEqual({ mode: "api", isTestOrder: true });
    process.env.ARTELO_ALLOW_LIVE_ORDERS = "true";
    expect(resolveArteloMode()).toEqual({ mode: "api", isTestOrder: false });
    process.env.ARTELO_ALLOW_LIVE_ORDERS = "false";

    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    await expect(
      createArteloOrder(
        buildArteloCreateOrder({
          ...base,
          artworkUrl: "http://localhost:3000/print.jpg",
          selection: { frame: "black", pack: "single", digitalBump: false },
        }),
        fetchImpl,
      ),
    ).rejects.toThrow(/publicly reachable/);
    expect(called).toBe(false);
  });

  it("sends isTestOrder=false only when both a key and the explicit live flag are present", async () => {
    process.env.ARTELO_API_KEY = "test-key";
    process.env.ARTELO_ALLOW_LIVE_ORDERS = "false";
    let seen: Record<string, unknown> | null = null;
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      seen = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ id: "order-1", status: "Received", orderId: "plabc" }), { status: 200 });
    }) as typeof fetch;
    const result = await createArteloOrder(
      buildArteloCreateOrder({ ...base, selection: { frame: "oak", pack: "single", digitalBump: false } }),
      fetchImpl,
    );
    expect(result).toMatchObject({ mode: "api", id: "order-1", isTestOrder: true });
    expect(seen).toMatchObject({ isTestOrder: true, total: 99 });
    process.env.ARTELO_ALLOW_LIVE_ORDERS = "true";
    await createArteloOrder(buildArteloCreateOrder({ ...base, isTestOrder: true, selection: { frame: "black", pack: "single", digitalBump: false } }), fetchImpl);
    expect(seen).toMatchObject({ isTestOrder: true });
  });
});
