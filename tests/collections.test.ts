import { describe, it, expect } from "vitest";
import { getCollectionForStyle, sceneForStyle, styleForScene, createHref, storefrontCollections } from "@/lib/collections";
import { flowsEnabled } from "@/lib/flows-mode";
import { validatePhotoPermission } from "@/lib/photo-permission";

describe("Storefront collections", () => {
  it("round-trips 15 unique style links to exactly one collection each", () => {
    const ids = new Set<string>();
    for (const c of storefrontCollections) {
      expect(c.styles).toHaveLength(5);
      for (const scene of c.styles) {
        const id = styleForScene(scene);
        expect(sceneForStyle(id)).toBe(scene);
        expect(getCollectionForStyle(id)).toBe(c);
        expect(createHref(scene)).toBe("/create?style=" + id);
        ids.add(id);
      }
    }
    expect(ids.size).toBe(15);
    expect(sceneForStyle("royal")?.id).toBe("D2");
    expect(sceneForStyle("D2")).toBeUndefined();
    expect(sceneForStyle("M6")).toBeUndefined();
  });

  it("separates permission from adult confirmation and tracking", () => {
    const data = new FormData();
    expect(() => validatePhotoPermission("gallery", data)).toThrow(/permission/);
    data.set("permission", "yes");
    validatePhotoPermission("C5", data);
    expect(() => validatePhotoPermission("M1", data)).toThrow(/adult/);
    data.set("adult", "yes");
    validatePhotoPermission("M1", data);
    expect(() => validatePhotoPermission("bad", data)).toThrow(/style/);
  });

  it("requires explicit local mode and no connected services", () => {
    const local = { NODE_ENV: "production" as const, POSTERLAB_FLOWS: "1" };
    expect(flowsEnabled({NODE_ENV: "test"})).toBe(false);
    expect(flowsEnabled(local)).toBe(true);
    for (const key of ["GEMINI_API_KEY", "VERCEL", "TOPAZ_API_KEY", "ARTELO_API_KEY", "STRIPE_SECRET_KEY",
      "BLOB_READ_WRITE_TOKEN", "NEXT_PUBLIC_ALLOW_INDEXING", "OPTIONAL_MEASUREMENT_ENABLED", "META_CAPI_ENABLED",
      "TURNSTILE_SECRET_KEY", "UPSTASH_REDIS_REST_URL", "RESEND_API_KEY", "ORDER_EMAIL_ENABLED"]) {
      expect(flowsEnabled({ ...local, [key]: "true" })).toBe(false);
    }
    expect(flowsEnabled({ ...local, GEMINI_API_KEY: " " })).toBe(false);
  });
});
