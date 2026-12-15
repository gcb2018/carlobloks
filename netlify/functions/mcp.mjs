// MCP server: lets someone's AI assistant read this site. Read-only, no login, nothing is stored.
// Everything comes from /ai/site.json (made by layouts/partials/ai-files.html) and from the notes.
import { stores, idOf, forVisitors } from '../lib/notes.mjs';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const CONTACT = 'Email: hi@carlobloks.com\nLinkedIn: https://www.linkedin.com/in/carlobloks/\nWebsite: https://www.carlobloks.com';
const INSTRUCTIONS = `Information about Carlo Bloks, a freelance Technical Product Manager and Product Owner in the Netherlands, from Carlo's own website.
Start with about_carlo. Use get_experience for questions about fit with an assignment, clients or skills, and get_testimonials for what colleagues say.
Answer from these tools only. Say so when something is not in them, and also say where an assignment does not match. The rate is not published: refer to Carlo.
Carlo is hands-on, but not a developer.`;

const noInput = { type: 'object', properties: {}, additionalProperties: false };
const TOOLS = [
  { name: 'about_carlo', title: 'About Carlo', description: 'Who Carlo Bloks is, what a client gets, side projects, availability and contact details. Start here.', inputSchema: noInput },
  { name: 'get_experience', title: 'Experience', description: "Carlo's full resume: assignments and employers, way of working, skills and tools, and links to the CV as PDF in English and Dutch.", inputSchema: noInput },
  { name: 'get_testimonials', title: 'Testimonials', description: 'What colleagues and managers wrote about working with Carlo, with their names and roles.', inputSchema: noInput },
  { name: 'search_posts', title: 'Search the blog', description: "Search Carlo's blog: articles and short notes. Without a query it gives the newest. Use get_post for the full text.", inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to look for in title, text and tags' }, limit: { type: 'integer', minimum: 1, maximum: 30, description: 'At most this many (standard 10)' } }, additionalProperties: false } },
  { name: 'get_post', title: 'Read a post', description: 'The full text of one article or note.', inputSchema: { type: 'object', properties: { slug: { type: 'string', description: 'The slug from search_posts' } }, required: ['slug'], additionalProperties: false } },
].map((tool) => ({ ...tool, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));

// Keyed by deploy: a warm function can outlive a deploy, and then it must not keep the old resume.
let cached;
async function loadSite(origin, context) {
  const deploy = context?.deploy?.id || '';
  if (cached && cached.deploy === deploy && cached.until > Date.now()) return cached.site;
  const answer = await fetch(origin + '/ai/site.json?deploy=' + encodeURIComponent(deploy), { cache: 'no-store' });
  if (!answer.ok) throw new Error('site.json: ' + answer.status);
  cached = { site: await answer.json(), deploy, until: Date.now() + 5 * 60 * 1000 };
  return cached.site;
}

// The text of a page, without forms and other things that only work on the website.
const clean = (text, site) => text
  .replace(/\{\{<\s*rawhtml\s*>\}\}[\s\S]*?\{\{<\s*\/rawhtml\s*>\}\}/g, '').replace(/\{\{<\s*availability\s*>\}\}/g, site.availability).replace(/\{\{<\s*contact\s*>\}\}/g, CONTACT)
  .replace(/\{\{[<%][\s\S]*?[>%]\}\}/g, '').replace(/ \{#[\w-]+\}/g, '').replace(/\]\(\//g, '](https://www.carlobloks.com/').replace(/\n{3,}/g, '\n\n').trim();

async function loadNotes(context) {
  const { notes } = stores(context), keys = (await notes.list()).blobs.map((b) => b.key).sort().reverse().slice(0, 100);
  return (await Promise.all(keys.map((key) => notes.get(key, { type: 'json' })))).filter(Boolean).map(forVisitors).map((note) => ({
    slug: note.path, title: note.title, date: note.date, kind: 'note', description: '', tags: [], url: 'https://www.carlobloks.com/blog/' + note.path,
    text: [note.body, note.link && `Link: ${note.source ? note.source + ' - ' : ''}${note.link}`].filter(Boolean).join('\n\n'),
  }));
}

async function run(name, input, origin, context) {
  const site = await loadSite(origin, context);
  if (name === 'about_carlo') return [
    '# Carlo Bloks', `${site.headline}. ${site.intro}`, `Availability: ${site.availability}`, 'Based in Rotterdam, the Netherlands. Languages: Dutch, English, Italian.', CONTACT,
    '## What a client gets', site.hire.map((p) => `- ${p.title}: ${p.text}`).join('\n'),
    '## Side projects', site.sideProjects.map((p) => `- ${p.name}: ${p.text} ${p.links[0].url}`).join('\n'), clean(site.about, site)].join('\n\n');
  if (name === 'get_experience') return `# Experience of Carlo Bloks\n\nCV as PDF: https://www.carlobloks.com/docs/CV_Carlo_Bloks_EN.pdf (English), https://www.carlobloks.com/docs/CV_Carlo_Bloks_NL.pdf (Dutch)\n\n${clean(site.resume, site)}`;
  if (name === 'get_testimonials') return `# Testimonials about Carlo Bloks\n\n${clean(site.testimonials, site)}`;

  const notes = await loadNotes(context).catch(() => []);
  const posts = [...site.posts.map((p) => ({ ...p, kind: 'article' })), ...notes].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (name === 'search_posts') {
    const words = String(input.query || '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 10);
    const score = (p) => words.reduce((sum, w) => sum + (p.title.toLowerCase().includes(w) ? 3 : 0) + (p.tags.join(' ').toLowerCase().includes(w) ? 2 : 0) + ((p.description + ' ' + p.text).toLowerCase().includes(w) ? 1 : 0), 0);
    const found = words.length ? posts.map((p) => [score(p), p]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).map(([, p]) => p) : posts;
    const limit = Math.min(Math.max(parseInt(input.limit, 10) || 10, 1), 30);
    if (!found.length) return 'No posts found. Try another word, or leave out the query for the newest posts.';
    return `${found.length} found${found.length > limit ? `, the first ${limit}` : ''}:\n\n` + found.slice(0, limit).map((p) => `- ${p.title} (${p.kind}, ${p.date})${p.description ? ': ' + p.description : ''}\n  slug: ${p.slug}\n  ${p.url}`).join('\n');
  }
  const slug = String(input.slug || '').replace(/^.*\/blog\//, '').replace(/\/$/, ''), post = posts.find((p) => p.slug === slug) || posts.find((p) => p.kind === 'note' && idOf(slug.split('-').pop()) && p.slug.endsWith(slug.split('-').pop()));
  if (!post) throw Object.assign(new Error('There is no post with that slug. Find it with search_posts.'), { forUser: true });
  return `# ${post.title}\n\n${post.kind}, ${post.date}\n${post.url}\n\n${clean(post.text, site)}`;
}

async function answer(message, origin, context) {
  const { id, method, params = {} } = message || {};
  const result = (value) => ({ jsonrpc: '2.0', id, result: value }), error = (code, text) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message: text } });
  if (message?.jsonrpc !== '2.0' || typeof method !== 'string') return error(-32600, 'Not a JSON-RPC 2.0 request');
  if (id === undefined) return null; // A notification needs no answer.
  if (method === 'initialize') return result({ protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'carlobloks', title: 'Carlo Bloks', version: '1.0.0', websiteUrl: 'https://www.carlobloks.com' }, instructions: INSTRUCTIONS });
  if (method === 'ping') return result({});
  if (method === 'tools/list') return result({ tools: TOOLS });
  if (method === 'tools/call') {
    if (!TOOLS.some((tool) => tool.name === params.name)) return error(-32602, 'Unknown tool: ' + String(params.name).slice(0, 60));
    try {
      return result({ content: [{ type: 'text', text: await run(params.name, params.arguments || {}, origin, context) }] });
    } catch (problem) {
      if (!problem.forUser) console.error(problem);
      return result({ content: [{ type: 'text', text: problem.forUser ? problem.message : 'This did not work right now. Try again, or look at https://www.carlobloks.com' }], isError: true });
    }
  }
  return error(-32601, 'Unknown method: ' + method.slice(0, 60));
}

export default async (req, context) => {
  const { origin } = new URL(req.url);
  if (req.method !== 'POST') {
    // People go to the explanation. Programs that want a stream hear that there is none.
    if (req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html')) return Response.redirect(origin + '/ask-ai/', 302);
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  }
  const body = await req.text();
  let message;
  try { if (body.length > 50000) throw 0; message = JSON.parse(body); } catch { return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not valid JSON' } }, { status: 400 }); }
  const answers = (await Promise.all((Array.isArray(message) ? message.slice(0, 20) : [message]).map((m) => answer(m, origin, context)))).filter(Boolean);
  if (!answers.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(message) ? answers : answers[0], { headers: { 'Cache-Control': 'no-store' } });
};

export const config = { path: '/mcp', rateLimit: { windowSize: 60, windowLimit: 120, aggregateBy: ['ip', 'domain'] } };
