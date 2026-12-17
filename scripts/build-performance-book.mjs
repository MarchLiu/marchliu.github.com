#!/usr/bin/env node
/**
 * build-performance-book.mjs — rebuild the 《性能与代价》 Astro/Starlight book
 * and publish it into this Jekyll repository as the /performance-book/ section.
 *
 * Pipeline (fully repeatable; safe to re-run after editing any chapter markdown file):
 *
 *   1. Validate the source book project (BOOK_SRC, read-only — never written;
 *      defaults to the in-repo _speed-is-not-free-src/ copy). The manuscript is a
 *      directory of real markdown source files directly under
 *      BOOK_SRC/src/content/docs/{chapters,appendix}/ (filename = URL slug), plus
 *      the splash cover BOOK_SRC/src/content/docs/index.mdx. Astro/Starlight reads
 *      them directly — there is no split/generation step.
 *   2. Clone-copy its node_modules into .build/node_modules once (APFS copy-on-write;
 *      afterwards every run clone-copies it into the scratch project — cp -Rc
 *      is copy-on-write on APFS, so this costs ~2s and no extra disk).
 *   3. Assemble the scratch project .build/book/ (src/, public/, package.json,
 *      astro.config.base.mjs + a wrapper astro.config.mjs injecting site/base/assets).
 *      The source markdown pages are copied as-is (never generated or rewritten).
 *   4. Build with astro (no rehype plugins, no manual md edits).
 *   5. Post-process every dist HTML file: prefix root-absolute href/src attribute
 *      value with BASE (idempotent — already-prefixed values are left alone).
 *   6. Patch Pagefind fragments: gunzip, prefix bare "url":"/…" with BASE, re-gzip
 *      deterministically (level 6, mtime 0, OS byte 0xff — reproduces python gzip).
 *   7. Publish: replace OUT with dist (minus 404.html).
 *   8. Redirects: for every source markdown page whose frontmatter carries a
 *      legacySlug, emit OUT/<legacySlug>/index.html — a meta-refresh + canonical
 *      noindex page to the page's current URL (old external links keep working).
 *   9. Self-verify (skip with SKIP_VERIFY=1): zero broken root-absolute links,
 *      no underscore-leading paths (Jekyll would drop them), every Pagefind URL
 *      prefixed and resolvable on disk, every legacy redirect target existing.
 *
 * Configuration (environment variables, all optional):
 *
 *   BOOK_SRC     source Astro/Starlight project (read-only)
 *                default: <repo>/_speed-is-not-free-src (the in-repo copy of the book source;
 *                override with BOOK_SRC to point at a checkout elsewhere)
 *   BASE         URL base path the book is served under (no trailing slash)
 *                default: /performance-book
 *   SITE         site origin used for canonical URLs/sitemap
 *                default: https://marchliu.github.io
 *   OUT          output directory, relative to the repository root
 *                default: performance-book
 *   SKIP_VERIFY  set to 1 to skip the post-build self-checks (not recommended)
 *
 * Usage:
 *
 *   node scripts/build-performance-book.mjs [--help]
 *
 * After a successful run, inspect `git status` / `git diff --stat performance-book/`
 * and commit the refreshed artifact yourself — this script never commits.
 *
 * Requires Node.js >= 20, no third-party dependencies. No network access.
 * `.build/` is kept between runs so node_modules is reused; it is git-ignored.
 */
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const config = {
  bookSrc: process.env.BOOK_SRC || path.join(REPO_ROOT, '_speed-is-not-free-src'),
  base: process.env.BASE || '/performance-book',
  site: process.env.SITE || 'https://marchliu.github.io',
  out: process.env.OUT || 'performance-book',
  skipVerify: process.env.SKIP_VERIFY === '1',
};

