import type { ShippingAddress } from "@/lib/types";

/** Deliberately undeliverable. Used only in the isolated local photo study. */
export const testShipping: ShippingAddress = {
  name: "Test Recipient",
  email: "recipient@example.invalid",
  street1: "123 Sample Street",
  city: "Test City",
  state: "CA",
  zipcode: "00000",
  country: "US",
};
