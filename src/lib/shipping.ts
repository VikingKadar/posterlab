import { AppError } from "@/lib/errors";
import type { ShippingAddress } from "@/lib/types";

const US_STATE_CODES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "IA", "ID", "IL", "IN",
  "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ",
  "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA",
  "WI", "WV", "WY",
]);

export const US_STATES: { code: string; name: string }[] = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"],
  ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"],
  ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"],
  ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
  ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"],
  ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"],
  ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
].map(([code, name]) => ({ code, name }));

export function parseShippingAddress(input: unknown): ShippingAddress {
  if (!input || typeof input !== "object") {
    throw new AppError("Add a US shipping address.");
  }
  const record = input as Record<string, unknown>;
  const name = clean(record.name, 80);
  const email = clean(record.email, 120);
  const street1 = clean(record.street1, 120);
  const street2 = optional(record.street2, 120);
  const city = clean(record.city, 80);
  const state = clean(record.state, 40).toUpperCase();
  const zipcode = clean(record.zipcode, 10);
  const country = clean(record.country ?? "US", 2).toUpperCase();
  const phone = optional(record.phone, 30);

  if (name.length < 2) throw new AppError("Enter the recipient's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("Enter a valid email.");
  if (street1.length < 3) throw new AppError("Enter a street address.");
  if (city.length < 2) throw new AppError("Enter a city.");
  if (!US_STATE_CODES.has(state)) throw new AppError("Choose a US state.");
  if (!/^\d{5}(-\d{4})?$/.test(zipcode)) throw new AppError("Enter a 5-digit US ZIP code.");
  if (country !== "US") throw new AppError("This shop ships inside the United States only.");

  return {
    name,
    email,
    phone,
    street1,
    street2,
    city,
    state,
    zipcode,
    country: "US",
  };
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function optional(value: unknown, max: number): string | undefined {
  const text = clean(value, max);
  return text.length > 0 ? text : undefined;
}

type LooseAddress = {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
};

export function shippingFromStripeFields(input: {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: LooseAddress | null;
}): ShippingAddress {
  return parseShippingAddress({
    name: input.name ?? "",
    email: input.email ?? "",
    phone: input.phone ?? "",
    street1: input.address?.line1 ?? "",
    street2: input.address?.line2 ?? "",
    city: input.address?.city ?? "",
    state: input.address?.state ?? "",
    zipcode: input.address?.postal_code ?? "",
    country: input.address?.country ?? "",
  });
}