function printHelp() {
  console.log(`build-performance-book.mjs — rebuild the book into <repo>/${config.out}/

USAGE
  node scripts/build-performance-book.mjs [--help]

ENVIRONMENT
  BOOK_SRC     source Astro/Starlight project, read-only (never modified)
               default: <repo>/_speed-is-not-free-src (override with BOOK_SRC to use a
               checkout elsewhere; if it has no node_modules, the cached
               .build/node_modules is reused — otherwise run npm install there)
  BASE         base URL path of the section, no trailing slash
               default: /performance-book
  SITE         site origin for canonical links/sitemap
               default: https://marchliu.github.io
  OUT          output directory relative to the repository root
               default: performance-book
  SKIP_VERIFY  set to 1 to skip the self-checks (default: checks run)

WHAT IT DOES
  1. validates BOOK_SRC (astro.config.mjs, package.json, src/content/docs with
     chapters/appendix markdown pages and their frontmatter) and locates
     node_modules (in BOOK_SRC, or the cached .build/node_modules)
  2. clone-copies node_modules into .build/node_modules once (cp -Rc, cp -R fallback)
  3. assembles .build/book/ and clone-copies node_modules into it (must be a real
     directory inside the project root, or astro's scoped-style hashes change),
     copying src/content/docs/{chapters,appendix}/*.md as the real source pages
     (Astro/Starlight reads them directly; filename = URL slug)
  4. builds with astro using site/base/build.assets overrides (assets dir = "astro",
     avoiding the underscore-prefixed "_astro" that Jekyll silently drops)
  5. rewrites root-absolute href/src attribute values in dist/**/*.html with the BASE prefix
  6. prefixes Pagefind fragment URLs inside the gzip members (deterministic re-compression)
  7. replaces <repo>/OUT with the new dist (404.html removed — the site root already has one)
  8. self-checks: zero broken links, no "_"-leading paths, all Pagefind URLs valid,
     every source page and every legacy redirect resolves on disk

The script never commits anything. .build/ is intentionally kept for fast re-runs
and must stay git-ignored.`);
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  printHelp();
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

const startedAt = Date.now();

function fail(message, detail) {
  console.error(`\n[build-performance-book] ERROR: ${message}`);
  if (detail) console.error(String(detail).trim());
  process.exit(1);
}

function step(title) {
  console.log(`\n==> ${title}`);
}

function assertDirExists(p, what) {
  if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) {
    fail(`${what} not found or not a directory: ${p}`);
  }
}

function assertFileExists(p, what) {
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) {
    fail(`${what} not found: ${p}`);
  }
}

function copyDir(src, dest) {
  fs.cpSync(src, dest, { recursive: true });
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

// ---------------------------------------------------------------------------
// Book source metadata (frontmatter) — used for validation and legacy redirects
// ---------------------------------------------------------------------------

function unquoteYamlScalar(raw, file, key) {
  const value = raw.trim();
  if (value === '' || value === 'null' || value === '~') return null;
  if (value.startsWith('"')) {
    try {
      return JSON.parse(value);
    } catch (err) {
      fail(`cannot parse quoted frontmatter value for "${key}" in ${file}: ${err.message}`);
    }
  }
  if (value.startsWith("'")) {
    if (!value.endsWith("'") || value.length < 2) {
      fail(`unterminated single-quoted frontmatter value for "${key}" in ${file}`);
    }
    return value.slice(1, -1).replace(/''/g, "'");
  }
  return value;
}

function parseFrontmatter(text, file) {
  if (!text.startsWith('---\n')) fail(`missing YAML frontmatter: ${file}`);
  const end = text.indexOf('\n---\n', 4);
  if (end === -1) fail(`unterminated YAML frontmatter: ${file}`);
  const data = {};
  for (const line of text.slice(4, end).split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#') || /^\s/.test(line)) continue;
    const match = line.match(/^([A-Za-z0-9_-]+):(?:\s*(.*))?$/);
    if (!match) continue;
    data[match[1]] = unquoteYamlScalar(match[2] ?? '', file, match[1]);
  }
  return data;
}

function readBookPages(bookSrc) {
  const docsDir = path.join(bookSrc, 'src/content/docs');
  const pages = [];
  for (const group of ['chapters', 'appendix']) {
    const dir = path.join(docsDir, group);
    assertDirExists(dir, `source ${group}/ markdown directory`);
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith('.md')) continue;
      const file = path.join(dir, name);
      const fm = parseFrontmatter(fs.readFileSync(file, 'utf8'), file);
      if (typeof fm.title !== 'string' || fm.title.trim() === '') {
        fail(`source page has no frontmatter title: ${path.relative(REPO_ROOT, file)}`);
      }
      if (
        fm.legacySlug !== null &&
        fm.legacySlug !== undefined &&
        (typeof fm.legacySlug !== 'string' || fm.legacySlug.trim() === '')
      ) {
        fail(
          `source page has invalid legacySlug (expected a non-empty string or null): ` +
          path.relative(REPO_ROOT, file)
        );
      }
      pages.push({
        file,
        slug: `${group}/${name.slice(0, -3)}`,
        title: fm.title,
        legacySlug: fm.legacySlug || null,
      });
    }
  }
  if (pages.length === 0) fail(`no chapter/appendix markdown pages found under ${docsDir}`);
  const slugs = new Set(pages.map((p) => p.slug));
  const seenLegacy = new Map();
  for (const page of pages) {
    if (!page.legacySlug) continue;
    if (slugs.has(page.legacySlug)) {
      fail(`legacySlug "${page.legacySlug}" on ${page.slug} collides with an existing page URL`);
    }
    if (seenLegacy.has(page.legacySlug)) {
      fail(
        `legacySlug "${page.legacySlug}" is declared by both ` +
        `${seenLegacy.get(page.legacySlug)} and ${page.slug}`
      );
    }
    seenLegacy.set(page.legacySlug, page.slug);
  }
  return pages;
}

