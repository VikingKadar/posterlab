export type Caption = { name: string; years: string };
export type InscriptionIssue = { field: "memorialName" | "memorialYears"; message: string };

// The same constraints apply before uploading and before rendering the print.
export function readInscription(name = "", years = ""): { value: Caption | null } | InscriptionIssue {
  name = name.normalize("NFC").trim();
  years = years.trim().replace(/\s*[-–—]\s*/g, "–");
  if (!name && !years) return { value: null };
  if (Array.from(name).length > 26 || /[^\p{L}\p{M}\p{N} &'’.\-]/u.test(name)) {
    return { field: "memorialName", message: "Use up to 26 letters, numbers, spaces or simple punctuation in the name." };
  }
  if (years && !/^\d{4}(?:–\d{4})?$/.test(years)) {
    return { field: "memorialYears", message: "Enter a year or a range like 2010–2025." };
  }
  const [first, last] = years.split("–");
  if (last && last < first) return { field: "memorialYears", message: "Enter the earlier year first." };
  return { value: { name, years } };
}
