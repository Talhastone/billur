'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const UA = 'billur-launcher/1.0.0';
let ROOT = null;
const setRoot = d => { ROOT = d; fs.mkdirSync(d, { recursive: true }); };
const root = (...p) => path.join(ROOT, ...p);

async function request(url, opts = {}) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...opts.headers } });
      if (res.status >= 500) throw new Error(`HTTP ${res.status}: ${url}`);
      return res;
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
  }
  throw last;
}
async function json(url, opts) {
  const res = await request(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}
const exists = p => fsp.access(p).then(() => true, () => false);
const readJson = async (p, fallback) => {
  try { return JSON.parse(await fsp.readFile(p, 'utf8')); }
  catch (e) { if (fallback !== undefined && e.code === 'ENOENT') return fallback; throw e; }
};
async function writeJson(p, data, mode) {
  await fsp.mkdir(path.dirname(p), { recursive: true });
  await fsp.writeFile(p + '.tmp', JSON.stringify(data, null, 2), mode ? { mode } : undefined);
  await fsp.rename(p + '.tmp', p);
}
const sha1File = p => new Promise((res, rej) => {
  const h = crypto.createHash('sha1');
  fs.createReadStream(p).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
});
// Joins an untrusted relative path under base and refuses to leave it.
function inside(base, rel) {
  const full = path.resolve(base, rel);
  if (!full.startsWith(path.resolve(base) + path.sep)) throw new Error('Güvensiz dosya yolu: ' + rel);
  return full;
}
async function download(url, dest, sha1) {
  if (await exists(dest) && (!sha1 || await sha1File(dest) === sha1)) return dest;
  const res = await request(url);
  if (!res.ok) throw new Error(`İndirilemedi (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha1 && crypto.createHash('sha1').update(buf).digest('hex') !== sha1) throw new Error('Dosya bozuk indi: ' + url);
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  await fsp.writeFile(dest + '.part', buf);
  await fsp.rename(dest + '.part', dest);
  return dest;
}
async function pool(items, worker, onProgress, size = 12) {
  let next = 0, done = 0, failed = null;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length && !failed) {
      try { await worker(items[next++]); onProgress && onProgress(++done, items.length); }
      catch (e) { failed = e; }
    }
  }));
  if (failed) throw failed;
}
module.exports = { setRoot, root, request, json, exists, readJson, writeJson, sha1File, inside, download, pool };