// ---------------------------------------------------------------------------
// Step 1 — validate the source project
// ---------------------------------------------------------------------------

step(`Validating source project: ${config.bookSrc}`);
assertFileExists(path.join(config.bookSrc, 'astro.config.mjs'), 'source astro.config.mjs');
assertFileExists(path.join(config.bookSrc, 'package.json'), 'source package.json');
assertDirExists(path.join(config.bookSrc, 'src/content/docs'), 'source src/content/docs');
const bookPages = readBookPages(config.bookSrc);
console.log(`found ${bookPages.length} markdown source pages under src/content/docs/{chapters,appendix}`);

// node_modules may live either inside BOOK_SRC (the default in-repo layout keeps a
// git-ignored clone copy in _speed-is-not-free-src/node_modules) or — when the source has no
// node_modules of its own — in the shared .build/node_modules cache from a previous run.
const buildRootEarly = path.join(REPO_ROOT, '.build');
const sharedModulesEarly = path.join(buildRootEarly, 'node_modules');
const srcModulesEarly = path.join(config.bookSrc, 'node_modules');
let modulesOrigin; // where step 2 should copy node_modules from (if a copy is needed)
if (fs.existsSync(path.join(srcModulesEarly, 'astro'))) {
  modulesOrigin = srcModulesEarly;
  console.log('source project OK (read-only, never written; node_modules found in BOOK_SRC)');
} else if (fs.existsSync(path.join(sharedModulesEarly, 'astro'))) {
  modulesOrigin = null; // nothing to copy — the shared cache is already populated
  console.log('source project OK (read-only, never written)');
  console.log('BOOK_SRC has no node_modules — reusing the cached .build/node_modules');
} else {
  fail(
    'node_modules/astro not found in the source project or in .build/node_modules',
    `Run:\n  cd ${path.relative(process.cwd(), config.bookSrc) || config.bookSrc} && npm install\n` +
    'then re-run this script. (BOOK_SRC=' + config.bookSrc + ')'
  );
}

// ---------------------------------------------------------------------------
// Step 2 — reuse node_modules via a one-time APFS clone copy into .build/
// ---------------------------------------------------------------------------

const buildRoot = path.join(REPO_ROOT, '.build');
const sharedModules = path.join(buildRoot, 'node_modules');

step('Preparing shared .build/node_modules (one-time clone copy)');
if (!fs.existsSync(sharedModules)) {
  fs.mkdirSync(buildRoot, { recursive: true });
  const srcModules = modulesOrigin || path.join(config.bookSrc, 'node_modules');
  try {
    execSync(`cp -Rc ${JSON.stringify(srcModules)} ${JSON.stringify(sharedModules)}`, { stdio: 'pipe' });
    console.log('clone-copied node_modules with cp -Rc (APFS copy-on-write)');
  } catch (err) {
    console.warn('cp -Rc failed, falling back to plain cp -R (slower, full copy)');
    try {
      execSync(`cp -R ${JSON.stringify(srcModules)} ${JSON.stringify(sharedModules)}`, { stdio: 'pipe' });
      console.log('copied node_modules with cp -R');
    } catch (err2) {
      fail('copying node_modules into .build failed', err2.stderr || err2.message);
    }
  }
} else {
  console.log('.build/node_modules already exists — reusing it (delete it to force a refresh)');
}
assertDirExists(path.join(sharedModules, 'astro'), 'shared .build/node_modules/astro');

// ---------------------------------------------------------------------------
// Step 3 — assemble the scratch project .build/book/
// ---------------------------------------------------------------------------

