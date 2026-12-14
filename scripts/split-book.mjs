#!/usr/bin/env node
/**
 * split-book.mjs — split the single-authoring-source _speed-is-not-free-src/book.md into the
 * per-page markdown files Astro/Starlight expects, while keeping page URLs stable
 * through the automatically maintained mapping table _speed-is-not-free-src/book.urls.json.
 *
 * Writing contract (see the HTML comment at the top of book.md):
 *
 *   - `# ` (H1) starts a new page; `##` and deeper are in-page sections.
 *   - `#` lines inside fenced code blocks (``` / ~~~) are NOT page breaks.
 *   - Page order = order of appearance in book.md.
 *   - The slug (URL) of a page is inherited from book.urls.json by exact title
 *     match, or — when the title was renamed — by positional pairing with the
 *     table entries no other section claimed. Renaming a title therefore never
 *     changes the URL; the table's title is updated in place (with a warning).
 *   - Sections beyond the table's length are new pages: a slug is auto-assigned
 *     (chapters/<N> for 第N章, appendix/<x> for 附录X, chapters/section-<k>
 *     otherwise) and written back into the table, where it can be hand-edited.
 *   - Table entries no section claims anymore (deleted pages) are dropped, and
 *     their generated files are removed from the output directory.
 *
 * The script is idempotent: a second consecutive run changes nothing — files
 * whose content is already correct are not rewritten, and the table is only
 * written back when it actually changed.
 *
 * Zero dependencies, Node.js >= 20. Run from anywhere; paths may be relative.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`split-book.mjs — split _speed-is-not-free-src/book.md into per-page Starlight markdown

USAGE
  node scripts/split-book.mjs [--src FILE] [--table FILE] [--out DIR] [--dry-run] [--help]

OPTIONS
  --src FILE     single-source manuscript (default: _speed-is-not-free-src/book.md)
  --table FILE   slug mapping table, auto-maintained (default: _speed-is-not-free-src/book.urls.json)
  --out DIR      output directory for generated pages
                 (default: _speed-is-not-free-src/src/content/docs — ready for npm run dev)
  --dry-run      print what would happen without writing anything
  --help         show this text

HOW IT WORKS
  1. book.md is split at every H1 line ("# ") outside fenced code blocks.
     Content before the first H1 may only be whitespace / HTML comments.
  2. Each section is matched to a table entry — exact title first (all sections),
     then positional pairing for the leftovers — so renaming a title keeps its URL.
  3. New sections get an auto-assigned slug written back into book.urls.json.
  4. Unclaimed table entries (deleted pages) are dropped and their files removed.
  5. Every section is written as <out>/<slug>.md with frontmatter rebuilt from the
     table (title from the H1 line, description inherited from the table entry).

  Generated frontmatter body text is byte-stable: re-running on an unedited book.md
  rewrites nothing.`);
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  printHelp();
  process.exit(0);
}

function optValue(name) {
  const idx = args.indexOf(name);
  if (idx === -1) return null;
  const value = args[idx + 1];
  if (!value || value.startsWith('--')) {
    console.error(`ERROR: ${name} requires a value`);
    process.exit(1);
  }
  return value;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcPath = path.resolve(repoRoot, optValue('--src') || '_speed-is-not-free-src/book.md');
const tablePath = path.resolve(repoRoot, optValue('--table') || '_speed-is-not-free-src/book.urls.json');
const outDir = path.resolve(repoRoot, optValue('--out') || '_speed-is-not-free-src/src/content/docs');
const dryRun = args.includes('--dry-run');

function fail(message) {
  console.error(`\n[split-book] ERROR: ${message}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Step 1 — split book.md into sections at H1 lines outside fenced code blocks
// ---------------------------------------------------------------------------

if (!fs.existsSync(srcPath)) fail(`source manuscript not found: ${srcPath}`);
const source = fs.readFileSync(srcPath, 'utf8');
const lines = source.split('\n');

// CommonMark-ish fenced code tracking: an opening fence is up to 3 spaces then
// at least 3 backticks or tildes; the closing fence uses the same char with at
// least the opening length. Inside a fence, "#" lines are literal content.
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;

const sections = []; // { title, bodyLines[] } — body excludes the "# " line
let preamble = [];
let current = null;
let fence = null; // { char, len }

for (const line of lines) {
  const fenceMatch = line.match(FENCE_OPEN);
  if (fence) {
    if (fenceMatch && fenceMatch[1][0] === fence.char && fenceMatch[1].length >= fence.len) {
      fence = null;
    }
  } else if (fenceMatch) {
    fence = { char: fenceMatch[1][0], len: fenceMatch[1].length };
  }

  if (!fence && line.startsWith('# ') && !line.startsWith('##')) {
    if (current) sections.push(current);
    current = { title: line.slice(2).trim(), bodyLines: [] };
    continue;
  }
  if (current) current.bodyLines.push(line);
  else preamble.push(line);
}
if (current) sections.push(current);

// The last line of a file ending with a trailing newline is an empty string —
// it belongs to the final section/line, not to content. It is handled naturally
// by the trailing-blank trimming below.

// Preamble may only contain whitespace and HTML comments (the writing-contract
// header). Strip comments, then require pure whitespace.
const preambleText = preamble.join('\n').replace(/<!--[\s\S]*?-->/g, '');
if (preambleText.trim() !== '') {
  fail(
    'meaningful content found before the first "# " heading in book.md.\n' +
    'Only whitespace and HTML comments may precede the first page. Offending text starts: ' +
    JSON.stringify(preambleText.trim().slice(0, 80))
  );
}
if (sections.length === 0) fail(`no "# " sections found in ${srcPath}`);

// Normalize each section body: drop the blank separator lines around it, keep
// the interior byte-for-byte, and end with exactly one trailing newline.
for (const section of sections) {
  let body = section.bodyLines;
  while (body.length && body[0].trim() === '') body = body.slice(1);
  while (body.length && body[body.length - 1].trim() === '') body = body.slice(0, -1);
  section.body = body.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Step 2 — match sections against the slug table
// ---------------------------------------------------------------------------

let table = { sections: [] };
if (fs.existsSync(tablePath)) {
  try {
    table = JSON.parse(fs.readFileSync(tablePath, 'utf8'));
  } catch (err) {
    fail(`cannot parse ${tablePath}: ${err.message}`);
  }
  if (!Array.isArray(table.sections)) fail(`${tablePath}: "sections" must be an array`);
}
const entries = table.sections;
const usedEntries = new Set(); // indexes into entries
const matches = new Array(sections.length).fill(null); // section index -> entry index | 'new'
const warnings = [];

// Pass 1 — exact title matches, in document order, skipping used entries.
sections.forEach((section, i) => {
  const idx = entries.findIndex((e, j) => !usedEntries.has(j) && e.title === section.title);
  if (idx !== -1) {
    usedEntries.add(idx);
    matches[i] = idx;
  }
});

// Pass 2 — positional fallback: unmatched sections pair with the remaining
// unmatched entries in table order. This is what makes renames URL-stable.
const freeEntries = () => entries.map((e, j) => j).filter((j) => !usedEntries.has(j));
sections.forEach((section, i) => {
  if (matches[i] !== null) return;
  const free = freeEntries();
  if (free.length > 0) {
    const idx = free[0];
    usedEntries.add(idx);
    matches[i] = idx;
    const entry = entries[idx];
    warnings.push(
      `标题已变更：旧 "${entry.title}" → 新 "${section.title}"，沿用 slug ${entry.slug}`
    );
    entry.title = section.title; // rewrite the table title in place
  } else {
    matches[i] = 'new';
  }
});

// ---------------------------------------------------------------------------
// Step 3 — assign slugs to brand-new sections
// ---------------------------------------------------------------------------

const CN_DIGITS = { 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const takenSlugs = new Set(entries.map((e) => e.slug));

function occupy(slug) {
  if (!takenSlugs.has(slug)) {
    takenSlugs.add(slug);
    return slug;
  }
  for (let n = 2; ; n += 1) {
    const candidate = `${slug}-${n}`;
    if (!takenSlugs.has(candidate)) {
      takenSlugs.add(candidate);
      return candidate;
    }
  }
}

function assignSlug(title) {
  const chapter = title.match(/^第\s*(\d+)\s*章/);
  if (chapter) return occupy(`chapters/${parseInt(chapter[1], 10)}`);
  const appendix = title.match(/^附录\s*([A-Za-z零一二三四五六七八九十])/);
  if (appendix) {
    const ch = appendix[1];
    if (/[A-Za-z]/.test(ch)) return occupy(`appendix/${ch.toLowerCase()}`);
    if (CN_DIGITS[ch] !== undefined) return occupy(`appendix/${CN_DIGITS[ch]}`);
  }
  for (let k = 1; ; k += 1) {
    const candidate = `chapters/section-${k}`;
    if (!takenSlugs.has(candidate)) {
      takenSlugs.add(candidate);
      return candidate;
    }
  }
}

const additions = []; // entries created this run
sections.forEach((section, i) => {
  if (matches[i] !== 'new') return;
  const slug = assignSlug(section.title);
  const entry = { title: section.title, slug, legacySlug: null, description: '' };
  additions.push({ entry, sectionIndex: i });
  warnings.push(`新增页面 "${section.title}" → slug ${slug}（已写入 book.urls.json，可手动改 slug）`);
});

// ---------------------------------------------------------------------------
// Step 4 — rebuild the table in document order; drop unclaimed entries
// ---------------------------------------------------------------------------

const newTableSections = [];
sections.forEach((section, i) => {
  if (matches[i] === 'new') {
    const addition = additions.find((a) => a.sectionIndex === i);
    newTableSections.push(addition.entry);
  } else {
    newTableSections.push(entries[matches[i]]);
  }
});

const dropped = entries.filter((e, j) => !usedEntries.has(j));
for (const entry of dropped) {
  warnings.push(`页面已删除："${entry.title}"（slug ${entry.slug}）— 条目与生成文件已移除`);
}

const newTable = { sections: newTableSections };
const oldSerialized = fs.existsSync(tablePath) ? fs.readFileSync(tablePath, 'utf8') : '';
const newSerialized = JSON.stringify(newTable, null, 2) + '\n';
const tableChanged = newSerialized !== oldSerialized;

// ---------------------------------------------------------------------------
// Step 5 — emit per-page files, remove stale generated files
// ---------------------------------------------------------------------------

function yamlQuote(value) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

const planned = []; // { file, content }
sections.forEach((section, i) => {
  const entry = newTableSections[i];
  let frontmatter = `---\ntitle: ${yamlQuote(section.title)}\n`;
  if (entry.description) frontmatter += `description: ${yamlQuote(entry.description)}\n`;
  frontmatter += `---\n`;
  const content = `${frontmatter}\n${section.body}`;
  planned.push({ file: path.join(outDir, ...entry.slug.split('/')) + '.md', content, slug: entry.slug });
});

// generated files live under <out>/<first-slug-part>/ — clean stale ones there
const generatedDirs = new Set(newTableSections.map((e) => e.slug.split('/')[0]));
// also clean dirs of dropped entries so deleted pages disappear
for (const entry of dropped) generatedDirs.add(entry.slug.split('/')[0]);

const plannedFiles = new Set(planned.map((p) => p.file));
const deletions = [];
for (const dirName of generatedDirs) {
  const dir = path.join(outDir, dirName);
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.md')) continue;
    const full = path.join(dir, name);
    if (!plannedFiles.has(full)) deletions.push(full);
  }
}

const writes = [];
let unchanged = 0;
for (const item of planned) {
  if (fs.existsSync(item.file) && fs.readFileSync(item.file, 'utf8') === item.content) {
    unchanged += 1;
    continue;
  }
  writes.push(item);
}

// ---------------------------------------------------------------------------
// Report + write
// ---------------------------------------------------------------------------

console.log(`[split-book] ${sections.length} sections from ${path.relative(process.cwd(), srcPath) || srcPath}`);
for (const w of warnings) console.log(`[split-book] WARNING: ${w}`);
console.log(
  `[split-book] ${unchanged} pages unchanged, ${writes.length} to write, ` +
  `${deletions.length} stale to remove, table ${tableChanged ? 'updated' : 'unchanged'}` +
  (dryRun ? ' (dry-run — nothing written)' : '')
);

if (dryRun) {
  for (const item of writes) console.log(`  would write ${path.relative(process.cwd(), item.file)}`);
  for (const file of deletions) console.log(`  would remove ${path.relative(process.cwd(), file)}`);
  if (tableChanged) console.log(`  would update ${path.relative(process.cwd(), tablePath)}`);
  process.exit(0);
}

for (const item of writes) {
  fs.mkdirSync(path.dirname(item.file), { recursive: true });
  fs.writeFileSync(item.file, item.content);
}
for (const file of deletions) {
  fs.rmSync(file);
}
if (tableChanged) {
  fs.writeFileSync(tablePath, newSerialized);
}

// verbose per-page summary to stderr-free stdout, compact
for (const item of writes) console.log(`  wrote ${path.relative(process.cwd(), item.file)}`);
for (const file of deletions) console.log(`  removed ${path.relative(process.cwd(), file)}`);
if (tableChanged) console.log(`  updated ${path.relative(process.cwd(), tablePath)}`);
