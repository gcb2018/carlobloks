// The search in the command menu (assets/js/find.js), with the real quick answers and, after a
// build, the real text of the site (SITE_DIR or public/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = {};
vm.runInNewContext(readFileSync(new URL('../assets/js/find.js', import.meta.url), 'utf8'), sandbox);
const { Find } = sandbox;

// data/answers.yaml without a YAML library: only what this file uses.
function loadAnswers(lang) {
  const text = readFileSync(new URL('../data/answers.yaml', import.meta.url), 'utf8');
  return text.split(/\n- id: /).slice(1).map((block) => {
    const id = block.split('\n')[0].trim();
    const keys = (block.match(/keys: \[(.*)\]/) || [, ''])[1].split(',').map((k) => k.trim()).filter(Boolean);
    const part = block.split(`\n  ${lang}:\n`)[1].split(/\n  \w+:\n/)[0] + '\n';
    const field = (name) => (part.match(new RegExp(`${name}: "?(.*?)"?\\n`)) || [, ''])[1];
    return { id, keys, q: field('q'), a: field('a'), u: field('link') };
  });
}
const en = Find.prepareAnswers(loadAnswers('en'));
const nl = Find.prepareAnswers(loadAnswers('nl'));
const first = (prepared, query) => (Find.answers(prepared, query)[0] || {}).id;

test('typical recruiter questions get the right quick answer', () => {
  const cases = {
    'are you available?': 'available', 'when can you start': 'available', 'is carlo certified?': 'certificate',
    'cspo': 'certificate', 'what is your hourly rate': 'rate', 'remote?': 'location', 'do you speak italian': 'languages',
    'how technical is he': 'technical', 'does he use claude code': 'ai', 'what did he study': 'education',
    'can I see references': 'references', 'download cv': 'cv', 'how many hours': 'hours', 'via an agency': 'agency',
    'which industries': 'industry', 'who is carlo': 'role', 'contact': 'contact', 'grafana': 'monitoring',
  };
  for (const [query, id] of Object.entries(cases)) assert.equal(first(en, query), id, query);
});

test('Dutch questions and typos work', () => {
  assert.equal(first(nl, 'wanneer ben je beschikbaar'), 'available');
  assert.equal(first(nl, 'wat is je uurtarief?'), 'rate');
  assert.equal(first(nl, 'ben je gecertificeerd'), 'certificate');
  assert.equal(first(nl, 'thuiswerken'), 'location');
  assert.equal(first(en, 'certifcate'), 'certificate');
  assert.equal(first(en, 'availble'), 'available');
});

test('small words alone find no answer, and neither does nonsense', () => {
  for (const query of ['what', 'is he', 'de', 'carlo', 'xyzzy', 'banana bread']) assert.equal(Find.answers(en, query).length, 0, query);
});

test('every answer is in both languages and has a link', () => {
  for (const lang of ['en', 'nl']) {
    for (const a of loadAnswers(lang)) {
      assert.ok(a.q && a.a && a.u, `${lang} ${a.id}`);
      assert.doesNotMatch(a.a, /\+?31\s?6|06[\s-]?\d{4}/, `${lang} ${a.id} has a phone number`);
    }
  }
});

const sections = [
  { t: 'Resume', h: 'Skills & tools', u: '/resume/#skills-tools', x: 'Platforms: Salesforce, Magento, Adyen, Algolia, Docker.' },
  { t: 'About', h: 'Practical', u: '/about/#practical', x: 'Freelance, 32 to 40 hours a week. Hybrid, anywhere in the Netherlands.' },
  { t: 'Pi-hole', h: '', u: '/blog/pihole/', x: 'Pi-hole blocks ads for the whole house. Magento is not here.' },
];

test('text search: every word must match, headings count more, typos are fixed', () => {
  const index = Find.prepareText(sections);
  assert.deepEqual([...Find.search(index, 'magento').map((r) => r.section.u)], ['/resume/#skills-tools', '/blog/pihole/']);
  assert.equal(Find.search(index, 'magneto')[0].section.u, '/resume/#skills-tools');
  assert.equal(Find.search(index, 'magento hybrid').length, 0);
  assert.equal(Find.search(index, 'practical')[0].section.u, '/about/#practical');
  assert.equal(Find.search(index, 'q').length, 0);
});

test('snippets show the found word and mark it', () => {
  const long = 'Intro words here. '.repeat(20) + 'The Magento platform was upgraded last year with care.';
  const piece = Find.snippet(long, ['magento']);
  assert.match(piece, /^….*Magento platform/);
  const parts = Find.highlight(piece, ['magento']);
  assert.deepEqual([...parts.filter((p) => p.mark).map((p) => p.text)], ['Magento']);
  assert.deepEqual([...Find.highlight('Café open', ['cafe']).filter((p) => p.mark).map((p) => p.text)], ['Café']);
});

// After a build: the real index.
const dir = process.env.SITE_DIR || 'public';
const built = existsSync(`${dir}/js`) && readdirSync(`${dir}/js`).filter((f) => /^search\.(en|nl)\..*\.json$/.test(f));
test('the built index finds real content', { skip: !built?.length && 'no build' }, () => {
  for (const file of built) {
    const index = Find.prepareText(JSON.parse(readFileSync(`${dir}/js/${file}`, 'utf8')));
    assert.ok(index.entries.length > 40, file);
    assert.match(Find.search(index, 'cspo')[0].section.u, /resume\/#/, file);
    assert.ok(Find.search(index, 'pihole').some((r) => r.section.u === '/blog/pihole/'), file);
  }
});