step('Assembling scratch project .build/book/');
const bookDir = path.join(buildRoot, 'book');
fs.rmSync(bookDir, { recursive: true, force: true });
fs.mkdirSync(bookDir, { recursive: true });

for (const item of ['src', 'public']) {
  const src = path.join(config.bookSrc, item);
  if (fs.existsSync(src)) copyDir(src, path.join(bookDir, item));
}
// src/content/docs/{chapters,appendix}/*.md are the real manuscript sources and
// are copied as-is — Astro/Starlight reads them directly, no splitter involved.
fs.copyFileSync(path.join(config.bookSrc, 'package.json'), path.join(bookDir, 'package.json'));
fs.copyFileSync(path.join(config.bookSrc, 'astro.config.mjs'), path.join(bookDir, 'astro.config.base.mjs'));

// Wrapper config: inherits everything from the source project (title, sidebar,
// social…) and only overrides deployment-shape keys. The merge is shallow at the
// top level except build/vite, which merge key-by-key so future upstream keys survive.
const wrapperConfig = `// GENERATED by scripts/build-performance-book.mjs — do not edit, it is rewritten every run.
import baseConfig from './astro.config.base.mjs';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeConfig(base, override) {
  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if ((key === 'build' || key === 'vite') && isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = { ...result[key], ...value };
    } else {
      result[key] = value;
    }
  }
  return result;
}

export default mergeConfig(baseConfig, {
  site: ${JSON.stringify(config.site)},
  base: ${JSON.stringify(config.base)},
  build: { assets: 'astro' },
  vite: { cacheDir: '.vite-cache' },
});
`;
fs.writeFileSync(path.join(bookDir, 'astro.config.mjs'), wrapperConfig);

// Clone-copy node_modules into the scratch project (NOT a symlink, on purpose):
// astro derives scoped-style hashes from root-relative filenames, so node_modules
// must physically resolve inside the project root or every "astro-xxxxxxxx" class
// hash changes and the artifact diff becomes noise. cp -Rc is copy-on-write on
// APFS: ~2s and no extra disk. The copy is a real writable directory inside
// .build/, so vite/astro caches never touch the read-only source tree either
// (the symlinked EPERM failure of the manual run).
const bookModules = path.join(bookDir, 'node_modules');
if (!fs.existsSync(bookModules)) {
  try {
    execSync(`cp -Rc ${JSON.stringify(sharedModules)} ${JSON.stringify(bookModules)}`, { stdio: 'pipe' });
    console.log('clone-copied .build/node_modules into .build/book/ (cp -Rc, copy-on-write)');
  } catch {
    console.warn('cp -Rc failed, falling back to plain cp -R (slower, full copy)');
    try {
      execSync(`cp -R ${JSON.stringify(sharedModules)} ${JSON.stringify(bookModules)}`, { stdio: 'pipe' });
      console.log('copied node_modules into .build/book/ with cp -R');
    } catch (err2) {
      fail('copying node_modules into .build/book failed', err2.stderr || err2.message);
    }
  }
} else {
  console.log('.build/book/node_modules already exists — reusing it');
}

// The scratch project must contain the same source pages Astro will compile;
// readBookPages() already validated them in the source tree and its metadata
// (including legacySlug) is used later for redirects and self-checks.
for (const group of ['chapters', 'appendix']) {
  assertDirExists(
    path.join(bookDir, 'src/content/docs', group),
    `source ${group}/ inside the scratch project`
  );
}

// ---------------------------------------------------------------------------
// Step 4 — astro build
// ---------------------------------------------------------------------------

step('Building with astro (this takes a moment)…');
const astroCli = path.join(bookDir, 'node_modules/astro/astro.js');
assertFileExists(astroCli, 'astro CLI entry inside shared node_modules');
try {
  const output = execFileSync(process.execPath, [astroCli, 'build'], {
    cwd: bookDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });
  console.log(output.trim());
} catch (err) {
  fail('astro build exited non-zero', `${err.stdout || ''}\n${err.stderr || ''}\n${err.message}`);
}
const distDir = path.join(bookDir, 'dist');
assertDirExists(distDir, 'astro build output dist/');

// ---------------------------------------------------------------------------
// Step 5 — post-process HTML: prefix root-absolute href/src attribute values
// ---------------------------------------------------------------------------
// Replaces the rehype plugin + manual hero frontmatter edits of the manual run.
// Only attribute values starting with exactly one "/" are touched:
//   "/" alone           -> "<BASE>/"
//   already "<BASE>/…"  -> unchanged (idempotent)
//   other "/…"          -> "<BASE>/…"
//   "//…" (protocol-relative), http(s), mailto, "#" fragments -> untouched

