// Numbers from Carlo's house, for the line on the homepage and in the footer.
// Home Assistant (a Node-RED flow) sends them every 5 minutes with a secret key; the page reads them.
// Nothing here may show whether someone is home:
// - gas only per finished month (a running total would show daily use),
// - the battery rounded to 10% and at most once an hour,
// - no usage of the house itself, no heating state, no car, no coffee.
import { createHash, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

// SHA-256 of the key. The key itself is only at home.
const KEY_HASH = '64df49cb176a7ffdc8736979e99e700c403b88aaccdbd61b13664843a53656e7';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Gas per month in m³, from Home Assistant's statistics. New months are added by the code below.
// December 2024 is the last winter month before the airco (installed January 2025).
const GAS_HISTORY = {
  '2024-12': 157,
  '2025-01': 179, '2025-02': 113, '2025-03': 70, '2025-04': 36, '2025-05': 23, '2025-06': 21,
  '2025-07': 18, '2025-08': 16, '2025-09': 28, '2025-10': 34, '2025-11': 88, '2025-12': 65,
  '2026-01': 114, '2026-02': 84, '2026-03': 70, '2026-04': 54, '2026-05': 39, '2026-06': 28,
  '2026-07': 23, '2026-08': 13, '2026-09': 24, '2026-10': 43, '2026-11': 89,
};

// Gas meter reading (m³) at the start of the month the code started counting in.
// 9787.142 on 2026-12-15 minus the 46.84 m³ Home Assistant counted for December up to then.
const GAS_METER_START = { month: '2026-12', reading: 9740.3 };

const inHolland = (time, part) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(time).slice(0, part === 'month' ? 7 : 10);
const isNumber = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const isDate = (value) => typeof value === 'string' && value.length < 40 && !Number.isNaN(Date.parse(value));
const isVersion = (value) => typeof value === 'string' && /^[\w.\-]{1,20}$/.test(value);
const optional = (value, min, max) => (isNumber(value, min, max) ? value : null);
const monthBefore = (month, years) => `${Number(month.slice(0, 4)) - years}${month.slice(4)}`;
const previousMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// What a visitor may see about gas: the last finished month and the year so far, both with a year earlier.
function gasForVisitors(history, thisMonth) {
  // Just after a new month the last one may not be known yet (no meter reading): then the one before.
  let last = previousMonth(thisMonth);
  if (typeof history[last] !== 'number') last = previousMonth(last);
  if (typeof history[last] !== 'number') return null;
  const year = last.slice(0, 4);
  let ytd = 0, ytdPrev = 0, complete = true;
  for (let m = 1; m <= Number(last.slice(5)); m++) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const prev = monthBefore(key, 1);
    if (typeof history[key] !== 'number' || typeof history[prev] !== 'number') complete = false;
    else { ytd += history[key]; ytdPrev += history[prev]; }
  }
  return {
    month: last,
    m3: history[last],
    yearBefore: history[monthBefore(last, 1)] ?? null,
    twoYearsBefore: history[monthBefore(last, 2)] ?? null,
    ytd: complete ? Math.round(ytd) : null,
    ytdPrev: complete ? Math.round(ytdPrev) : null,
  };
}

function readBody(body) {
  // Required, as before: sun (watts now), price (euro per kWh now), today (kWh from the panels), night.
  if (!body || !isNumber(body.sun, 0, 20000) || !isNumber(body.price, -2, 5) || !isNumber(body.today, 0, 150) || typeof body.night !== 'boolean') return null;
  const battery = body.battery && isNumber(body.battery.soc, 0, 100) ? {
    soc: Math.round(body.battery.soc / 10) * 10,
    state: ['charging', 'discharging'].includes(body.battery.state) ? body.battery.state : 'idle',
    source: ['solar', 'grid'].includes(body.battery.source) ? body.battery.source : null,
  } : null;
  const payback = body.payback && isNumber(body.payback.earned, 0, 100000) && isNumber(body.payback.toGo, 0, 100000)
    ? { earned: Math.round(body.payback.earned), toGo: Math.round(body.payback.toGo) } : null;
  return {
    sun: Math.round(body.sun / 10) * 10, night: body.night, price: Math.round(body.price * 100), today: Math.round(body.today * 10) / 10,
    battery, payback,
    gasMeter: optional(body.gasMeter, 0, 1000000),       // meter reading in m³: kept, never shown
    gasPrice: optional(body.gasPrice, 0, 10),            // euro per m³, all in
    outdoor: optional(body.outdoor, -40, 50),            // °C, public weather
    fossil: optional(body.fossil, 0, 100),               // % fossil on the Dutch grid, public
    tomorrow: optional(body.tomorrow, 0, 150),           // kWh the panels expect tomorrow
    upSince: isDate(body.upSince) ? body.upSince.slice(0, 10) : null,
    // Only whether Home Assistant and its operating system are up to date, never which devices wait for an update.
    versions: isVersion(body.core) && isVersion(body.coreLatest) && isVersion(body.os) && isVersion(body.osLatest)
      ? { core: body.core, coreLatest: body.coreLatest, os: body.os, osLatest: body.osLatest } : null,
    backupAt: isDate(body.backupAt) ? new Date(body.backupAt).toISOString() : null,
    sensors: isNumber(body.sensors, 1, 100000) ? Math.round(body.sensors) : null,
  };
}

