/**
 * Public contact and company facts. SUPPORT_EMAIL is a placeholder until Viking
 * confirms the live inbox. Flagged in the PR notes.
 */
export const SUPPORT_EMAIL = (process.env.SUPPORT_EMAIL || process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@posterlab.com").trim();

export const COMPANY = {
  legalName: "PosterLab AB",
  street: "Fornuddsvägen 91",
  country: "Sweden",
  founderName: "Viking",
} as const;

export function fillPublicPlaceholders(text: string): string {
  return text
    .replaceAll("{{SUPPORT_EMAIL}}", SUPPORT_EMAIL)
    .replaceAll("{{COMPANY_LEGAL_NAME}}", COMPANY.legalName)
    .replaceAll("{{COMPANY_CITY}}", "Stockholm")
    .replaceAll("viking@posterlab.ai", SUPPORT_EMAIL);
}