step(`Post-processing HTML links (prefix root-absolute href/src with ${config.base})`);
const base = config.base.replace(/\/+$/, '');
const attrPattern = /(href|src)="(\/[^"]*)"/g;
let htmlFiles = 0;
let rewritten = 0;
for (const file of walk(distDir)) {
  if (!file.endsWith('.html')) continue;
  htmlFiles += 1;
  const original = fs.readFileSync(file, 'utf8');
  const updated = original.replace(attrPattern, (match, attr, value) => {
    if (value.startsWith('//')) return match; // protocol-relative URL
    if (value === '/') {
      rewritten += 1;
      return `${attr}="${base}/"`;
    }
    if (value === base || value.startsWith(`${base}/`)) return match; // already prefixed
    rewritten += 1;
    return `${attr}="${base}${value}"`;
  });
  if (updated !== original) fs.writeFileSync(file, updated);
}
console.log(`processed ${htmlFiles} html files, rewrote ${rewritten} attribute values`);

// ---------------------------------------------------------------------------
// Step 6 — patch Pagefind fragments: prefix bare "url":"/…" with BASE
// ---------------------------------------------------------------------------
// Fragments are gzip members whose plaintext starts with the magic "pagefind_dcd".
// Recompression is deterministic: level 6 + mtime 0 + OS byte 0xff — byte-identical
// to python's gzip.compress(data, compresslevel=6, mtime=0), the format of record.

step('Patching Pagefind fragment URLs');
const fragmentDir = path.join(distDir, 'pagefind/fragment');
let fragmentCount = 0;
let fragmentUrls = 0;
if (fs.existsSync(fragmentDir)) {
  for (const name of fs.readdirSync(fragmentDir).filter((n) => n.endsWith('.pf_fragment'))) {
    const file = path.join(fragmentDir, name);
    const raw = fs.readFileSync(file);
    let text;
    try {
      text = zlib.gunzipSync(raw).toString('utf8');
    } catch (err) {
      fail(`fragment ${name} is not valid gzip`, err.message);
    }
    if (!text.startsWith('pagefind_dcd')) {
      fail(`fragment ${name} does not start with the pagefind_dcd magic — unexpected format`);
    }
    if (text.includes(`"url":"${base}/`) || !text.includes('"url":"/')) {
      // already prefixed or nothing to do; still count urls for reporting
    }
    let changed = false;
    const patched = text.replace(/"url":"(\/[^"]*)"/g, (match, url) => {
      fragmentUrls += 1;
      if (url.startsWith('//')) return match;
      if (url === base || url.startsWith(`${base}/`)) return match; // already prefixed
      changed = true;
      return `"url":"${base}${url}"`;
    });
    if (changed) {
      const gz = zlib.gzipSync(Buffer.from(patched, 'utf8'), { level: 6, mtime: 0 });
      gz[9] = 0xff; // OS byte: match python gzip.compress(mtime=0) output byte-for-byte
      fs.writeFileSync(file, gz);
    }
    fragmentCount += 1;
  }
  console.log(`patched ${fragmentCount} fragments (${fragmentUrls} url entries scanned)`);
} else {
  console.log('no pagefind/fragment directory — search index absent, skipping');
}

// ---------------------------------------------------------------------------
// Step 7 — publish dist into OUT (replacing the previous artifact)
// ---------------------------------------------------------------------------

step(`Publishing into ${config.out}/`);
const outDir = path.join(REPO_ROOT, config.out);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
copyDir(distDir, outDir);
const stray404 = path.join(outDir, '404.html');
if (fs.existsSync(stray404)) {
  fs.rmSync(stray404);
  console.log('removed 404.html (the site root already ships its own)');
}

// ---------------------------------------------------------------------------
// Step 7b — redirect pages for legacy slugs (renamed URLs keep working)
// ---------------------------------------------------------------------------
// Every source page carrying a legacySlug in its frontmatter gets a tiny static
// redirect page at performance-book/<legacySlug>/index.html: a meta-refresh +
// canonical link to the page's current URL, marked noindex. The redirect target
// MUST exist on disk — a redirect to a missing page is a build error, not a
// runtime surprise.

