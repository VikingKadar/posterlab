import type { Metadata } from "next";
import { MarkdownContent } from "@/components/markdown-content";
import { readPageMarkdown } from "@/lib/content";
import { frontmatterField } from "@/lib/markdown";

export const metadata: Metadata = { title: "Shipping & Returns", alternates: { canonical: "/shipping-returns" } };

export default async function ShippingReturnsPage() {
  const source = await readPageMarkdown("shipping-returns.md");
  return <MarkdownContent source={source} title={frontmatterField(source, "title") ?? "Shipping & Returns"} />;
}
