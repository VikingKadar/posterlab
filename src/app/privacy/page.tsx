import type { Metadata } from "next";
import { MarkdownContent } from "@/components/markdown-content";
import { readPageMarkdown } from "@/lib/content";
import { frontmatterField } from "@/lib/markdown";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default async function PrivacyPage() {
  const source = await readPageMarkdown("privacy.md");
  return <MarkdownContent source={source} title={frontmatterField(source, "title") ?? "Privacy Policy"} />;
}
