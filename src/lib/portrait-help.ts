import { formatUsd, PRODUCT } from "@/lib/product";

const single = formatUsd(PRODUCT.basePriceCents);
const pair = formatUsd(PRODUCT.twoPackPriceCents);
const file = formatUsd(PRODUCT.digitalBumpCents);

export const portraitHelp = {
  price: `One framed portrait is ${single}. Two matching copies are ${pair}. Add a digital file for ${file} per order.`,
  dog: "Take the photo at your dog’s eye level near a window.",
  cat: "Photograph your cat with both ears in the frame.",
};
