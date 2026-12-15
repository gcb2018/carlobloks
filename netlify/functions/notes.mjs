// Carlo's notes: short posts with a link or a photo, sent from a phone (Shortcuts app). No deploy needed.
//   GET    /api/notes?before=<code>    the newest notes, for the list
//   GET    /api/notes/photo/<code>     the picture of a note
//   POST   /api/notes                  new note: form fields text, shared (text or link), photo
//   POST   /api/notes with undo=yes    delete the newest note
import { createHash, timingSafeEqual } from 'node:crypto';
import { stores, idOf, codeOf, forVisitors } from '../lib/notes.mjs';

// SHA-256 of the key. The key itself is only on Carlo's phone and at home.
const KEY_HASH = 'c3fae4f67ef007a46ba43e1429f3adfdf395ab4df80a6b5704102c0b110e2aad';
const PAGE = 30;
const text = (message, status = 200) => new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

// The link in what was shared, without the parts that only track people.
function findLink(shared) {
  const found = String(shared || '').match(/https?:\/\/[^\s<>"]+/);
  if (!found) return null;
  try {
    const url = new URL(found[0]);
    if (/(^|\.)reddit\.com$/.test(url.hostname) && url.pathname.includes('/comments/')) url.search = '';
    for (const name of [...url.searchParams.keys()]) if (/^(utm_.*|igsh|igshid|fbclid|gclid|si|share_id|rdt|ref|ref_source|ref_share|context)$/i.test(name)) url.searchParams.delete(name);
    return url.href;
  } catch { return null; }
}

const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const isPublic = (url) => /^https?:$/.test(url.protocol) && /\.[a-z]{2,}$/i.test(url.hostname) && !/\.(local|internal|lan|home)$/i.test(url.hostname);
const get = (url) => {
  if (!isPublic(new URL(url))) throw new Error('not a public address');
  return fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'carlobloks.com notes (link preview)', Accept: 'text/html,application/json,image/*' } });
};
const tidy = (title) => (title ? decode(String(title)).replace(/\s+/g, ' ').trim().slice(0, 200) : '') || null;

// Title and picture of the page behind the link, as far as that site shares them.
async function lookUp(link) {
  const { hostname } = new URL(link);
  try {
    const card = /(^|\.)(youtube\.com|youtu\.be)$/.test(hostname) ? 'https://www.youtube.com/oembed?format=json&url=' : /(^|\.)reddit\.com$/.test(hostname) ? 'https://www.reddit.com/oembed?url=' : null;
    if (card) {
      const answer = await get(card + encodeURIComponent(link)), found = answer.ok ? await answer.json() : {};
      return { title: tidy(found.title), picture: found.thumbnail_url || null };
    }
    const answer = await get(link);
    if (!answer.ok || !/html/.test(answer.headers.get('content-type') || '')) return {};
    const html = (await answer.text()).slice(0, 400000);
    const meta = (name) => html.match(new RegExp('<meta[^>]+(?:property|name)=["\']' + name + '["\'][^>]*>', 'i'))?.[0].match(/content=(["'])([\s\S]*?)\1/i)?.[2];
    const picture = meta('og:image') || meta('twitter:image');
    const title = tidy(meta('og:title') || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
    // A login page says nothing about the post.
    if (/^(instagram|log ?in|login|facebook|linkedin|x|tiktok)\b.{0,20}$/i.test(title || '')) return {};
    return { title, picture: picture ? new URL(decode(picture), link).href : null };
  } catch { return {}; }
}

// Removes everything a phone hides in a photo, such as the place. Only keeps which way is up.
export function cleanJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), keep = [];
  let at = 2, turn = 1;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xda) { keep.push(bytes.subarray(at)); break; }
    const size = view.getUint16(at + 2) + 2;
    if (size < 4 || at + size > bytes.length) return null;
    if (marker === 0xe1 && bytes[at + 4] === 0x45 && bytes[at + 5] === 0x78) {
      try {
        const start = at + 10, little = view.getUint16(start) === 0x4949, list = start + view.getUint32(start + 4, little);
        for (let i = 0; i < view.getUint16(list, little); i++) {
          const entry = list + 2 + i * 12;
          if (view.getUint16(entry, little) === 0x0112) turn = view.getUint16(entry + 8, little);
        }
      } catch {}
    }
    // Keep the picture itself (no app data or comments), except JFIF, the colour profile and Adobe's colour flag.
    const isAppOrComment = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    const isColourProfile = marker === 0xe2 && String.fromCharCode(...bytes.subarray(at + 4, at + 15)) === 'ICC_PROFILE';
    if (!isAppOrComment || marker === 0xe0 || marker === 0xee || isColourProfile) keep.push(bytes.subarray(at, at + size));
    at += size;
  }
  const up = turn > 1 && turn < 9 ? [Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0])] : [];
  return new Uint8Array(Buffer.concat([Uint8Array.from([0xff, 0xd8]), ...up, ...keep]));
}

