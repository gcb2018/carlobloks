// The page of one note: the normal Blog page of the site, with the note in it. Articles are static pages and go first.
import { stores, idOf, forVisitors } from '../lib/notes.mjs';

const safe = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Instagram and Reddit don't give their pictures to other sites, but do have an official way to show a post.
// credentialless: the browser keeps no cookies of them (Chrome; Safari and Firefox block those by themselves).
function embed(link) {
  const { hostname, pathname } = new URL(link);
  const instagram = /(^|\.)instagram\.com$/.test(hostname) && pathname.match(/\/(p|reel|tv)\/([\w-]+)/);
  const reddit = /(^|\.)reddit\.com$/.test(hostname) && pathname.match(/^\/(r|user)\/[\w-]+\/comments\/\w+(\/[^/]*)?/);
  const [name, src, height] = instagram ? ['Instagram', `https://www.instagram.com/${instagram[1]}/${instagram[2]}/embed/`, 720]
    : reddit ? ['Reddit', `https://embed.reddit.com${reddit[0].replace(/\/?$/, '/')}?embed=true&theme=dark&showmedia=true`, 560] : [];
  if (!src) return '';
  return `<iframe class="note-embed" title="${name}" src="${safe(src)}" height="${height}" credentialless sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin-when-cross-origin"></iframe>
  <script>
    // The post tells how high it is.
    addEventListener('message', function (e) {
      var frame = document.querySelector('.note-embed');
      if (e.source !== frame.contentWindow || e.origin !== new URL(frame.src).origin) return;
      var m = e.data;
      try { if (typeof m === 'string') m = JSON.parse(m); } catch (x) { return; }
      var height = +(m && (m.type === 'MEASURE' ? m.details && m.details.height : m.type === 'resize.embed' ? m.data : 0));
      if (height > 100) frame.height = Math.min(height, 1600);
    });
  </script>`;
}

export default async (req, context) => {
  const url = new URL(req.url), list = '/blog/';
  const id = idOf(context.params.slug.split('-').pop());
  const saved = id && (await stores(context).notes.get(id, { type: 'json' })), note = saved && forVisitors(saved);
  // An old or shortened address goes to the right one.
  if (note && context.params.slug !== note.path) return Response.redirect(url.origin + list + note.path, 301);

  const shell = await fetch(url.origin + list);
  let html = await shell.text();
  const back = `<p class="note-back"><a href="${list}">← Blog</a></p>`;
  const title = note ? note.title : 'This post is not here (anymore)';
  const date = note && new Date(note.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const main = !note ? `${back}<h1>${title}</h1>` : `<article class="note-page">${back}
  <h1>${safe(note.title)}</h1>
  <p class="note-meta">${date}${note.site ? ' · ' + safe(note.site) : ''}</p>
  ${!note.image && note.link ? embed(note.link) : ''}
  ${note.image ? `<img src="${note.image}" alt="${safe(note.source || note.title)}">` : ''}
  ${note.body ? `<div class="note-body">${note.body.split('\n\n').map((p) => `<p>${safe(p)}</p>`).join('')}</div>` : ''}
  ${note.link ? `<a class="note-go" href="${safe(note.link)}" target="_blank" rel="noopener"><span>${safe(note.source || 'See it on ' + note.site)}</span><small>${safe(note.site)} ↗</small></a>` : ''}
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
    put(/(?<=<link rel="canonical" href=")[^"]*/, url.origin + list + note.path);
  }
  return new Response(html, { status: note ? 200 : 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "frame-ancestors 'self'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, max-age=60' } });
};

export const config = { path: '/blog/:slug', excludedPath: ['/blog/story-mapping-in-short'], method: 'GET', preferStatic: true };
