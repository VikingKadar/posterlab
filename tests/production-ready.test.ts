import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { flattenAttributionForStripe, mergeTouches, touchFromSearch } from "@/lib/attribution";
import { cutoffPhase, cutoffSnapshot, digitalOnlyPublic } from "@/lib/cutoff";
import { buildOrderConfirmationEmail } from "@/lib/email";
import { SUPPORT_EMAIL } from "@/lib/site-config";
import type { PreviewJob } from "@/lib/types";

const ROOT = process.cwd();

describe("production readiness", () => {
  it("does not ship a root app directory that would hide src/app", () => {
    expect(existsSync(path.join(ROOT, "app"))).toBe(false);
    expect(existsSync(path.join(ROOT, "src/app/page.tsx"))).toBe(true);
  });

  it("excludes reference modules from the TypeScript build", () => {
    const tsconfig = JSON.parse(readFileSync(path.join(ROOT, "tsconfig.json"), "utf8")) as { exclude?: string[] };
    expect(tsconfig.exclude).toContain("reference");
  });

  it("uses the January 27 planning cutoff and keeps $29 hidden until February 4", () => {
    expect(cutoffPhase(new Date("2027-01-27T17:00:00Z"))).toBe("before_order_by");
    expect(cutoffPhase(new Date("2027-01-28T17:00:00Z"))).toBe("gift_reveal_window");
    expect(digitalOnlyPublic(new Date("2027-02-03T17:00:00Z"))).toBe(false);
    expect(digitalOnlyPublic(new Date("2027-02-04T17:00:00Z"))).toBe(true);
    expect(cutoffSnapshot(new Date("2026-12-24T17:00:00Z")).banner).toContain("January 27, 2027");
    expect(cutoffSnapshot(new Date("2026-12-24T17:00:00Z")).deliveryNote).not.toMatch(/can't guarantee|cannot guarantee/i);
  });

  it("keeps first-touch attribution and updates last touch", () => {
    const first = touchFromSearch("?utm_source=meta&utm_content=royal&fbclid=ClickOne&style=royal&angle=likeness", "/", 1000);
    const later = touchFromSearch("?utm_source=meta&utm_content=gallery&fbclid=ClickTwo&style=gallery", "/create", 2000);
    const merged = mergeTouches(first, first, later);
    expect(merged.firstTouch.utm_content).toBe("royal");
    expect(merged.lastTouch.utm_content).toBe("gallery");
    const flat = flattenAttributionForStripe(merged);
    expect(flat.utm_content).toBe("gallery");
    expect(flat.ft_utm_content).toBe("royal");
    expect(flat.fbclid).toBe("ClickTwo");
    expect(flat.ft_fbclid).toBe("ClickOne");
  });

  it("builds an order confirmation email with delivery timing and the support address", () => {
    const job = {
      id: "a".repeat(32),
      styleId: "royal",
      paidAt: "2026-12-24T12:00:00.000Z",
      shipping: { name: "Maya", email: "maya@example.com", street1: "1 Main", city: "Austin", state: "TX", zipcode: "78701", country: "US" },
      checkout: {
        mode: "mock",
        sessionId: "mock_cs_1",
        url: "/checkout/mock",
        eventId: "evt",
        selection: { frame: "black", pack: "single", digitalBump: false },
        amountCents: 9900,
      },
    } as PreviewJob;
    const email = buildOrderConfirmationEmail(job);
    expect(email.subject).toContain("confirmed");
    expect(email.text).toContain(SUPPORT_EMAIL);
    expect(email.text).toContain("Estimated arrival");
    expect(email.html).not.toContain("{{");
  });

  it("lists contact, excludes order status and keeps indexing off by default", async () => {
    const urls = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(urls).toContain("/contact");
    expect(urls).not.toContain("/order-status");
    const previous = process.env.NEXT_PUBLIC_ALLOW_INDEXING;
    delete process.env.NEXT_PUBLIC_ALLOW_INDEXING;
    const rules = robots();
    expect(JSON.stringify(rules)).toContain("disallow");
    if (previous === undefined) delete process.env.NEXT_PUBLIC_ALLOW_INDEXING;
    else process.env.NEXT_PUBLIC_ALLOW_INDEXING = previous;
  });

  it("does not leave SUPPORT_EMAIL placeholders in customer-facing copy sources", () => {
    const trust = readFileSync(path.join(ROOT, "src/components/trust-table.tsx"), "utf8");
    expect(trust.match(/Who answers/g)?.length ?? 0).toBe(1);
    const home = readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
    expect(home).toContain("SUPPORT_EMAIL");
    expect(home).not.toContain("{{SUPPORT_EMAIL}}");
  });
});
