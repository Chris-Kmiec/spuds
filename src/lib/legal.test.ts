import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCS, formatUpdated, parseInline, parseLegal, stripNotes, type Block, type Inline } from "./legal";

const text = (nodes: Inline[]): string =>
  nodes.map((n) => ("text" in n ? n.text : text(n.children))).join("");
const blockText = (b: Block): string =>
  b.kind === "heading" || b.kind === "paragraph"
    ? text(b.content)
    : b.kind === "list"
      ? b.items.map((i) => text(i.content) + " " + i.children.map((c) => text(c.content)).join(" ")).join(" ")
      : [b.head, ...b.rows].flat().map(text).join(" ");

describe("parseLegal", () => {
  const page = parseLegal(
    [
      "> **DRAFT FOR LEGAL REVIEW, NOT IN EFFECT**",
      ">",
      "> Last updated: 2026-12-21",
      "",
      "# Spuds Terms",
      "",
      "Intro with a [link](safety.md) and **bold** and `code`.",
      "",
      "## 1. First",
      "",
      "- one",
      "- two wraps",
      "  onto a second line",
      "  - nested",
      "",
      "| A | B |",
      "| --- | --- |",
      "| 1 | **2** |",
      "",
      "## 2. Only notes",
      "",
      "`[LAWYER: the whole section.]`",
      "",
      "## 3. Mixed",
      "",
      "You must be `[LAWYER: minimum",
      "age]` years old. Email `[CONTACT EMAIL]`.",
      "",
      "`[BUILD NOTE, remove before publishing: not built.]`",
    ].join("\n"),
  );

  it("takes the title and the date, and drops the draft block", () => {
    expect(page.title).toBe("Spuds Terms");
    expect(page.updated).toBe("2026-12-21");
    expect(page.blocks.map(blockText).join(" ")).not.toMatch(/DRAFT FOR LEGAL REVIEW/);
  });

  it("reads headings, lists with nesting, and tables", () => {
    const kinds = page.blocks.map((b) => b.kind);
    expect(kinds).toEqual(["paragraph", "heading", "list", "table", "heading", "paragraph", "heading", "paragraph"]);
    const list = page.blocks[2];
    expect(list.kind === "list" && list.items.map((i) => text(i.content))).toEqual(["one", "two wraps onto a second line"]);
    expect(list.kind === "list" && text(list.items[1].children[0].content)).toBe("nested");
    const table = page.blocks[3];
    expect(table.kind === "table" && table.head.map(text)).toEqual(["A", "B"]);
    expect(table.kind === "table" && table.rows.map((r) => r.map(text))).toEqual([["1", "2"]]);
  });

  it("gives headings ids for linking", () => {
    const h = page.blocks[1];
    expect(h.kind === "heading" && h.id).toBe("1-first");
  });

  it("never shows a lawyer or build note", () => {
    const all = page.blocks.map(blockText).join("\n");
    expect(all).not.toMatch(/LAWYER|BUILD NOTE|CONFIRM\b|CONTACT EMAIL/);
    expect(all).toContain("You must be [to be confirmed] years old. Email [contact email to be confirmed].");
  });

  it("says so under a heading that held only notes", () => {
    const i = page.blocks.findIndex((b) => blockText(b) === "2. Only notes");
    expect(blockText(page.blocks[i + 1])).toBe("To be confirmed in legal review.");
  });
});

describe("parseInline", () => {
  it("points links between drafts at the site's pages", () => {
    const [a, , b] = parseInline("[tips](safety.md) and [rules](community-guidelines.md)");
    expect(a).toMatchObject({ kind: "link", href: "/safety" });
    expect(b).toMatchObject({ kind: "link", href: "/guidelines" });
  });
  it("won't make a link out of anything but our pages and https", () => {
    expect(parseInline("[x](javascript:alert(1))")[0].kind).toBe("text");
    expect(parseInline("[x](https://example.com)")[0]).toMatchObject({ kind: "link" });
  });
});

describe("stripNotes", () => {
  it("removes note-only paragraphs and collapses repeats", () => {
    expect(stripNotes("Keep.\n\n`[LAWYER: a]`\n\nAlso `[CONFIRM: x]` `[LAWYER: y]` here.")).toBe(
      "Keep.\n\nAlso [to be confirmed] here.",
    );
  });
});

describe("the real drafts", () => {
  for (const [key, doc] of Object.entries(LEGAL_DOCS)) {
    it(`${key}: parses, has a date, and leaks no internal note`, () => {
      const page = parseLegal(readFileSync(join(process.cwd(), "docs/legal", doc.file), "utf8"));
      expect(page.title.length).toBeGreaterThan(5);
      expect(page.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(page.blocks.length).toBeGreaterThan(10);
      const all = page.blocks.map(blockText).join("\n");
      expect(all).not.toMatch(/\[LAWYER|BUILD NOTE|\[CONFIRM|CONTACT EMAIL\]|DRAFT FOR LEGAL REVIEW/);
      expect(all).not.toContain("`");
      expect(all).not.toMatch(/\.md\b/);
    });
  }
});

describe("formatUpdated", () => {
  it("writes the date out", () => {
    expect(formatUpdated("2026-12-21")).toBe("December 21, 2026");
  });
});
