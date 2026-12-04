export interface MarkdownHeading {
  level: 1 | 2 | 3 | 4;
  text: string;
  id: string;
}

export interface SanitizedLink {
  href: string;
  isExternal: boolean;
  isSafe: boolean;
}

type TableAlign = "left" | "center" | "right" | null;

const CALLOUT_LABELS: Record<string, string> = {
  NOTE: "Ghi Chú",
  TIP: "Mẹo Hay",
  IMPORTANT: "Quan Trọng",
  WARNING: "Cảnh Báo",
  CAUTION: "Lưu Ý Khẩn",
};

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const TOKEN_OPEN = "\u0000MDT";
const TOKEN_CLOSE = "\u0000";

/** Escapes HTML special characters to prevent raw HTML or attribute injection. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Strips inline Markdown markers so heading slugs remain clean and predictable. */
export function stripInlineMarkdownForSlug(text: string): string {
  return text
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .trim();
}

/** Converts a Vietnamese or ASCII heading title into a deterministic URL fragment id. */
export function slugifyHeading(rawText: string): string {
  const plain = stripInlineMarkdownForSlug(rawText)
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return plain || "section";
}

function allocateHeadingId(rawText: string, usedIds: Map<string, number>): string {
  const base = slugifyHeading(rawText);
  const count = usedIds.get(base) ?? 0;
  usedIds.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

/** Validates and normalizes link targets, blocking javascript:, data:, and malformed URLs. */
export function sanitizeLinkUrl(rawUrl: string): SanitizedLink {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { href: "", isExternal: false, isSafe: false };
  if (CONTROL_CHAR_RE.test(trimmed) || /[\s"'<>`\\]/.test(trimmed)) {
    return { href: "", isExternal: false, isSafe: false };
  }

  if (trimmed.startsWith("#")) {
    const validAnchor = /^#[A-Za-z0-9._:/-]+$/.test(trimmed);
    return validAnchor
      ? { href: trimmed, isExternal: false, isSafe: true }
      : { href: "", isExternal: false, isSafe: false };
  }

  if (trimmed.startsWith("./") || trimmed.startsWith("../") || (trimmed.startsWith("/") && !trimmed.startsWith("//"))) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return { href: "", isExternal: false, isSafe: false };
    }
    return { href: trimmed, isExternal: false, isSafe: true };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if ((parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password) {
        return { href: parsed.href, isExternal: true, isSafe: true };
      }
    } catch {
      return { href: "", isExternal: false, isSafe: false };
    }
  }

  return { href: "", isExternal: false, isSafe: false };
}

function renderFormattedEscapedText(escaped: string): string {
  let out = escaped;
  out = out.replace(/\*\*\*([^\s*](?:[^*]*[^\s*])?)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(?<!\*)\*([^\s*](?:[^*]*[^\s*])?)\*(?!\*)/g, "<em>$1</em>");
  out = out.replace(/~~([^\s~](?:[^~]*[^\s~])?)~~/g, "<del>$1</del>");
  out = out.replace(/(^|\s)_([^\s_](?:[^_]*[^\s_])?)_(?=$|\s|[.,!?:;)])/g, "$1<em>$2</em>");
  return out;
}

