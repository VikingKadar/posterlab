import type { Metadata } from "next";
import { MarkdownContent } from "@/components/markdown-content";
import { readPageMarkdown } from "@/lib/content";
import { frontmatterField } from "@/lib/markdown";

export const metadata: Metadata = { title: "Terms of Service", alternates: { canonical: "/terms" } };

export default async function TermsPage() {
  const source = await readPageMarkdown("terms.md");
  return <MarkdownContent source={source} title={frontmatterField(source, "title") ?? "Terms of Service"} />;
}
