// Shared by the tests: Netlify Blobs in memory, a test key, and small helpers.
// Run all tests with: npm test
import { mock } from 'node:test';
import { createHash } from 'node:crypto';

// One Map per store name, like Netlify Blobs: get / getWithMetadata / set / setJSON / delete / list.
export const blobs = new Map();
const storeNamed = (name) => {
  if (!blobs.has(name)) blobs.set(name, new Map());
  const items = blobs.get(name);
  const read = async (value, type) => {
    if (type === 'json') return JSON.parse(typeof value === 'string' ? value : new TextDecoder().decode(value));
    if (type === 'arrayBuffer') return value instanceof Blob ? value.arrayBuffer() : new TextEncoder().encode(value).buffer;
    return value;
  };
  return {
    get: async (key, options = {}) => (items.has(key) ? read(items.get(key).value, options.type) : null),
    getWithMetadata: async (key, options = {}) => (items.has(key) ? { data: await read(items.get(key).value, options.type), metadata: items.get(key).metadata } : null),
    set: async (key, value, options = {}) => { items.set(key, { value, metadata: options.metadata || {} }); },
    setJSON: async (key, value) => { items.set(key, { value: JSON.stringify(value), metadata: {} }); },
    delete: async (key) => { items.delete(key); },
    list: async () => ({ blobs: [...items.keys()].map((key) => ({ key })) }),
  };
};
mock.module('@netlify/blobs', { namedExports: { getStore: (options) => storeNamed(typeof options === 'string' ? options : options.name) } });

export const KEY = 'TEST-KEY';
export const KEY_HASH = createHash('sha256').update(KEY).digest('hex');

// Make Date.now() return a fixed moment, as long as a test needs it.
const realNow = Date.now;
export const at = (iso) => { const time = Date.parse(iso); Date.now = () => time; };
export const realTime = () => { Date.now = realNow; };

// Dutch mobile numbers and +31 numbers, in all spellings. Nothing a visitor or an AI gets may contain one.
export const PHONE = /(?:\+31|0031|\b0)[\s.-]?6(?:[\s.-]?\d){8}(?!\d)/;
