// The page of one note: the normal Notes page of the site, with the note in it.
import { stores, idOf, forVisitors } from '../lib/notes.mjs';

const safe = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export default async (req, context) => {
  const url = new URL(req.url), nl = url.pathname.startsWith('/nl/'), list = nl ? '/nl/notes/' : '/notes/';
  const id = idOf(context.params.slug.split('-').pop());
  const saved = id && (await stores(context).notes.get(id, { type: 'json' })), note = saved && forVisitors(saved);
  // An old or shortened address goes to the right one.
  if (note && context.params.slug !== note.path) return Response.redirect(url.origin + list + note.path, 301);

  const shell = await fetch(url.origin + list);
  let html = await shell.text();
  const back = `<p class="note-back"><a href="${list}">← ${nl ? 'Alle notes' : 'All notes'}</a></p>`;
  const title = note ? note.title : nl ? 'Deze note bestaat niet (meer)' : 'This note is not here (anymore)';
  const date = note && new Date(note.date).toLocaleDateString(nl ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const main = !note ? `${back}<h1>${title}</h1>` : `<article class="note-page">${back}
  <h1>${safe(note.title)}</h1>
  <p class="note-meta">${date}${note.site ? ' · ' + safe(note.site) : ''}</p>
  ${note.image ? `<img src="${note.image}" alt="${safe(note.source || note.title)}">` : ''}
  ${note.body ? `<div class="note-body">${note.body.split('\n\n').map((p) => `<p>${safe(p)}</p>`).join('')}</div>` : ''}
  ${note.link ? `<a class="note-go" href="${safe(note.link)}" target="_blank" rel="noopener"><span>${safe(note.source || (nl ? 'Bekijk het op ' : 'See it on ') + note.site)}</span><small>${safe(note.site)} ↗</small></a>` : ''}
</article>`;
  const put = (pattern, value) => { html = html.replace(pattern, () => value); };
  const set = (name, value) => { html = html.replace(new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*`, 'g'), (_, start) => start + safe(value)); };
  put(/<header class="page-header">[\s\S]*?(?=<\/main>)/, main + '\n');
  put(/<title>[^<]*<\/title>/, `<title>${safe(title)} | Carlo Bloks</title>`);
  put(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '');
  for (const name of ['og:title', 'twitter:title']) set(name, title);
  for (const name of ['description', 'og:description', 'twitter:description']) set(name, note ? note.body || note.source || note.title : title);
  if (note) {
    set('og:url', url.origin + list + note.path);
    if (note.image) for (const name of ['og:image', 'twitter:image']) set(name, url.origin + note.image);
    // The other language, the canonical address and the remembered language point to this note, not to the list.
    html = html.replace(/<(?:link|a)\b[^>]*(?:hreflang|rel="canonical")[^>]*>/g, (tag) => tag.replace(/notes\/"/, `notes/${note.path}"`)).replace('location.replace("/nl/notes/"', `location.replace("/nl/notes/${note.path}"`);
  }
  return new Response(html, { status: note ? 200 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "frame-ancestors 'self'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, max-age=60' } });
};

export const config = { path: ['/notes/:slug', '/nl/notes/:slug'], method: 'GET', preferStatic: true };
