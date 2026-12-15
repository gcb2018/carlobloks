// The AI connection (netlify/functions/mcp.mjs), with the real content of the built site.
// Needs a build first (hugo -d public, or SITE_DIR=<folder>), because it reads /ai/site.json from it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { blobs, PHONE } from './setup.mjs';

const siteDir = process.env.SITE_DIR || 'public';
const built = existsSync(join(siteDir, 'ai/site.json'));
const { default: handler } = await import('../netlify/functions/mcp.mjs');
const context = { deploy: { context: 'production', id: 'test' }, params: {} };
const realFetch = globalThis.fetch;

before(() => {
  globalThis.fetch = async (url) => {
    const path = new URL(url).pathname;
    if (path === '/ai/site.json' && built) return new Response(readFileSync(join(siteDir, 'ai/site.json')), { headers: { 'content-type': 'application/json' } });
    return new Response('not found', { status: 404 });
  };
  blobs.clear();
});
after(() => { globalThis.fetch = realFetch; });

let id = 0;
const call = async (method, params) => {
  const res = await handler(new Request('https://www.carlobloks.com/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) }), context);
  return res.json();
};
const tool = async (name, args = {}) => (await call('tools/call', { name, arguments: args })).result;

test('a browser is sent to the page that explains it', async () => {
  const res = await handler(new Request('https://www.carlobloks.com/mcp', { headers: { accept: 'text/html' } }), context);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://www.carlobloks.com/ask-ai/');
});

test('it introduces itself and lists five read-only tools', async () => {
  const init = await call('initialize', { protocolVersion: '2025-06-18' });
  assert.equal(init.result.serverInfo.name, 'carlobloks');
  const { tools } = (await call('tools/list')).result;
  assert.deepEqual(tools.map((t) => t.name).sort(), ['about_carlo', 'get_experience', 'get_post', 'get_testimonials', 'search_posts']);
  for (const t of tools) assert.equal(t.annotations.readOnlyHint, true, t.name + ' is read-only');
});

test('nonsense gets a clear error', async () => {
  assert.equal((await call('tools/call', { name: 'delete_everything' })).error.code, -32602);
  const res = await handler(new Request('https://www.carlobloks.com/mcp', { method: 'POST', body: '{not json' }), context);
  assert.equal(res.status, 400);
});

test('every tool answers from the site, and never with a phone number', { skip: !built && 'build the site first' }, async () => {
  const about = await tool('about_carlo');
  assert.match(about.content[0].text, /Carlo Bloks/);
  const experience = await tool('get_experience');
  assert.match(experience.content[0].text, /CSPO/, 'education and certificate are on the resume');
  const testimonials = await tool('get_testimonials');
  assert.ok(testimonials.content[0].text.length > 500);
  const search = await tool('search_posts', { query: 'product owner' });
  assert.match(search.content[0].text, /found/);
  const slug = search.content[0].text.match(/slug: (\S+)/)[1];
  const post = await tool('get_post', { slug });
  assert.ok(!post.isError);
  for (const answer of [about, experience, testimonials, search, post]) assert.doesNotMatch(answer.content[0].text, PHONE);
});

test('the answers contain no forms or Hugo code', { skip: !built && 'build the site first' }, async () => {
  for (const name of ['about_carlo', 'get_experience']) {
    const text = (await tool(name)).content[0].text;
    assert.doesNotMatch(text, /\{\{[<%]|<form|formspree/i, name);
  }
});
