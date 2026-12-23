import { quoteOrder, type PackId } from "@/lib/product";

function portraitOffer(pack: PackId, digital: boolean) {
  const pair = pack === "two_pack";
  const suffix = (pair ? "two-pack" : "single") + (digital ? "-digital" : "");
  const sku = "PL-1216-" + suffix.toUpperCase();
  const slug = "custom-pet-portrait-" + suffix;
  const quote = quoteOrder({ frame: "black", pack, digitalBump: digital });
  return {
    sku, slug, pack, digital,
    path: "/products/" + slug,
    image: "/images/products/" + sku.toLowerCase() + ".jpg",
    name: (pair ? "Two matching framed pet portraits" : "Framed pet portrait") + (digital ? " with digital file" : ""),
    description: (pair
      ? "Two 12×16″ copies of the same portrait, in the same frame finish, shipped to one US address."
      : "One 12×16″ portrait of your dog or cat in your choice of Black or Natural Oak.") +
      (digital ? " Includes one high-resolution digital file of the artwork." : " Digital file sold separately."),
    price: quote.amountCents,
    count: quote.frameCount,
    shortName: (pair ? "Two matching portraits" : "One portrait") + (digital ? " + file" : ""),
  };
}

export const offers = [
  portraitOffer("single", false),
  portraitOffer("single", true),
  portraitOffer("two_pack", false),
  portraitOffer("two_pack", true),
];

export type PortraitOffer = (typeof offers)[number];

export function findOffer(slug: unknown) {
  return offers.find((offer) => offer.slug === slug);
}

// A landing URL is not consent to buy a digital file.
export function previewSelection(offer: PortraitOffer | undefined) {
  return { frame: "black" as const, pack: offer?.pack ?? "single", digitalBump: false };
}
