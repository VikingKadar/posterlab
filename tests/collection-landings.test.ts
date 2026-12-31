import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookies } from "next/headers";
import RootLayout from "@/app/layout";
import * as pets from "@/app/for-pets/page";
import * as men from "@/app/for-men/page";
import * as memorial from "@/app/pet-memorial-portrait/page";
import ContactPage from "@/app/contact/page";
import PrivacyPage from "@/app/privacy/page";
import sitemap from "@/app/sitemap";
import { CollectionPage } from "@/components/storefront/collection-page";
import { allowAnalyticsScripts } from "@/lib/analytics-url";
import { getCollectionForStyle } from "@/lib/collections";
import { remainingPreviews } from "@/lib/preview-availability";

let path: string;
let env: NodeJS.ProcessEnv;
vi.mock("@/lib/fonts", () => ({ newsreader: { variable: "" }, instrumentSans: { variable: "" } }));
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/lib/preview-availability", () => ({ remainingPreviews: vi.fn(async () => 2) }));
// Exercise the real gate without depending on the machine's provider configuration.
vi.mock("@/lib/flows-mode", async original => {
  const { flowsEnabled } = await original<typeof import("@/lib/flows-mode")>();
  return { flowsEnabled: () => flowsEnabled(env) };
});

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubEnv("POSTERLAB_STUDIO", "0");
  env = { NODE_ENV: "production" };
  path = "/";
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const routes = [
  { route: "/for-pets", page: pets, title: "Pet portraits", style: "gallery" },
  { route: "/for-men", page: men, title: "Portraits for him", style: "M2" },
  { route: "/pet-memorial-portrait", page: memorial, title: "Pet memorial portraits", style: "C1" },
];

describe.each(routes)("$route", ({ route, page, title, style }) => {
  it.each([{}, { POSTERLAB_FLOWS: "1", VERCEL: "1" },
    { POSTERLAB_FLOWS: "1", OPTIONAL_MEASUREMENT_ENABLED: "true" },
    { POSTERLAB_FLOWS: "1", NEXT_PUBLIC_ALLOW_INDEXING: "true" },
  ])("renders only the right public examples when the local flow is off %j", flags => {
    path = route;
    env = { ...env, ...flags };
    const html = renderToStaticMarkup(RootLayout({ children: page.default() }));
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain(`<h1>${title}</h1>`);
    expect(html).toContain("Photo uploads and orders are unavailable here.");
    expect(html.match(/Example portrait/g)).toHaveLength(5);
    for (const scene of getCollectionForStyle(style).styles) {
      expect(html).toContain(scene.name.replaceAll("&", "&amp;"));
    }
    expect(html).not.toMatch(/<form|type="file"|\/create|\/checkout|\/preview|free shipping|Valentine|\$\d/i);
    expect(html).toContain('href="#examples"');
    expect(html).toContain('id="examples"');
    for (const destination of [...routes.map(r => r.route), "/contact", "/privacy"]) {
      expect(html).toContain(`href="${destination}"`);
    }
    expect(html.match(/Your Privacy Choices<\/button>/g)).toHaveLength(1);
    expect(remainingPreviews).not.toHaveBeenCalled();
    expect(cookies).not.toHaveBeenCalled();
    expect(allowAnalyticsScripts("https://example.test" + route + "?utm_source=test")).toBe(false);
    expect(page.generateMetadata().description).toContain("browsing only");
  });

  it("preserves the five local choices, correct initial style, example and upload", async () => {
    path = route;
    env.POSTERLAB_FLOWS = "1";
    const picker = page.default();
    expect(picker.type).toBe(CollectionPage);
    expect(picker.props.styleId).toBe(style);
    const html = renderToStaticMarkup(RootLayout({ children: await CollectionPage(picker.props) }));
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toContain(`checked="" value="${style}"`);
    expect(html).toContain('type="file"');
    expect(html).toContain("Try an example instead");
    expect(html).toContain("Choose a photo");
    expect(html).toContain("This test uses a built-in photo effect");
    expect(html).not.toContain("browsing only");
    expect(remainingPreviews).toHaveBeenCalledTimes(1);
    expect(page.generateMetadata().description).toContain("No real orders");
  });

  it("keeps both modes out of search and avoids inherited holiday metadata", () => {
    for (const mode of ["0", "1"]) {
      env.POSTERLAB_FLOWS = mode;
      const meta = page.generateMetadata();
      expect(meta.robots).toEqual({ index: false, follow: false });
      expect(meta.title).toEqual({ absolute: title + " · Posterlab" });
      expect(meta.alternates?.canonical).toBe(route);
      expect(meta.openGraph).toEqual({ title: title + " · Posterlab", description: meta.description, url: route, images: [] });
      expect(meta.referrer).toBe("no-referrer");
      expect(JSON.stringify(meta)).not.toMatch(/Valentine|free shipping|\$\d/i);
    }
    expect(sitemap().map(row => new URL(row.url).pathname)).not.toContain(route);
  });
});

it("keeps ordinary navigation outside the galleries and resolves both help links", async () => {
  path = "/contact";
  const contact = renderToStaticMarkup(RootLayout({ children: ContactPage() }));
  expect(contact).toContain("Contact</h1>");
  expect(contact).toContain('href="mailto:');
  expect(contact).toContain('href="/create"');
  expect(contact).toContain("don’t pay again");
  expect(contact).not.toContain("We reply within");
  expect(contact).not.toContain("Order by January");
  path = "/privacy";
  const privacy = renderToStaticMarkup(await PrivacyPage());
  expect(privacy).toContain("Privacy Policy");
});
