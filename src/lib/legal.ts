/**
 * Turns the legal drafts in docs/legal (Markdown) into what the public pages
 * show. The drafts carry notes that are for the founder and the lawyer, not
 * for readers, so this:
 *
 *  - takes the "DRAFT" block off the top (the page shows its own banner) and
 *    reads the "Last updated" date out of it
 *  - drops `[BUILD NOTE …]` and stand-alone `[LAWYER: …]` / `[CONFIRM …]` notes
 *  - replaces the same markers inside a sentence with "[to be confirmed]"
 *  - says "To be confirmed in legal review." under a heading left empty
 *  - points links between the drafts at the site's own pages
 *
 * It understands only the Markdown the drafts use: headings, paragraphs,
 * lists (one level of nesting), tables, bold, links and inline code.
 */
export const LEGAL_DOCS = {
  terms: { file: "terms.md", path: "/terms", label: "Terms" },
  privacy: { file: "privacy.md", path: "/privacy", label: "Privacy" },
  safety: { file: "safety.md", path: "/safety", label: "Safety" },
  guidelines: { file: "community-guidelines.md", path: "/guidelines", label: "Community guidelines" },
} as const;
export type LegalDoc = keyof typeof LEGAL_DOCS;

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; href: string; children: Inline[] };

export type ListItem = { content: Inline[]; children: ListItem[] };
export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; content: Inline[]; id: string }
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "list"; ordered: boolean; items: ListItem[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

export type LegalPage = { title: string; updated: string | null; blocks: Block[] };

const NOTE = /`\[(?:LAWYER|BUILD NOTE|CONFIRM)\b[^`]*\]`/g;
export const TO_CONFIRM = "[to be confirmed]";

function linkTarget(href: string) {
  const doc = Object.values(LEGAL_DOCS).find((d) => d.file === href);
  return doc ? doc.path : href;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push({ kind: "text", text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "bold", children: parseInline(m[1]) });
    else if (m[2] !== undefined) out.push({ kind: "code", text: m[2] });
    else {
      const href = linkTarget(m[4]);
      // Only our own pages and web links; anything else stays as plain text.
      if (/^(\/|https:\/\/|mailto:)/.test(href))
        out.push({ kind: "link", href, children: parseInline(m[3]) });
      else out.push({ kind: "text", text: m[3] });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const plain = (nodes: Inline[]): string =>
  nodes.map((n) => ("text" in n ? n.text : plain(n.children))).join("");

function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Removes the founder's and lawyer's notes (see the top of this file). */
export function stripNotes(markdown: string) {
  const blocks = markdown.split(/\n{2,}/);
  const kept: string[] = [];
  for (const block of blocks) {
    // A paragraph that is nothing but notes goes entirely.
    if (block.replace(NOTE, "").trim() === "" && NOTE.test(block)) {
      NOTE.lastIndex = 0;
      continue;
    }
    NOTE.lastIndex = 0;
    kept.push(
      block
        .replace(NOTE, TO_CONFIRM)
        .replace(/`\[CONTACT EMAIL\]`/g, "[contact email to be confirmed]")
        // Marker-only list items, and doubled markers, read badly.
        .replace(new RegExp(`(\\${TO_CONFIRM}\\s*){2,}`, "g"), `${TO_CONFIRM} `),
    );
  }
  return kept.join("\n\n");
}

function cells(line: string) {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => parseInline(c.trim()));
}

export function parseLegal(markdown: string): LegalPage {
  let source = markdown.replace(/\r\n/g, "\n");

  // The draft block at the top: a run of "> " lines.
  let updated: string | null = null;
  const banner = /^(?:>.*\n)+/.exec(source);
  if (banner) {
    updated = /Last updated:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/.exec(banner[0])?.[1] ?? null;
    source = source.slice(banner[0].length);
  }
  source = stripNotes(source);

  const blocks: Block[] = [];
  const lines = source.split("\n");
  let i = 0;
  const isListLine = (l: string) => /^\s*(?:[-*]|\d+\.)\s+/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i++;
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const content = parseInline(heading[2].trim());
      blocks.push({
        kind: "heading",
        level: heading[1].length as 1 | 2 | 3,
        content,
        id: slug(plain(content)),
      });
      i++;
      continue;
    }

    if (line.trim().startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++]);
      const body = rows.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
      blocks.push({ kind: "table", head: cells(body[0]), rows: body.slice(1).map(cells) });
      continue;
    }

    if (isListLine(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: ListItem[] = [];
      // An item runs until the next marker; deeper indentation nests.
      while (i < lines.length && (isListLine(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        const m = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (!m) {
          // A wrapped line: belongs to the item (or sub-item) above.
          const target = items[items.length - 1];
          const last = target?.children[target.children.length - 1] ?? target;
          if (last) last.content = parseInline(`${plain(last.content)} ${lines[i].trim()}`);
          i++;
          continue;
        }
        const item: ListItem = { content: [], children: [] };
        let text = m[2];
        const nested = m[1].length >= 2 && items.length > 0;
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !isListLine(lines[i])) {
          text += ` ${lines[i].trim()}`;
          i++;
        }
        item.content = parseInline(text);
        if (nested) items[items.length - 1].children.push(item);
        else items.push(item);
      }
      const real = items.filter((it) => plain(it.content).trim() !== TO_CONFIRM || it.children.length);
      if (real.length) blocks.push({ kind: "list", ordered, items: real });
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^#{1,3}\s/.test(lines[i]) &&
      !lines[i].trim().startsWith("|") &&
      !isListLine(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    const text = para.join(" ");
    if (text.trim() !== TO_CONFIRM) blocks.push({ kind: "paragraph", content: parseInline(text) });
  }

  // A heading with nothing under it had only notes: say so.
  const filled: Block[] = [];
  blocks.forEach((block, index) => {
    filled.push(block);
    if (block.kind !== "heading" || block.level === 1) return;
    const next = blocks[index + 1];
    if (!next || (next.kind === "heading" && next.level <= block.level)) {
      filled.push({
        kind: "paragraph",
        content: [{ kind: "text", text: "To be confirmed in legal review." }],
      });
    }
  });

  const first = filled.find((b) => b.kind === "heading" && b.level === 1);
  const title = first && first.kind === "heading" ? plain(first.content) : "Spuds";
  return { title, updated, blocks: filled.filter((b) => b !== first) };
}

/** "2026-12-21" -> "December 21, 2026" */
export function formatUpdated(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
