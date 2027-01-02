import { LEGAL_DOCS, formatUpdated, parseLegal, type Block, type Inline, type LegalDoc, type ListItem } from "@/lib/legal";
import { LEGAL_DRAFT } from "@/lib/legal-status";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { Fragment } from "react";

/** Drafts stay out of search engines until a lawyer has approved them. */
export function legalMetadata(title: string) {
  return { title, robots: LEGAL_DRAFT ? { index: false, follow: false } : undefined };
}

/** Read at build time: the pages are static, so the drafts ship as HTML. */
export function loadLegal(doc: LegalDoc) {
  return parseLegal(readFileSync(join(process.cwd(), "docs/legal", LEGAL_DOCS[doc].file), "utf8"));
}

function Text({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        if (n.kind === "text" || n.kind === "code") return <Fragment key={i}>{n.text}</Fragment>;
        if (n.kind === "bold")
          return (
            <strong key={i} className="font-semibold text-soil-800">
              <Text nodes={n.children} />
            </strong>
          );
        const inner = <Text nodes={n.children} />;
        return n.href.startsWith("/") ? (
          <Link key={i} href={n.href} className="font-semibold text-spud-500 underline">
            {inner}
          </Link>
        ) : (
          <a key={i} href={n.href} className="font-semibold text-spud-500 underline">
            {inner}
          </a>
        );
      })}
    </>
  );
}

function Items({ items, ordered }: { items: ListItem[]; ordered: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={`space-y-1.5 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
      {items.map((item, i) => (
        <li key={i}>
          <Text nodes={item.content} />
          {item.children.length > 0 && (
            <div className="mt-1.5">
              <Items items={item.children} ordered={false} />
            </div>
          )}
        </li>
      ))}
    </Tag>
  );
}

function Piece({ block }: { block: Block }) {
  switch (block.kind) {
    case "heading":
      return block.level === 3 ? (
        <h3 id={block.id} className="pt-2 font-display text-base font-extrabold text-soil-800">
          <Text nodes={block.content} />
        </h3>
      ) : (
        <h2 id={block.id} className="pt-6 font-display text-xl font-extrabold text-soil-800">
          <Text nodes={block.content} />
        </h2>
      );
    case "paragraph":
      return (
        <p>
          <Text nodes={block.content} />
        </p>
      );
    case "list":
      return <Items items={block.items} ordered={block.ordered} />;
    case "table":
      return (
        // Two-column tables fit a phone; wider ones scroll sideways instead of squashing.
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
          <table
            className={`w-full border-collapse text-left text-sm ${block.head.length > 2 ? "min-w-[32rem]" : ""}`}
          >
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i} scope="col" className="border-b-2 border-soil-800/15 py-2 pr-4 font-semibold text-soil-800">
                    <Text nodes={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => (
                    <td key={i} className="border-b border-soil-800/10 py-2 pr-4 align-top">
                      <Text nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/**
 * One legal page (terms, privacy, safety, guidelines), rendered from its
 * draft in docs/legal. The draft banner stays until a lawyer has signed the
 * text off; set LEGAL_DRAFT to false in src/lib/legal-status.ts then.
 */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const page = loadLegal(doc);
  return (
    <article className="space-y-3 text-base leading-relaxed">
      {LEGAL_DRAFT && (
        <p role="note" className="rounded-2xl border-2 border-soil-800/15 bg-cream-100 px-4 py-3 text-sm font-semibold text-soil-800">
          Draft. This page is being reviewed by a lawyer and isn&apos;t in
          effect yet. It may change.
        </p>
      )}
      <h1 className="font-display text-3xl font-extrabold text-soil-800">{page.title}</h1>
      {page.updated && (
        <p className="text-sm text-soil-800/70">Last updated {formatUpdated(page.updated)}</p>
      )}
      {page.blocks.map((block, i) => (
        <Piece key={i} block={block} />
      ))}
    </article>
  );
}

/** Terms, Privacy, Safety, Community guidelines: the row of links in footers. */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal and safety" className={className}>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        {Object.values(LEGAL_DOCS).map((d) => (
          <li key={d.path}>
            <Link href={d.path} className="font-semibold text-soil-800/70 hover:text-soil-800 hover:underline">
              {d.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
