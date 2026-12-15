// Checks the built site (Hugo's public/ folder) before it goes live. Run: node scripts/check-site.mjs public
// - every link inside the site leads to a page, file or redirect, and every #anchor exists
// - no phone number anywhere: not in the built site, not in the repository
// - every page has an English and a Dutch version (with a few pages that are English on purpose)
// - the sitemap only lists pages that exist, and the files for AI assistants are there
// - the command menu: quick answers in English and Dutch, and their links work
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

const site = process.argv[2] || 'public';
const root = new URL('..', import.meta.url).pathname;
const HOST = 'www.carlobloks.com';
// Pages that exist only in English, on purpose. The Dutch pages link to them with "(Engels)".
const ENGLISH_ONLY = ['testimonials.md'];
// Paths that are not files: Netlify functions and Netlify's image service.
const DYNAMIC = [/^\/api\//, /^\/mcp$/, /^\/\.netlify\/images$/, /^\/blog\/[a-z0-9-]+-[a-z0-9]{8,9}\/?$/];

const problems = [];
const problem = (text) => problems.push(text);

function filesIn(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

// Netlify redirects from netlify.toml: a link to an old address that redirects is fine.
const redirects = [...readFileSync(join(root, 'netlify.toml'), 'utf8').matchAll(/from\s*=\s*"([^"]+)"/g)].map(([, from]) => from)
  .filter((from) => from.startsWith('/'))
  .map((from) => new RegExp('^' + from.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '/?$'));

const files = filesIn(site);
const html = files.filter((f) => extname(f) === '.html');
const idsCache = new Map();
function idsOf(file) {
  if (!idsCache.has(file)) idsCache.set(file, new Set([...readFileSync(file, 'utf8').matchAll(/\s(?:id|name)=["']?([^"'\s>]+)/g)].map(([, id]) => decodeURIComponent(id))));
  return idsCache.get(file);
}
function fileFor(path) {
  const clean = decodeURIComponent(path.split('?')[0]);
  for (const candidate of [clean, join(clean, 'index.html'), clean + '.html']) {
    const full = join(site, candidate);
    if (existsSync(full) && statSync(full).isFile()) return full;
  }
  return null;
}

// 1. Links and anchors.
let links = 0;
for (const file of html) {
  const page = '/' + relative(site, file).replace(/index\.html$/, '');
  const text = readFileSync(file, 'utf8');
  for (const [, raw] of text.matchAll(/\s(?:href|src)=["']?([^"'\s>]+)/g)) {
    let url;
    try { url = new URL(raw.replace(/&amp;/g, '&'), 'https://' + HOST + page); } catch { problem(`${page}: link that is not an address: ${raw}`); continue; }
    if (!/^https?:$/.test(url.protocol) || url.host !== HOST) continue;
    if (DYNAMIC.some((re) => re.test(url.pathname))) continue;
    links++;
    const target = fileFor(url.pathname);
    if (!target) {
      if (!redirects.some((re) => re.test(url.pathname))) problem(`${page}: link to ${url.pathname}, which does not exist`);
      continue;
    }
    const anchor = decodeURIComponent(url.hash.slice(1));
    if (anchor && extname(target) === '.html' && !idsOf(target).has(anchor)) problem(`${page}: link to ${url.pathname}#${anchor}, but that anchor is not on the page`);
  }
}

// 2. No phone number. Dutch mobile numbers in all their spellings, and any +31 number.
const PHONE = /(?<![\w/=.-])(?:\+31|0031|0)[\s.-]?(?:\(0\)[\s.-]?)?6(?:[\s.-]?\d){8}(?!\d)|\+31[\s.-]?\(?0?\)?[\s.-]?[1-9](?:[\s.-]?\d){7,8}(?!\d)/;
const TEXT = new Set(['.html', '.xml', '.txt', '.json', '.js', '.css', '.md', '.yaml', '.yml', '.toml', '.mjs', '.svg', '.webmanifest']);
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean).map((f) => join(root, f));
for (const file of [...files, ...tracked]) {
  if (!TEXT.has(extname(file)) || !existsSync(file) || file.includes('/node_modules/') || file.endsWith('scripts/check-site.mjs')) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/<path|\sd="|viewBox/.test(line)) return; // numbers in drawings
    const found = line.match(PHONE);
    if (found) problem(`${relative(root, file)}:${i + 1}: looks like a phone number (${found[0].replace(/\d(?=(?:\D*\d){3})/g, '•')})`);
  });
}

// 3. English and Dutch. Every page in content/ has a .nl.md, and both translation files have the same keys.
const content = join(root, 'content');
for (const name of readdirSync(content).filter((n) => n.endsWith('.md') && !n.endsWith('.nl.md'))) {
  if (!ENGLISH_ONLY.includes(name) && !existsSync(join(content, name.replace(/\.md$/, '.nl.md')))) problem(`content/${name} has no Dutch version (content/${name.replace(/\.md$/, '.nl.md')})`);
}
for (const name of readdirSync(content).filter((n) => n.endsWith('.nl.md'))) {
  if (!existsSync(join(content, name.replace(/\.nl\.md$/, '.md')))) problem(`content/${name} has no English version`);
}
// A key may also come from the theme's own translations.
const keysIn = (file) => (existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/^- id: (\S+)/gm)].map(([, id]) => id) : []);
const keys = (lang) => new Set([...keysIn(join(root, 'i18n', lang + '.yaml')), ...keysIn(join(root, 'themes/papermod/i18n', lang + '.yaml'))]);
const en = keys('en'), nl = keys('nl');
for (const id of en) if (!nl.has(id)) problem(`i18n/nl.yaml misses "${id}"`);
for (const id of nl) if (!en.has(id)) problem(`i18n/en.yaml misses "${id}"`);

// 4. Sitemap and the files for AI assistants.
// sitemap.xml may be an index of one sitemap per language.
const locs = (path) => (existsSync(join(site, path)) ? [...readFileSync(join(site, path), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => new URL(loc).pathname) : []);
const listed = locs('sitemap.xml').flatMap((path) => (path.endsWith('.xml') ? locs(path) : [path]));
if (!listed.length) problem('sitemap.xml lists no pages');
for (const path of listed) if (!fileFor(path)) problem(`sitemap.xml lists ${path}, which does not exist`);
for (const path of ['llms.txt', 'ai/site.json', 'ask-ai/index.html', 'nl/ask-ai/index.html', 'robots.txt']) {
  if (!existsSync(join(site, path))) problem(`${path} is missing`);
}
if (existsSync(join(site, 'ai/site.json'))) {
  const data = JSON.parse(readFileSync(join(site, 'ai/site.json'), 'utf8'));
  for (const key of ['headline', 'intro', 'availability', 'about', 'resume', 'testimonials', 'posts']) if (!data[key] || !data[key].length) problem(`ai/site.json has no ${key}`);
}

// 5. The command menu: quick answers in both languages, and every link in the menu and the search index works.
const menuFile = (kind, lang) => readdirSync(join(site, 'js')).find((f) => f.startsWith(`${kind}.${lang}.`) && f.endsWith('.json'));
const checkLink = (where, link) => {
  const url = new URL(link, 'https://' + HOST);
  if (url.host !== HOST) return;
  const target = fileFor(url.pathname);
  if (!target) return problem(`${where}: link to ${url.pathname}, which does not exist`);
  const anchor = decodeURIComponent(url.hash.slice(1));
  if (anchor && extname(target) === '.html' && !idsOf(target).has(anchor)) problem(`${where}: link to ${url.pathname}#${anchor}, but that anchor is not on the page`);
};
const answerIds = {};
for (const lang of ['en', 'nl']) {
  const menu = existsSync(join(site, 'js')) && menuFile('menu', lang);
  if (!menu) { problem(`the ${lang} command menu is missing`); continue; }
  const data = JSON.parse(readFileSync(join(site, 'js', menu), 'utf8'));
  answerIds[lang] = (data.answers || []).map((a) => a.id).sort().join(' ');
  for (const a of data.answers || []) {
    if (!a.q || !a.a || !a.u) problem(`quick answer ${a.id} (${lang}) misses a question, answer or link`);
    else checkLink(`quick answer ${a.id} (${lang})`, a.u);
  }
  const search = menuFile('search', lang);
  if (!search || !data.search?.endsWith(search)) { problem(`the ${lang} search index is missing`); continue; }
  const sections = JSON.parse(readFileSync(join(site, 'js', search), 'utf8'));
  if (sections.length < 20) problem(`the ${lang} search index has only ${sections.length} sections`);
  for (const s of sections) checkLink(`search index (${lang})`, s.u);
}
if (answerIds.en !== answerIds.nl) problem('the quick answers differ between English and Dutch (data/answers.yaml)');

if (problems.length) {
  console.error(`${problems.length} problem${problems.length === 1 ? '' : 's'} found:\n` + problems.map((p) => '- ' + p).join('\n'));
  process.exit(1);
}
console.log(`Site OK: ${html.length} pages, ${links} links inside the site, ${listed.length} pages in the sitemap, no phone numbers, English and Dutch complete.`);