// Which kind of picture this really is. Photos of Carlo lose their hidden data.
function checkPicture(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) { const clean = cleanJpeg(bytes); return clean && { bytes: clean, type: 'image/jpeg' }; }
  const start = String.fromCharCode(...bytes.subarray(0, 12));
  if (start.startsWith('\x89PNG')) return { bytes, type: 'image/png' };
  if (start.startsWith('RIFF') && start.endsWith('WEBP')) return { bytes, type: 'image/webp' };
  return null;
}
async function fetchPicture(url) {
  try {
    const answer = await get(url);
    if (!answer.ok || +(answer.headers.get('content-length') || 0) > 4e6) return null;
    const bytes = new Uint8Array(await answer.arrayBuffer());
    return bytes.length > 4e6 ? null : checkPicture(bytes);
  } catch { return null; }
}

// The tests pass their own key; the site uses KEY_HASH.
export const makeHandler = (keyHash = KEY_HASH) => async (req, context) => {
  const { notes, photos } = stores(context), url = new URL(req.url);
  const newestFirst = async () => (await notes.list()).blobs.map((b) => b.key).sort().reverse();

  if (req.method === 'GET') {
    if (context.params.code) {
      const id = idOf(context.params.code), photo = id && (await photos.getWithMetadata(id, { type: 'arrayBuffer' }));
      if (!photo) return text('Not found', 404);
      return new Response(photo.data, { headers: { 'Content-Type': photo.metadata?.type || 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, max-age=86400' } });
    }
    const before = idOf(url.searchParams.get('before') || '');
    const keys = (await newestFirst()).filter((key) => !before || key < before), page = keys.slice(0, PAGE);
    const found = (await Promise.all(page.map((key) => notes.get(key, { type: 'json' })))).filter(Boolean).map(forVisitors);
    return Response.json({ notes: found, more: keys.length > PAGE }, {
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, max-age=20', 'Netlify-Vary': 'query=before' },
    });
  }

  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '').trim().toUpperCase();
  if (!timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(keyHash, 'hex'))) return text('The key is not right.', 401);

  const form = await req.formData().catch(() => null);
  if (!form) return text('Nothing arrived.', 400);

  if (form.get('undo') === 'yes') {
    const [last] = await newestFirst();
    if (!last) return text('There are no notes to delete.');
    const note = await notes.get(last, { type: 'json' });
    await notes.delete(last);
    if (note?.photo) await photos.delete(last);
    return text('Deleted: ' + (note ? forVisitors(note).title : 'your last note'));
  }

  const shared = String(form.get('shared') || ''), link = findLink(form.get('text')) || findLink(shared);
  // Without a link, shared text is a quote that belongs to the note.
  const words = [String(form.get('text') || ''), link ? '' : shared].map((s) => s.trim()).filter(Boolean).join('\n\n').replace(link ? /https?:\/\/[^\s<>"]+/ : /$^/, '').trim().slice(0, 4000);
  const file = form.get('photo');
  let picture = null;
  if (file && typeof file !== 'string' && file.size) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const clean = bytes[0] === 0xff ? cleanJpeg(bytes) : null;
    if (!clean) return text('That photo did not work. It has to be a JPEG.', 400);
    picture = { bytes: clean, type: 'image/jpeg' };
  }
  if (!words && !link && !picture) return text('There was nothing in it, so I posted nothing.', 400);

  const page = link ? await lookUp(link) : {};
  if (!picture && page.picture) picture = await fetchPicture(page.picture);
  const date = new Date().toISOString(), id = date.replace(/[:.]/g, '-').replace('Z', '');
  if (picture) await photos.set(id, new Blob([picture.bytes]), { metadata: { type: picture.type } });
  const note = { id, date, text: words, link, title: page.title || null, photo: !!picture };
  await notes.setJSON(id, note);
  return text('Posted! ' + url.origin + '/blog/' + forVisitors(note).path);
};

export default makeHandler();

export const config = { path: ['/api/notes', '/api/notes/photo/:code'], method: ['GET', 'POST'], rateLimit: { windowSize: 60, windowLimit: 100, aggregateBy: ['ip', 'domain'] } };