function renderInlineWithTokens(raw: string, allowLinks: boolean, tokens: string[]): string {
  const pushToken = (html: string): string => {
    const idx = tokens.length;
    tokens.push(html);
    return `${TOKEN_OPEN}${idx}${TOKEN_CLOSE}`;
  };

  let working = raw;
  if (allowLinks) {
    // 1. Extract inline code spans before any other inline syntax so special chars stay literal.
    working = working.replace(/``([^`]+?)``|`([^`\n]+?)`/g, (_match, dbl: string | undefined, sgl: string | undefined) => {
      const codeText = dbl ?? sgl ?? "";
      return pushToken(`<code>${escapeHtml(codeText)}</code>`);
    });

    // 2. Extract images/links cleanly and sanitize every URL before escaping remaining text.
    working = working.replace(/!\[([^\]\n]*)\]\(([^)\n]+)\)/g, (_match, alt: string, rawSrc: string) => {
      const safe = sanitizeLinkUrl(rawSrc);
      const safeAlt = escapeHtml(alt.trim());
      if (!safe.isSafe || safe.href.startsWith("#")) {
        return pushToken(`<span class="md-unsafe-link">${safeAlt || "image"}</span>`);
      }
      return pushToken(
        `<img class="md-inline-img" src="${escapeHtml(safe.href)}" alt="${safeAlt}" loading="lazy">`
      );
    });

    working = working.replace(/\[([^\]\n]+)\]\(([^)\n]+)\)/g, (_match, label: string, rawHref: string) => {
      const safe = sanitizeLinkUrl(rawHref);
      const renderedLabel = renderInlineWithTokens(label, false, tokens);
      if (!safe.isSafe) {
        return pushToken(`<span class="md-unsafe-link" title="Liên kết bị chặn">${renderedLabel}</span>`);
      }
      const attrs = safe.isExternal
        ? `href="${escapeHtml(safe.href)}" target="_blank" rel="noopener noreferrer"`
        : `href="${escapeHtml(safe.href)}" class="md-anchor-link"`;
      return pushToken(`<a ${attrs}>${renderedLabel}</a>`);
    });
  }

  const html = renderFormattedEscapedText(escapeHtml(working));
  return restoreTokens(html, tokens);
}

function restoreTokens(text: string, tokens: readonly string[]): string {
  return text.replace(/\u0000MDT(\d+)\u0000/g, (_m, idxStr: string) => tokens[Number(idxStr)] ?? "");
}

