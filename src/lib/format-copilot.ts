export type CopilotInlineToken =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; text: string; href: string };

export type CopilotBlock =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "ol"; items: string[] }
  | { type: "ul"; items: string[] }
  | { type: "paragraph"; text: string }
  | { type: "code"; lang?: string; text: string };

function isSafeLink(href: string): boolean {
  const clean = href.trim();
  return clean.startsWith("/") || /^https?:\/\//i.test(clean);
}

/**
 * Normalizes LLM output where numbered list items or headings were emitted
 * inline on one line (e.g. `...dikhein: 1. **A** 2. **B** 3. **C**`).
 */
export function normalizeCopilotMarkdown(raw: string): string {
  let out = raw.replace(/\r\n/g, "\n").trim();
  if (!out) return "";

  // Break `intro: 1. **First item**` onto a dedicated list line.
  out = out.replace(/([:?!.])\s+(1\.\s+(?:\*\*|["'`\[A-Za-z]))/g, "$1\n\n$2");
  // Break inline `... 2. **Second item**`, `... 3. Item` inside lists onto new lines
  // without breaking decimal numbers like `3.5` or dimensions.
  out = out.replace(/([^\n\d])\s+((?:[2-9]|[1-9]\d)\.\s+(?:\*\*|["'`\[A-Za-z]))/g, "$1\n$2");
  // Break inline bullet markers like `: - Item` or `) • Item`.
  out = out.replace(/([:.)\]])\s+(?:•|-|\*)\s+(?=\*\*|[A-Za-z])/g, "$1\n- ");

  return out;
}

/**
 * Parses normalized Copilot Markdown into structured heading, list, code, and paragraph blocks.
 */
export function parseCopilotBlocks(raw: string): CopilotBlock[] {
  const normalized = normalizeCopilotMarkdown(raw);
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const blocks: CopilotBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", lang, text: codeLines.join("\n") });
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length <= 2 ? 2 : 3,
        text: headingMatch[2].trim()
      });
      i += 1;
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = cur.match(/^\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Unordered list
    if (/^(?:[-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = cur.match(/^(?:[-*•])\s+(.+)$/);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Paragraph (consume consecutive non-special lines)
    const para: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (!cur || cur.startsWith("```") || /^#{1,3}\s+/.test(cur) || /^\d+\.\s+/.test(cur) || /^(?:[-*•])\s+/.test(cur)) {
        break;
      }
      para.push(cur);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: para.join(" ") });
  }

  return blocks;
}

/**
 * Parses inline markdown tokens (`**bold**`, `*italic*`, `` `code` ``, `[label](url)`).
 */
export function parseInlineTokens(text: string): CopilotInlineToken[] {
  const tokens: CopilotInlineToken[] = [];
  const pattern = /(\[([^\]]+)\]\(((?:\([^)\s]*\)|[^)\s])+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\n]+)\*)/g;
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: "text", text: text.slice(lastIndex, idx) });
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      if (isSafeLink(match[3])) {
        tokens.push({ type: "link", text: match[2], href: match[3] });
      } else {
        tokens.push({ type: "text", text: match[2] });
      }
    } else if (match[4] !== undefined) {
      tokens.push({ type: "code", text: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ type: "bold", text: match[5] });
    } else if (match[6] !== undefined) {
      tokens.push({ type: "italic", text: match[6] });
    }

    lastIndex = idx + match[0].length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: "text", text: text.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ type: "text", text }];
}