// Cents for one kWh of warmth, with the same numbers as the heating flow in Node-RED (Climate Control, v39):
// airco COP = 3.0 + 0.1 per °C outside, between 1.5 and 4.0; gas 9.77 kWh per m³ and a boiler of 90%;
// the airco only wins when it is at least 10% cheaper; below -12°C the airco stays off.
function heatCost(outdoor, power, gas) {
  if (outdoor === null || gas === null) return null;
  const cop = Math.min(4, Math.max(1.5, 3 + 0.1 * outdoor));
  const aircoCents = power / cop, gasCents = (gas * 100) / (9.77 * 0.9);
  return {
    outdoor: Math.round(outdoor),
    airco: outdoor < -12 ? null : Math.round(aircoCents),
    gas: Math.round(gasCents),
    winner: outdoor < -12 ? 'gas' : aircoCents <= gasCents * 0.9 ? 'airco' : 'gas',
  };
}

// The tests pass their own key; the site uses KEY_HASH.
export const makeHandler = (keyHash = KEY_HASH) => async (req) => {
  const store = getStore({ name: 'house', consistency: 'strong' });

  if (req.method === 'POST') {
    const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const hash = createHash('sha256').update(key).digest();
    if (!timingSafeEqual(hash, Buffer.from(keyHash, 'hex'))) return new Response('No', { status: 401 });

    const body = readBody(await req.json().catch(() => null));
    if (!body) return new Response('Wrong numbers', { status: 400 });

    const now = Date.now();
    const day = inHolland(now), month = inHolland(now, 'month');
    const last = (await store.get('now', { type: 'json' })) || {};
    let yesterday = last.day === day ? last.yesterday : null;
    // First message of a new day: the last count of the day before is final.
    if (last.day === inHolland(now - DAY)) yesterday = last.today;

    // First meter reading in a new month: the month before is the difference with its first reading.
    // A reading that is missing for a while (the Toon drops off Wi-Fi) changes nothing.
    const gasHistory = { ...(last.gasHistory || {}) };
    let gasStart = last.gasStart || GAS_METER_START;
    if (body.gasMeter !== null && gasStart.month !== month) {
      if (body.gasMeter >= gasStart.reading) gasHistory[gasStart.month] = Math.round(body.gasMeter - gasStart.reading);
      gasStart = { month, reading: body.gasMeter };
    }

    // The battery changes at most once an hour.
    const batteryFresh = body.battery && (!last.batteryAt || now - last.batteryAt >= HOUR);

    await store.setJSON('now', {
      ...last,
      updated: now, day, sun: body.sun, night: body.night, price: body.price, today: body.today, yesterday,
      battery: batteryFresh ? body.battery : last.battery ?? null, batteryAt: batteryFresh ? now : last.batteryAt ?? null,
      payback: body.payback ?? last.payback ?? null,
      gasStart, gasHistory,
      gasPrice: body.gasPrice, outdoor: body.outdoor, fossil: body.fossil,
      tomorrow: body.tomorrow, upSince: body.upSince,
      versions: body.versions ?? last.versions ?? null, backupAt: body.backupAt ?? last.backupAt ?? null, sensors: body.sensors ?? last.sensors ?? null,
    });
    return new Response('OK');
  }

  const data = await store.get('now', { type: 'json' });
  const visible = data ? {
    updated: data.updated, sun: data.sun, night: data.night, price: data.price, yesterday: data.yesterday,
    battery: data.battery ?? null,
    payback: data.payback ?? null,
    gas: gasForVisitors({ ...GAS_HISTORY, ...(data.gasHistory || {}) }, inHolland(data.updated, 'month')),
    heat: heatCost(data.outdoor ?? null, data.price, data.gasPrice ?? null),
    fossil: typeof data.fossil === 'number' ? Math.round(data.fossil) : null,
    tomorrow: typeof data.tomorrow === 'number' ? Math.round(data.tomorrow * 10) / 10 : null,
    upSince: data.upSince ?? null,
    versions: data.versions ?? null,
    backupAt: data.backupAt ?? null,
    sensors: data.sensors ?? null,
  } : {};
  return Response.json(visible, {
    headers: { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, max-age=120' },
  });
};

export default makeHandler();

export const config = { path: '/api/house', method: ['GET', 'POST'] };