step('Generating redirect pages for legacy slugs');
let redirectCount = 0;
for (const entry of bookPages) {
  if (!entry.legacySlug) continue;
  const targetRel = path.join(...entry.slug.split('/'));
  const targetIndex = path.join(outDir, targetRel, 'index.html');
  if (!fs.existsSync(targetIndex)) {
    fail(
      `legacy redirect target missing: /${config.out}/${entry.slug}/ ` +
      `(needed by legacy slug ${entry.legacySlug}, page "${entry.title}") — ` +
      `expected file ${path.relative(REPO_ROOT, targetIndex)}`
    );
  }
  const redirectDir = path.join(outDir, ...entry.legacySlug.split('/'));
  const redirectFile = path.join(redirectDir, 'index.html');
  const canonical = `${config.site}${config.base}/${entry.slug}/`;
  const html =
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">\n' +
    `<title>页面已迁移 · 性能与代价</title>\n` +
    `<link rel="canonical" href="${canonical}">\n` +
    '<meta name="robots" content="noindex">\n' +
    `<meta http-equiv="refresh" content="0; url=${config.base}/${entry.slug}/">\n` +
    '</head><body>' +
    `<p>本页已迁移到 <a href="${config.base}/${entry.slug}/">${config.base}/${entry.slug}/</a></p>` +
    '</body></html>\n';
  if (fs.existsSync(redirectFile) && fs.readFileSync(redirectFile, 'utf8') === html) {
    // already correct — but OUT was just replaced wholesale, so this never happens
    // in practice; the check exists for hand-tested partial trees.
  } else {
    fs.mkdirSync(redirectDir, { recursive: true });
    fs.writeFileSync(redirectFile, html);
  }
  redirectCount += 1;
}
console.log(`generated ${redirectCount} legacy-slug redirect pages`);

// ---------------------------------------------------------------------------
// Step 8 — self verification
// ---------------------------------------------------------------------------

