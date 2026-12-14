// Shared by the notes API and the page of a single note.
import { getStore } from '@netlify/blobs';

// Previews have their own notes, so a test never ends up on the real site.
export function stores(context) {
  const name = context.deploy?.context === 'production' ? 'notes' : 'notes-preview';
  return { notes: getStore({ name, consistency: 'strong' }), photos: getStore({ name: name + '-photos', consistency: 'strong' }) };
}

// A note is saved under its time (2026-12-14T16-10-38-721). In addresses that is a short code.
export const codeOf = (id) => Date.parse(id.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})$/, 'T$1:$2:$3.$4Z')).toString(36);
export function idOf(code) {
  const time = parseInt(code, 36);
  return time > 1.7e12 && time < 4e12 ? new Date(time).toISOString().replace(/[:.]/g, '-').replace('Z', '') : null;
}

// What a visitor sees: the first line is the title, the rest is the text.
export function forVisitors(note) {
  const [first = '', ...more] = (note.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const site = note.link ? new URL(note.link).hostname.replace(/^(www|m|old)\./, '').replace(/^youtu\.be$/, 'youtube.com') : null;
  const title = first || note.title || (site ? 'A link to ' + site : 'Photo');
  const words = title.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-[^-]*$/, (end) => (title.length > 60 ? '' : end));
  return {
    code: codeOf(note.id), path: (words ? words + '-' : '') + codeOf(note.id), date: note.date.slice(0, 10), title, body: more.join('\n\n'),
    link: note.link, site, source: first ? note.title : null, image: note.photo ? '/api/notes/photo/' + codeOf(note.id) : null,
  };
}
