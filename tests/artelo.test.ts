import { afterEach, describe, expect, it } from "vitest";
import {
  buildArteloCreateOrder,
  createArteloOrder,
  resolveArteloMode,
} from "@/lib/artelo";
import { PRODUCT } from "@/lib/product";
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
const originalBase = process.env.PRINT_IMAGE_PUBLIC_BASE_URL;

afterEach(() => {
  restore("ARTELO_API_KEY", originalKey);
  restore("ARTELO_ALLOW_LIVE_ORDERS", originalLive);
  restore("PRINT_IMAGE_PUBLIC_BASE_URL", originalBase);
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

describe("artelo orders", () => {
  it("builds one framed 12×16 at $89 and stays a test order by default", () => {
    delete process.env.ARTELO_API_KEY;
    delete process.env.ARTELO_ALLOW_LIVE_ORDERS;
    expect(resolveArteloMode()).toEqual({ mode: "mock", isTestOrder: true });

    const body = buildArteloCreateOrder({
      orderId: "plabc",
      createdAt: "2026-12-17T00:00:00.000Z",
      shipping,
      artworkUrl: "https://prints.example/file.jpg",
      isTestOrder: true,
    });
    expect(body.total).toBe(89);
    expect(body.currency).toBe("USD");
    expect(body.isTestOrder).toBe(true);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.unitPrice).toBe(PRODUCT.priceUsd);
    expect(body.items[0]?.productInfo).toMatchObject({
      catalogProductId: "IndividualArtPrint",
      size: "x12x16",
      orientation: "Vertical",
      frameColor: "NaturalOak",
      paperType: "MattePoster",
      includeFramingService: true,
    });
    expect(body.items[0]?.productInfo.designs[0]?.sourceImage.url).toBe("https://prints.example/file.jpg");
  });

  it("mocks the order unless a key is set, and refuses localhost artwork for a real call", async () => {
    delete process.env.ARTELO_API_KEY;
    const mocked = await createArteloOrder(
      buildArteloCreateOrder({
        orderId: "plabc",
        createdAt: "2026-12-17T00:00:00.000Z",
        shipping,
        artworkUrl: "http://localhost:3000/print.jpg",
        isTestOrder: false,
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
          orderId: "plabc",
          createdAt: "2026-12-17T00:00:00.000Z",
          shipping,
          artworkUrl: "http://localhost:3000/print.jpg",
          isTestOrder: true,
        }),
        fetchImpl,
      ),
    ).rejects.toThrow(/publicly reachable/);
    expect(called).toBe(false);
  });
});
