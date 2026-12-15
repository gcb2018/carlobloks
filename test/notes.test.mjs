// The notes from Carlo's phone (netlify/functions/notes.mjs and netlify/lib/notes.mjs).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { blobs, KEY, KEY_HASH } from './setup.mjs';

const { makeHandler, cleanJpeg } = await import('../netlify/functions/notes.mjs');
const { forVisitors, idOf, codeOf } = await import('../netlify/lib/notes.mjs');
const handler = makeHandler(KEY_HASH);
const production = { deploy: { context: 'production' }, params: {} };
const preview = { deploy: { context: 'deploy-preview' }, params: {} };
const send = (fields, key = KEY, context = production) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return handler(new Request('https://x/api/notes', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: form }), context);
};
const list = async (context = production) => (await handler(new Request('https://x/api/notes'), context)).json();

beforeEach(() => blobs.clear());

test('only the key from the phone may post or delete', async () => {
  assert.equal((await send({ text: 'Hello' }, 'WRONG')).status, 401);
  assert.equal((await send({ undo: 'yes' }, 'WRONG')).status, 401);
  assert.equal((await list()).notes.length, 0);
});

test('a note without a link is posted and listed, newest first', async () => {
  assert.equal((await send({ text: 'First note\nwith a second line' })).status, 200);
  await new Promise((r) => setTimeout(r, 5));
  await send({ text: 'Second note' });
  const { notes } = await list();
  assert.deepEqual(notes.map((n) => n.title), ['Second note', 'First note']);
  assert.equal(notes[1].body, 'with a second line');
});

test('an empty note is refused', async () => {
  assert.equal((await send({ text: '   ' })).status, 400);
});

test('undo deletes only the newest note', async () => {
  await send({ text: 'Keep me' });
  await new Promise((r) => setTimeout(r, 5));
  await send({ text: 'Oops' });
  await send({ undo: 'yes' });
  assert.deepEqual((await list()).notes.map((n) => n.title), ['Keep me']);
});

test('notes on a preview never end up on the real site', async () => {
  await send({ text: 'Only a test' }, KEY, preview);
  assert.equal((await list(production)).notes.length, 0);
  assert.equal((await list(preview)).notes.length, 1);
});

test('the address of a note leads back to the same note', () => {
  const id = '2026-12-14T16-10-38-721';
  assert.equal(idOf(codeOf(id)), id);
  assert.equal(idOf('abc'), null, 'too short to be a time');
  const visible = forVisitors({ id, date: '2026-12-14T16:10:38.721Z', text: 'Café über alles?', link: 'https://www.youtube.com/watch?v=x', photo: false });
  assert.match(visible.path, /^cafe-uber-alles-[a-z0-9]+$/);
  assert.equal(visible.site, 'youtube.com');
});

test('a photo loses its hidden data, such as the place, but keeps which way is up', () => {
  // A tiny JPEG: start, an Exif block with orientation 6 and a GPS entry, a comment, then the picture data.
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 2,
    0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0,          // orientation = 6
    0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 0x26,       // GPS info pointer
    0, 0, 0, 0, ...Array.from('GPS 51.9 4.5', (c) => c.charCodeAt(0))];
  const app1 = [0xff, 0xe1, 0, exif.length + 2, ...exif];
  const comment = [0xff, 0xfe, 0, 9, ...Array.from('secret!', (c) => c.charCodeAt(0))];
  const picture = [0xff, 0xda, 0, 4, 1, 2, 0xff, 0xd9];
  const clean = cleanJpeg(Uint8Array.from([0xff, 0xd8, ...app1, ...comment, ...picture]));
  const text = String.fromCharCode(...clean);
  assert.ok(!text.includes('GPS'), 'no place');
  assert.ok(!text.includes('secret'), 'no comment');
  assert.ok(text.includes('Exif'), 'a new small Exif block for the orientation');
  assert.equal(clean[clean.length - 1], 0xd9, 'the picture itself is still there');
  assert.equal(cleanJpeg(Uint8Array.from([1, 2, 3])), null, 'not a JPEG');
});
