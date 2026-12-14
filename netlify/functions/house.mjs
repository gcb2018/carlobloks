// Today's numbers from Carlo's house, for the line in the footer.
// Home Assistant (a Node-RED flow) sends them with a secret key; the page reads them.
// Only sun and power price: nothing here may show whether someone is home.
import { createHash, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

// SHA-256 of the key. The key itself is only at home.
const KEY_HASH = '64df49cb176a7ffdc8736979e99e700c403b88aaccdbd61b13664843a53656e7';
const DAY = 24 * 60 * 60 * 1000;

const dateInHolland = (time) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(time);
const isNumber = (value, min, max) => typeof value === 'number' && value >= min && value <= max;

export default async (req) => {
  const store = getStore({ name: 'house', consistency: 'strong' });

  if (req.method === 'POST') {
    const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const hash = createHash('sha256').update(key).digest();
    if (!timingSafeEqual(hash, Buffer.from(KEY_HASH, 'hex'))) return new Response('No', { status: 401 });

    const body = await req.json().catch(() => null);
    // sun: watts now, price: euro per kWh now, today: kWh from the panels so far, night: the sun is down
    if (!body || !isNumber(body.sun, 0, 20000) || !isNumber(body.price, -2, 5) || !isNumber(body.today, 0, 150) || typeof body.night !== 'boolean')
      return new Response('Wrong numbers', { status: 400 });

    const now = Date.now();
    const day = dateInHolland(now);
    const last = await store.get('now', { type: 'json' });
    let yesterday = last && last.day === day ? last.yesterday : null;
    // First message of a new day: the last count of the day before is final.
    if (last && last.day === dateInHolland(now - DAY)) yesterday = last.today;
    await store.setJSON('now', { updated: now, day, sun: Math.round(body.sun / 10) * 10, night: body.night, price: Math.round(body.price * 100), today: Math.round(body.today * 10) / 10, yesterday });
    return new Response('OK');
  }

  const data = await store.get('now', { type: 'json' });
  return Response.json(data ? { updated: data.updated, sun: data.sun, night: data.night, price: data.price, yesterday: data.yesterday } : {}, {
    headers: { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, max-age=120' },
  });
};

export const config = { path: '/api/house', method: ['GET', 'POST'] };
