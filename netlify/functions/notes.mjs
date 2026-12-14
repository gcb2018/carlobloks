// Carlo's notes: short posts with a link or a photo, sent from a phone (Shortcuts app). No deploy needed.
//   GET    /api/notes?before=<id>      the newest notes, for the page
//   GET    /api/notes/photo/<id>       a photo
//   POST   /api/notes                  new note: form fields text, shared (text or link), photo (JPEG)
//   POST   /api/notes with undo=yes    delete the newest note
import { createHash, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

// SHA-256 of the key. The key itself is only on Carlo's phone and at home.
const KEY_HASH = 'c3fae4f67ef007a46ba43e1429f3adfdf395ab4df80a6b5704102c0b110e2aad';
const PAGE = 20;
const text = (message, status = 200) => new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

// The link in what was shared, without the parts that only track people.
function findLink(shared) {
  const found = String(shared || '').match(/https?:\/\/[^\s<>"]+/);
  if (!found) return null;
  try {
    const url = new URL(found[0]);
    for (const name of [...url.searchParams.keys()]) if (/^(utm_.*|igsh|igshid|fbclid|gclid|si|share_id|rdt|ref|ref_source|ref_share|context)$/i.test(name)) url.searchParams.delete(name);
    return url.href;
  } catch { return null; }
}

// Reddit's short share links contain a code of the person who shared them. Use the real address.
async function unmask(link) {
  const url = new URL(link);
  if (!/(^|\.)reddit\.com$/.test(url.hostname) || !/\/s\/\w+/.test(url.pathname)) return link;
  for (const agent of ['curl/8.7.1', 'Mozilla/5.0 (compatible; link title)']) {
    try {
      const answer = await fetch(link, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': agent } });
      const real = answer.headers.get('location');
      if (real && /\/comments\//.test(real)) { const found = new URL(real, link); return found.origin + found.pathname; }
    } catch {}
  }
  // Not found: better the community than the code.
  return url.origin + url.pathname.replace(/\/s\/.*$/, '/');
}

const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

// The title of the page behind the link. Nice to have: without it the note shows the site name.
async function findTitle(link) {
  const { hostname } = new URL(link);
  // Instagram, Facebook and the like only give a login page.
  if (/(^|\.)(instagram|facebook|threads|tiktok|linkedin|x|twitter)\.(com|net)$/.test(hostname) || !/\.[a-z]{2,}$/i.test(hostname)) return null;
  const get = (url) => fetch(url, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; link title)', Accept: 'text/html,application/json' } });
  try {
    const card = /(^|\.)(youtube\.com|youtu\.be)$/.test(hostname) ? 'https://www.youtube.com/oembed?format=json&url=' : /(^|\.)reddit\.com$/.test(hostname) ? 'https://www.reddit.com/oembed?url=' : null;
    if (card) {
      const answer = await get(card + encodeURIComponent(link));
      return answer.ok ? (await answer.json()).title?.slice(0, 200) || null : null;
    }
    const answer = await get(link);
    if (!answer.ok || !/html/.test(answer.headers.get('content-type') || '')) return null;
    const html = (await answer.text()).slice(0, 300000);
    const og = html.match(/<meta[^>]+property=["']og:title["'][^>]*>/i)?.[0].match(/content=(["'])([\s\S]*?)\1/i)?.[2];
    const title = og || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    return title ? decode(title).replace(/\s+/g, ' ').trim().slice(0, 200) || null : null;
  } catch { return null; }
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

export default async (req, context) => {
  // Previews have their own notes, so a test never ends up on the real site.
  const name = context.deploy?.context === 'production' ? 'notes' : 'notes-preview';
  const notes = getStore({ name, consistency: 'strong' }), photos = getStore({ name: name + '-photos', consistency: 'strong' });
  const url = new URL(req.url);
  const newestFirst = async () => (await notes.list()).blobs.map((b) => b.key).sort().reverse();

  if (req.method === 'GET') {
    if (context.params.id) {
      const photo = /^[\w-]+$/.test(context.params.id) ? await photos.get(context.params.id, { type: 'arrayBuffer' }) : null;
      if (!photo) return text('Not found', 404);
      return new Response(photo, { headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400', 'Netlify-CDN-Cache-Control': 'public, max-age=86400' } });
    }
    const before = url.searchParams.get('before');
    const keys = (await newestFirst()).filter((key) => !before || key < before), page = keys.slice(0, PAGE);
    const found = (await Promise.all(page.map((key) => notes.get(key, { type: 'json' })))).filter(Boolean);
    return Response.json({ notes: found, more: keys.length > PAGE }, {
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': 'public, max-age=20', 'Netlify-Vary': 'query=before' },
    });
  }

  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '').trim().toUpperCase();
  if (!timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(KEY_HASH, 'hex'))) return text('The key is not right.', 401);

  const form = await req.formData().catch(() => null);
  if (!form) return text('Nothing arrived.', 400);

  if (form.get('undo') === 'yes') {
    const [last] = await newestFirst();
    if (!last) return text('There are no notes to delete.');
    const note = await notes.get(last, { type: 'json' });
    await notes.delete(last);
    if (note?.photo) await photos.delete(last);
    return text('Deleted: ' + (note?.text || note?.title || note?.link || 'your last photo'));
  }

  const shared = String(form.get('shared') || ''), given = findLink(form.get('text')) || findLink(shared), link = given && await unmask(given);
  // Without a link, shared text is a quote that belongs to the note.
  const words = [String(form.get('text') || ''), link ? '' : shared].map((s) => s.trim()).filter(Boolean).join('\n\n').replace(/https?:\/\/[^\s<>"]+/, (found) => (link ? '' : found)).trim().slice(0, 2000);
  const file = form.get('photo');
  let photo = null;
  if (file && typeof file !== 'string' && file.size) {
    photo = cleanJpeg(new Uint8Array(await file.arrayBuffer()));
    if (!photo) return text('That photo did not work. It has to be a JPEG.', 400);
  }
  if (!words && !link && !photo) return text('There was nothing in it, so I posted nothing.', 400);

  const date = new Date().toISOString(), id = date.replace(/[:.]/g, '-').replace('Z', '');
  if (photo) await photos.set(id, new Blob([photo]));
  await notes.setJSON(id, { id, date, text: words, link, title: link ? await findTitle(link) : null, photo: !!photo });
  return text('Posted! ' + url.origin + '/notes/');
};

export const config = { path: ['/api/notes', '/api/notes/photo/:id'], method: ['GET', 'POST'], rateLimit: { windowSize: 60, windowLimit: 60, aggregateBy: ['ip', 'domain'] } };
