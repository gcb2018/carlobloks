// The numbers from the house (netlify/functions/house.mjs): what goes in, and above all what a visitor may see.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { blobs, KEY, KEY_HASH, at, realTime } from './setup.mjs';

const { makeHandler } = await import('../netlify/functions/house.mjs');
const handler = makeHandler(KEY_HASH);
const post = async (body, key = KEY) => (await handler(new Request('https://x/api/house', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify(body) }))).status;
const get = async () => (await handler(new Request('https://x/api/house'))).json();
const base = { sun: 284, price: 0.318, today: 0.4, night: false };
const full = {
  ...base, battery: { soc: 14, state: 'discharging', source: null }, payback: { earned: 591.4, toGo: 3809 },
  gasMeter: 9787.1, gasPrice: 1.62, outdoor: 11.7, fossil: 48.9, tomorrow: 1.97, upSince: '2026-11-04T06:48:00+00:00',
  core: '2026.12.2', coreLatest: '2026.12.2', os: '18.5', osLatest: '18.5', backupAt: '2026-12-15T04:33:19+00:00', sensors: 751,
};

beforeEach(() => { blobs.clear(); at('2026-12-15T10:00:00Z'); });
after(realTime);

test('only the key from home may send numbers', async () => {
  assert.equal(await post(base, 'WRONG'), 401);
  assert.equal(await post(base), 200);
});

test('wrong or missing numbers are refused', async () => {
  assert.equal(await post({ ...base, sun: -5 }), 400);
  assert.equal(await post({ ...base, price: 'cheap' }), 400);
  assert.equal(await post({ sun: 1 }), 400);
});

test('the old message without the new numbers still works', async () => {
  assert.equal(await post(base), 200);
  const data = await get();
  assert.equal(data.sun, 280);
  assert.equal(data.price, 32);
  assert.equal(data.battery, null);
});

test('a visitor gets only these fields, never a meter reading or a running gas total', async () => {
  await post(full);
  const data = await get();
  assert.deepEqual(Object.keys(data).sort(), ['backupAt', 'battery', 'fossil', 'gas', 'heat', 'night', 'payback', 'price', 'sensors', 'sun', 'tomorrow', 'upSince', 'updated', 'versions', 'yesterday'].sort());
  const text = JSON.stringify(data);
  assert.ok(!text.includes('9787'), 'no gas meter reading');
  assert.ok(!/gasMeter|gasStart|gasHistory|today/.test(text), 'no private fields');
});

test('the battery is rounded to 10% and changes at most once an hour', async () => {
  await post({ ...full, battery: { soc: 14, state: 'charging', source: 'grid' } });
  assert.deepEqual((await get()).battery, { soc: 10, state: 'charging', source: 'grid' });
  at('2026-12-15T10:30:00Z');
  await post({ ...full, battery: { soc: 57, state: 'idle', source: null } });
  assert.equal((await get()).battery.soc, 10, 'half an hour later: still the old value');
  at('2026-12-15T11:01:00Z');
  await post({ ...full, battery: { soc: 57, state: 'idle', source: null } });
  assert.equal((await get()).battery.soc, 60);
});

test('gas: only finished months, against a year and two years earlier', async () => {
  await post(full);
  const { gas } = await get();
  assert.equal(gas.month, '2026-11', 'in December the last finished month is November');
  assert.equal(gas.m3, 89);
  assert.equal(gas.yearBefore, 88);
  assert.equal(gas.ytd, 581);
  assert.equal(gas.ytdPrev, 626);
});

test('gas: a new month is counted from the meter, also when the Toon was offline at midnight', async () => {
  at('2026-12-31T20:00:00Z'); await post(full);
  at('2027-01-01T01:00:00Z'); await post({ ...full, gasMeter: undefined });
  assert.equal((await get()).gas.month, '2026-11', 'December is not known yet, so November stays');
  at('2027-01-01T03:00:00Z'); await post({ ...full, gasMeter: 9835.6 });
  const { gas } = await get();
  assert.equal(gas.month, '2026-12');
  assert.equal(gas.m3, 95, 'meter at the first reading of January minus the reading at the start of December');
  assert.equal(gas.twoYearsBefore, 157, 'December 2024, before the airco');
});

test('heat: the same sums as the heating flow in Node-RED', async () => {
  await post(full);
  assert.deepEqual((await get()).heat, { outdoor: 12, airco: 8, gas: 18, winner: 'airco' });
  await post({ ...full, outdoor: -13 });
  assert.equal((await get()).heat.winner, 'gas', 'below -12°C the airco stays off');
  await post({ ...full, price: 0.9, outdoor: 0 });
  assert.equal((await get()).heat.winner, 'gas', 'expensive power: gas is cheaper');
});

test('versions: only up to date or not, and nothing that is not a version', async () => {
  await post({ ...full, core: '<script>' });
  assert.equal((await get()).versions, null);
  await post(full);
  assert.deepEqual((await get()).versions, { core: '2026.12.2', coreLatest: '2026.12.2', os: '18.5', osLatest: '18.5' });
});
