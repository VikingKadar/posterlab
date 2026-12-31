/**
 * Minimal, dependency-free Markdown renderer for the trusted content in
 * content/pages/*.md and content/faq-schema.json. It is intentionally small:
 * headings, paragraphs, emphasis, links, code, lists and simple tables.
 */

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function inline(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
}

export function stripFrontmatter(markdown: string): string {
  if (!markdown.startsWith("---")) return markdown;
  const end = markdown.indexOf("\n---", 3);
  if (end === -1) return markdown;
  return markdown.slice(end + 4).replace(/^[\r\n]+/, "");
}

export function frontmatterField(markdown: string, key: string): string | undefined {
  if (!markdown.startsWith("---")) return undefined;
  const end = markdown.indexOf("\n---", 3);
  const head = end === -1 ? markdown : markdown.slice(0, end);
  const match = head.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match?.[1]?.trim();
}

export function markdownToHtml(markdown: string, options?: { skipTitle?: string }): string {
  let body = stripFrontmatter(markdown);
  if (options?.skipTitle) {
    body = body.replace(new RegExp(`^#\\s+${options.skipTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\n+`), "");
  }
  const lines = body.split(/\r?\n/);
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;

  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (trimmed === "") {
      closeList();
      i += 1;
      continue;
    }

    // Table block
    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test((lines[i + 1] ?? "").trim())) {
      closeList();
      const header = trimmed.split("|").map((cell) => cell.trim()).filter((cell) => cell !== "");
      i += 2; // skip separator row
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        rows.push((lines[i] ?? "").trim().split("|").map((cell) => cell.trim()).filter((cell) => cell !== ""));
        i += 1;
      }
      out.push('<div class="table-wrap"><table class="w-full min-w-0 border-collapse text-sm"><thead><tr>');
      for (const cell of header) out.push(`<th class="border-b border-rule px-2 py-2 text-left font-semibold">${inline(cell)}</th>`);
      out.push("</tr></thead><tbody>");
      for (const row of rows) {
        out.push("<tr>");
        row.forEach((cell, index) => {
          const label = header[index] ? ` data-label="${escapeHtml(header[index] ?? "")}"` : "";
          out.push(`<td class="border-b border-hairline px-2 py-2 align-top"${label}>${inline(cell)}</td>`);
        });
        out.push("</tr>");
      }
      out.push("</tbody></table></div>");
      continue;
    }

    if (/^#{1,6}\s/.test(trimmed)) {
      closeList();
      const level = trimmed.match(/^(#{1,6})/)![1]!.length;
      const text = trimmed.replace(/^#{1,6}\s+/, "");
      const cls =
        level === 1
          ? "font-serif text-h2 lg:text-h2-lg text-balance mt-8 mb-3"
          : level === 2
            ? "font-serif text-xl mt-8 mb-2"
            : "font-semibold mt-6 mb-2";
      out.push(`<h${level} class="${cls}">${inline(text)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      if (list !== "ul") {
        closeList();
        list = "ul";
        out.push('<ul class="list-disc pl-5 space-y-1 text-umber">');
      }
      out.push(`<li>${inline(trimmed.replace(/^[-*]\s+/, ""))}</li>`);
      i += 1;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (list !== "ol") {
        closeList();
        list = "ol";
        out.push('<ol class="list-decimal pl-5 space-y-1 text-umber">');
      }
      out.push(`<li>${inline(trimmed.replace(/^\d+\.\s+/, ""))}</li>`);
      i += 1;
      continue;
    }

    closeList();
    out.push(`<p class="text-umber leading-relaxed">${inline(trimmed)}</p>`);
    i += 1;
  }
  closeList();
  return out.join("\n");
}