/** Renders inline Markdown formatting safely with HTML escaping and link sanitization. */
export function renderInlineMarkdown(raw: string): string {
  return renderInlineWithTokens(raw.replaceAll("\u0000", ""), true, []);
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim();
  const stripped = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    if (ch === "\\" && stripped[i + 1] === "|") {
      current += "|";
      i += 1;
      continue;
    }
    if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(separatorLine: string, expectedCols: number): TableAlign[] | null {
  const trimmed = separatorLine.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return null;
  const parts = parseTableCells(trimmed);
  if (parts.length !== expectedCols || parts.length === 0) return null;
  const aligns: TableAlign[] = [];
  for (const part of parts) {
    if (!/^:?-{3,}:?$/.test(part)) return null;
    const left = part.startsWith(":");
    const right = part.endsWith(":");
    if (left && right) aligns.push("center");
    else if (right) aligns.push("right");
    else if (left) aligns.push("left");
    else aligns.push(null);
  }
  return aligns;
}

function isTableStart(lines: readonly string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const head = lines[index].trim();
  if (!head.includes("|")) return false;
  const headerCells = parseTableCells(head);
  if (headerCells.length < 2 && !head.startsWith("|")) return false;
  return parseTableAlignments(lines[index + 1], headerCells.length) !== null;
}

function isListLine(line: string): { indent: number; ordered: boolean; text: string } | null {
  const match = /^(\s*)(?:([-*+])|(\d+)\.)\s+(.*)$/.exec(line);
  if (!match) return null;
  return {
    indent: match[1].replace(/\t/g, "  ").length,
    ordered: Boolean(match[3]),
    text: match[4],
  };
}

function isBlockStart(lines: readonly string[], index: number): boolean {
  const line = lines[index];
  if (!line.trim()) return true;
  if (/^\s*(```|~~~)/.test(line)) return true;
  if (/^#{1,4}\s+/.test(line)) return true;
  if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return true;
  if (/^\s*>/.test(line)) return true;
  if (isListLine(line) !== null) return true;
  if (isTableStart(lines, index)) return true;
  return false;
}

interface ListFrame {
  indent: number;
  ordered: boolean;
  itemsHtml: string[];
}

function renderListBlock(lines: readonly string[], startIndex: number): { html: string; nextIndex: number } {
  const rootFrames: ListFrame[] = [];
  const openFrames: ListFrame[] = [];
  let i = startIndex;

  const closeTopFrame = () => {
    const popped = openFrames.pop();
    if (!popped) return;
    const tag = popped.ordered ? "ol" : "ul";
    const listHtml = `<${tag}>${popped.itemsHtml.join("")}</${tag}>`;
    const parent = openFrames[openFrames.length - 1];
    if (parent && parent.itemsHtml.length > 0) {
      const lastIdx = parent.itemsHtml.length - 1;
      parent.itemsHtml[lastIdx] = parent.itemsHtml[lastIdx].replace(/<\/li>$/, `${listHtml}</li>`);
    } else {
      rootFrames.push({ ...popped, itemsHtml: [listHtml] });
    }
  };

  while (i < lines.length) {
    const parsed = isListLine(lines[i]);
    if (!parsed) break;

    while (openFrames.length > 0 && parsed.indent < openFrames[openFrames.length - 1].indent) {
      closeTopFrame();
    }

    const top = openFrames[openFrames.length - 1];
    if (!top || parsed.indent > top.indent) {
      openFrames.push({ indent: parsed.indent, ordered: parsed.ordered, itemsHtml: [] });
    } else if (top.ordered !== parsed.ordered) {
      closeTopFrame();
      openFrames.push({ indent: parsed.indent, ordered: parsed.ordered, itemsHtml: [] });
    }

    let itemText = parsed.text;
    i += 1;
    // Merge soft continuation lines indented under the current list item.
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      /^\s{2,}\S/.test(lines[i]) &&
      !isBlockStart(lines, i)
    ) {
      itemText += ` ${lines[i].trim()}`;
      i += 1;
    }

    const active = openFrames[openFrames.length - 1];
    active.itemsHtml.push(`<li>${renderInlineMarkdown(itemText)}</li>`);
  }

  while (openFrames.length > 0) closeTopFrame();

  return {
    html: rootFrames.flatMap((f) => f.itemsHtml).join(""),
    nextIndex: i,
  };
}

function renderBlocks(markdown: string, usedIds: Map<string, number>): string {
  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replaceAll("\u0000", "");
  const lines = normalized.split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // 1. Fenced Code Blocks (``` or ~~~)
    const fenceMatch = /^\s*(```+|~~~+)\s*([^\s`~]*).*$/.exec(line);
    if (fenceMatch) {
      const fenceChar = fenceMatch[1][0];
      const fenceLen = fenceMatch[1].length;
      const lang = fenceMatch[2].replace(/[^A-Za-z0-9_+-]/g, "");
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const closeLine = lines[i].trim();
        if (closeLine.startsWith(fenceChar.repeat(fenceLen)) && /^([`~]+)\s*$/.test(closeLine)) {
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      const classAttr = lang ? ` class="language-${escapeHtml(lang)}"` : "";
      blocks.push(`<pre class="md-code-block"><code${classAttr}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    // 2. Headings h1..h4
    const headingMatch = /^(#{1,4})\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const rawTitle = headingMatch[2];
      const id = allocateHeadingId(rawTitle, usedIds);
      blocks.push(`<h${level} id="${escapeHtml(id)}" class="md-heading">${renderInlineMarkdown(rawTitle)}</h${level}>`);
      i += 1;
      continue;
    }

    // 3. Horizontal Rule
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(`<hr class="md-hr">`);
      i += 1;
      continue;
    }

    // 4. Tables
    if (isTableStart(lines, i)) {
      const headers = parseTableCells(lines[i]);
      const aligns = parseTableAlignments(lines[i + 1], headers.length) ?? headers.map(() => null);
      const thHtml = headers
        .map((cell, colIdx) => {
          const align = aligns[colIdx];
          const alignAttr = align ? ` style="text-align:${align}"` : "";
          return `<th${alignAttr}>${renderInlineMarkdown(cell)}</th>`;
        })
        .join("");

      const bodyRows: string[] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|") && !/^\s*(```|~~~)/.test(lines[i])) {
        const rowCells = parseTableCells(lines[i]);
        const tds = headers
          .map((_, colIdx) => {
            const align = aligns[colIdx];
            const alignAttr = align ? ` style="text-align:${align}"` : "";
            return `<td${alignAttr}>${renderInlineMarkdown(rowCells[colIdx] ?? "")}</td>`;
          })
          .join("");
        bodyRows.push(`<tr>${tds}</tr>`);
        i += 1;
      }

      blocks.push(
        `<div class="md-table-wrap"><table class="md-table"><thead><tr>${thHtml}</tr></thead><tbody>${bodyRows.join("")}</tbody></table></div>`
      );
      continue;
    }

    // 5. Blockquotes & GitHub-style Callouts
    if (/^\s*>/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      const firstLine = quoteLines[0]?.trim() ?? "";
      const calloutMatch = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i.exec(firstLine);
      if (calloutMatch) {
        const kind = calloutMatch[1].toUpperCase();
        const restFirst = calloutMatch[2].trim();
        const bodyLines = restFirst ? [restFirst, ...quoteLines.slice(1)] : quoteLines.slice(1);
        const innerHtml = renderBlocks(bodyLines.join("\n"), usedIds);
        const title = CALLOUT_LABELS[kind] ?? kind;
        blocks.push(
          `<blockquote class="md-callout md-callout-${kind.toLowerCase()}"><div class="md-callout-title">${escapeHtml(title)}</div>${innerHtml}</blockquote>`
        );
      } else {
        const innerHtml = renderBlocks(quoteLines.join("\n"), usedIds);
        blocks.push(`<blockquote class="md-blockquote">${innerHtml}</blockquote>`);
      }
      continue;
    }

    // 6. Ordered & Unordered Lists (with nesting)
    if (isListLine(line) !== null) {
      const listRes = renderListBlock(lines, i);
      blocks.push(listRes.html);
      i = listRes.nextIndex;
      continue;
    }

    // 7. Paragraphs
    const paraLines: string[] = [];
    while (i < lines.length && !isBlockStart(lines, i)) {
      paraLines.push(lines[i].trimEnd());
      i += 1;
    }
    if (paraLines.length > 0) {
      const rendered = paraLines
        .map((pl) => (pl.endsWith("  ") ? `${renderInlineMarkdown(pl.trim())} <br>` : renderInlineMarkdown(pl.trim())))
        .join(" ")
        .replace(/ <br> /g, "<br>");
      blocks.push(`<p>${rendered}</p>`);
    }
  }

  return blocks.join("\n");
}

/** Extracts h1..h4 headings and deterministic anchor ids from Markdown (ignoring fenced code). */
export function extractMarkdownHeadings(markdown: string): MarkdownHeading[] {
  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const usedIds = new Map<string, number>();
  const headings: MarkdownHeading[] = [];
  let activeFence: string | null = null;

  for (const line of lines) {
    if (activeFence) {
      const trimmed = line.trim();
      if (trimmed.startsWith(activeFence) && /^([`~]+)\s*$/.test(trimmed)) {
        activeFence = null;
      }
      continue;
    }
    const fenceMatch = /^\s*(```+|~~~+)/.exec(line);
    if (fenceMatch) {
      activeFence = fenceMatch[1];
      continue;
    }
    const headingMatch = /^(#{1,4})\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const rawTitle = headingMatch[2];
      headings.push({
        level,
        text: stripInlineMarkdownForSlug(rawTitle),
        id: allocateHeadingId(rawTitle, usedIds),
      });
    }
  }

  return headings;
}

/** Renders Markdown text into sanitized, XSS-safe HTML with deterministic heading anchors. */
export function renderMarkdownToHtml(markdown: string): string {
  return renderBlocks(markdown, new Map<string, number>());
}
