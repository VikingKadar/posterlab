import { offers } from "@/lib/catalog";
import merchant from "../content/growth/merchant.json";
import pins from "../content/growth/pins.json";

const origin = "https://posterlab.ai";
const productCopy: Record<string, { title: string; description: string }> = merchant;

export function merchantDraft() {
  return offers.map((offer) => ({
    id: offer.sku,
    structured_title: "trained_algorithmic_media:" + productCopy[offer.sku].title,
    structured_description: "trained_algorithmic_media:" + productCopy[offer.sku].description,
    google_product_category: "500044",
    product_type: "Home Decor > Wall Art > Custom Pet Portraits > Framed Portraits",
    price: (offer.price / 100).toFixed(2) + " USD",
    availability: "out_of_stock",
    condition: "new",
    identifier_exists: "no",
    brand: "PosterLab",
    size: "12 x 16 in",
    "shipping(country:price)": "US:0.00 USD",
    return_policy_label: "custom-damage-14d",
    multipack: offer.count === 2 ? "2" : "",
    is_bundle: "yes",
    link: origin + offer.path,
    image_link: origin + offer.image,
  }));
}

export function pinterestDraft() {
  return pins.map((pin) => {
    const link = new URL(pin.path, origin);
    link.search = new URLSearchParams({
      utm_source: "pinterest",
      utm_medium: "organic",
      utm_campaign: "valentines_2027",
      utm_content: "pin_" + pin.id,
    }).toString();
    return {
      Title: pin.title,
      "Media URL": "",
      "Pinterest board": pin.board,
      Thumbnail: "",
      Description: pin.description,
      Link: link.href,
      "Publish date": pin.utc.slice(0, -1),
      Keywords: pin.keywords,
    };
  });
}

// Preserve the source UTC instants and render the calendar in US Eastern time.
export function calendarDraft() {
  const eastern = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short",
  });
  const bulk = pinterestDraft();
  return pins.map((pin, index) => ({
    ID: pin.id,
    Status: "HOLD",
    "Publish time (ET)": eastern.format(new Date(pin.utc)),
    "Publish time (UTC)": pin.utc,
    Board: pin.board,
    Title: pin.title,
    Description: pin.description,
    "Visual direction": pin.visual,
    Link: bulk[index].Link,
    Keywords: pin.keywords,
  }));
}

export function delimited(rows: Record<string, string>[], delimiter: "," | "\t") {
  const headers = Object.keys(rows[0]);
  const encode = (field: string) => {
    if (/[\r\n\t]/.test(field)) throw new Error("Unexpected line break or tab in export");
    return delimiter === "," && /[",]/.test(field) ? '"' + field.replaceAll('"', '""') + '"' : field;
  };
  return [headers, ...rows.map((row) => headers.map((header) => row[header]))]
    .map((fields) => fields.map(encode).join(delimiter)).join("\n") + "\n";
}
