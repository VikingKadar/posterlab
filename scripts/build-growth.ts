import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { calendarDraft, delimited, merchantDraft, pinterestDraft } from "./growth";

const output = "build/growth";
const merchant = merchantDraft();
const pinterest = pinterestDraft();
for (const row of merchant) {
  if (!existsSync("public" + new URL(row.image_link).pathname)) throw new Error("Missing sample image for " + row.id);
}
mkdirSync(output, { recursive: true });
writeFileSync(output + "/merchant-HOLD.tsv", delimited(merchant, "\t"));
writeFileSync(output + "/pinterest-bulk-HOLD.csv", delimited(pinterest, ","));
writeFileSync(output + "/pinterest-calendar-HOLD.csv", delimited(calendarDraft(), ","));
console.log(`HOLD • ${merchant.length} offers and ${pinterest.length} Pins written to ${output}. Nothing uploaded.`);
if (pinterest.some((pin) => Date.parse(pin["Publish date"] + "Z") <= Date.now())) {
  console.warn("The calendar includes past slots. Reschedule before use.");
}
