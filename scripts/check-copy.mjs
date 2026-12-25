// Copy guardrail: people read "parties", never "events" (docs/PRODUCT.md 8).
// Code, routes and tables keep `event`; this only looks at text a person
// sees: JSX text nodes and string literals in src/**/*.tsx, plus the email
// and preview templates. Run with `npm run lint:copy`; CI runs it too.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const failures = [];
const WORD = /(?<![\w./\[\-])[Ee]vents?(?![\w.\[(/:\-])/;
// Lines that are code, not copy.
const CODE = /^\s*(import|export|const|let|var|type|interface|return|if|case|\/\/|\*|\})|\b(Id|_id|href=|from\(|\.from\b|supabase|route|params|searchParams|pathname|\/events\/|useRouter|redirect\(|revalidate|eventType|event_type|onEvent|Event[A-Z]\w*|\w+Event\b|addEventListener|KeyboardEvent|MouseEvent|FormEvent|ChangeEvent)/;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    if (!/\.tsx$/.test(name) && !/party-preview|email/.test(name)) continue;
    const rel = relative(ROOT, full).replaceAll("\\", "/");
    readFileSync(full, "utf8").split("\n").forEach((line, i) => {
      if (CODE.test(line) || /^\s*(\/\*\*|\*)/.test(line) || /[!=]==?\s*["']/.test(line)) return;
      // Only text between tags, or quoted strings with a space in them
      // (sentences, not enum values like "event"), count as copy.
      const copy = [...line.matchAll(/>([^<>{}]+)</g), ...line.matchAll(/["'`]([^"'`]* [^"'`]*)["'`]/g)].map((m) => m[1]).join(" ");
      if (WORD.test(copy)) failures.push(`${rel}:${i + 1}  ${line.trim().slice(0, 90)}`);
    });
  }
}
walk(join(ROOT, "src"));
if (failures.length) {
  console.error('Copy check failed: people read "parties", never "events" (docs/PRODUCT.md):\n');
  for (const f of failures) console.error("  " + f);
  process.exit(1);
}
console.log("copy check passed: no user-facing \"events\"");
