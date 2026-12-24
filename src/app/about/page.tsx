import type { Metadata } from "next";
import { MarkdownContent } from "@/components/markdown-content";
import { readPageMarkdown } from "@/lib/content";
import { frontmatterField } from "@/lib/markdown";

export const metadata: Metadata = { title: "About Posterlab", alternates: { canonical: "/about" } };

export default async function AboutPage() {
  const source = await readPageMarkdown("about.md");
  return <MarkdownContent source={source} title={frontmatterField(source, "title") ?? "About Posterlab"} />;
}
