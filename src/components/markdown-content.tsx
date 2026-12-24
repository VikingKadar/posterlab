import { markdownToHtml } from "@/lib/markdown";

export function MarkdownContent({ source, title }: { source: string; title?: string }) {
  return (
    <div className="markdown-body mx-auto max-w-3xl overflow-x-hidden px-5 py-10">
      {title ? <h1 className="font-serif text-h1 lg:text-h1-lg text-balance text-ink">{title}</h1> : null}
      {/* Trusted internal content only (content/pages/*.md). */}
      <div className="mt-4" dangerouslySetInnerHTML={{ __html: markdownToHtml(source, { skipTitle: title }) }} />
    </div>
  );
}