function verify() {
  step('Self-checking the published artifact');
  const problems = [];
  let checked = 0;
  let broken = 0;

  const resolveUrl = (urlPath) => {
    // strip query/hash, then map "/<base>/x/y/" onto the repo-relative artifact path
    const clean = urlPath.split(/[?#]/)[0];
    if (!(clean === base || clean.startsWith(`${base}/`))) return { foreign: true };
    let rel = clean.slice(1); // drop leading slash -> "performance-book/…"
    let disk = path.join(REPO_ROOT, rel);
    if (clean.endsWith('/') || !path.extname(disk)) {
      disk = path.join(disk, 'index.html');
    }
    return { foreign: false, disk };
  };

  const attrScan = /(?:href|src)="(\/[^"]*)"/g;
  for (const file of walk(outDir)) {
    if (!file.endsWith('.html')) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(attrScan)) {
      const value = match[1];
      if (value.startsWith('//')) continue;
      checked += 1;
      const { foreign, disk } = resolveUrl(value);
      if (foreign) {
        broken += 1;
        problems.push(`bare root-absolute reference ${value} in ${path.relative(REPO_ROOT, file)}`);
      } else if (!fs.existsSync(disk)) {
        broken += 1;
        problems.push(`broken link ${value} in ${path.relative(REPO_ROOT, file)} (missing ${path.relative(REPO_ROOT, disk)})`);
      }
    }
  }

  // no underscore-leading file or directory names anywhere under OUT (Jekyll drops them)
  for (const file of walk(outDir)) {
    const rel = path.relative(outDir, file);
    if (rel.split(path.sep).some((part) => part.startsWith('_'))) {
      problems.push(`underscore-leading path (Jekyll would skip it): ${config.out}/${rel}`);
    }
  }
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (entry.name.startsWith('_')) {
      problems.push(`underscore-leading top-level entry: ${config.out}/${entry.name}`);
    }
  }

  // pagefind fragments: every URL prefixed + resolvable, no bare /chapters/ /appendix/
  let fragCount = 0;
  let fragUrls = 0;
  const outFragmentDir = path.join(outDir, 'pagefind/fragment');
  if (fs.existsSync(outFragmentDir)) {
    for (const name of fs.readdirSync(outFragmentDir).filter((n) => n.endsWith('.pf_fragment'))) {
      fragCount += 1;
      const text = zlib.gunzipSync(fs.readFileSync(path.join(outFragmentDir, name))).toString('utf8');
      for (const match of text.matchAll(/"url":"([^"]*)"/g)) {
        fragUrls += 1;
        const url = match[1];
        if (!(url === base || url.startsWith(`${base}/`))) {
          problems.push(`pagefind fragment ${name} has unprefixed url ${url}`);
          continue;
        }
        const { disk } = resolveUrl(url);
        if (!fs.existsSync(disk)) {
          problems.push(`pagefind fragment ${name} url ${url} does not resolve on disk`);
        }
      }
      if (/"url":"\/(chapters|appendix)\//.test(text)) {
        problems.push(`pagefind fragment ${name} still contains bare /chapters/ or /appendix/ urls`);
      }
    }
  }

  // every source markdown page must have been rendered into the artifact
  for (const page of bookPages) {
    const pageIndex = path.join(outDir, ...page.slug.split('/'), 'index.html');
    if (!fs.existsSync(pageIndex)) {
      problems.push(
        `source page ${path.relative(REPO_ROOT, page.file)} has no built page at ` +
        `${config.out}/${page.slug}/index.html`
      );
    }
  }

  // legacy redirect pages: every page with a legacySlug must have a redirect
  // page whose meta-refresh target exists on disk and whose anchor href matches it
  for (const entry of bookPages) {
    if (!entry.legacySlug) continue;
    const redirectFile = path.join(outDir, ...entry.legacySlug.split('/'), 'index.html');
    if (!fs.existsSync(redirectFile)) {
      problems.push(`missing legacy redirect page: ${config.out}/${entry.legacySlug}/index.html`);
      continue;
    }
    const text = fs.readFileSync(redirectFile, 'utf8');
    const refresh = text.match(/<meta http-equiv="refresh" content="0; url=(\/[^"]*)">/);
    if (!refresh) {
      problems.push(`legacy redirect ${config.out}/${entry.legacySlug}/ has no meta-refresh target`);
    } else {
      const { foreign, disk } = resolveUrl(refresh[1]);
      if (foreign || !fs.existsSync(disk)) {
        problems.push(`legacy redirect ${config.out}/${entry.legacySlug}/ meta-refresh target ${refresh[1]} does not resolve on disk`);
      }
    }
    const anchor = text.match(/<a href="(\/[^"]*)">/);
    if (!anchor) {
      problems.push(`legacy redirect ${config.out}/${entry.legacySlug}/ has no anchor href`);
    } else {
      const { foreign, disk } = resolveUrl(anchor[1]);
      if (foreign || !fs.existsSync(disk)) {
        problems.push(`legacy redirect ${config.out}/${entry.legacySlug}/ anchor href ${anchor[1]} does not resolve on disk`);
      }
    }
    const expectedTarget = `${base}/${entry.slug}/`;
    if (refresh && refresh[1] !== expectedTarget) {
      problems.push(`legacy redirect ${config.out}/${entry.legacySlug}/ targets ${refresh[1]}, expected ${expectedTarget}`);
    }
    if (anchor && anchor[1] !== expectedTarget) {
      problems.push(`legacy redirect ${config.out}/${entry.legacySlug}/ anchor ${anchor[1]}, expected ${expectedTarget}`);
    }
  }

  const allFiles = [...walk(outDir)];
  const bytes = allFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log('\n----- artifact report -----');
  console.log(`files:            ${allFiles.length}`);
  console.log(`size:             ${(bytes / 1024 / 1024).toFixed(2)} MiB`);
  console.log(`links checked:    ${checked}`);
  console.log(`broken links:     ${broken}`);
  console.log(`pagefind:         ${fragCount} fragments, ${fragUrls} urls`);
  console.log(`elapsed:          ${elapsed}s`);

  if (problems.length > 0) {
    console.error(`\nself-check FAILED with ${problems.length} problem(s):`);
    for (const p of problems.slice(0, 50)) console.error(`  - ${p}`);
    if (problems.length > 50) console.error(`  … and ${problems.length - 50} more`);
    process.exit(1);
  }
  console.log('\nself-check passed: 0 problems');
}

if (config.skipVerify) {
  console.log('\nSKIP_VERIFY=1 — self-checks skipped (not recommended)');
} else {
  verify();
}

console.log(`\nDone. Next steps:`);
console.log(`  git status                        # review ${config.out}/ changes`);
console.log(`  git diff --stat ${config.out}/    # byte-identical rebuilds show no diff`);
console.log('  commit the refreshed artifact when you are satisfied — this script never commits.');
