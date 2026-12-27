'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const u = require('./util');

const LOADERS = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge', 'optifine'];
const FOLDERS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };
const dir = id => u.inside(u.root('instances'), id);
const get = id => u.readJson(path.join(dir(id), 'instance.json'));
const save = i => u.writeJson(path.join(dir(i.id), 'instance.json'), i);

async function list() {
  const names = await fsp.readdir(u.root('instances')).catch(() => []);
  const all = await Promise.all(names.map(n => get(n).catch(() => null)));
  return all.filter(Boolean).sort((a, b) => (b.lastPlayed || b.created) - (a.lastPlayed || a.created));
}
async function create({ name, gameVersion, loader, loaderVersion }) {
  if (!LOADERS.includes(loader)) throw new Error('Bilinmeyen yükleyici');
  name = String(name || '').trim().slice(0, 40) || `${loader} ${gameVersion}`;
  const slug = name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^[-.]+|-+$/g, '') || 'instance';
  // Windows refuses these as folder names.
  const safe = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/.test(slug) ? 'i-' + slug : slug;
  let id = safe;
  for (let n = 2; await u.exists(dir(id)); n++) id = `${safe}-${n}`;
  const i = { id, name, gameVersion, loader, loaderVersion: loaderVersion || null, versionId: null, created: Date.now(), content: {} };
  await fsp.mkdir(path.join(dir(id), 'mods'), { recursive: true });
  await save(i);
  return i;
}
const remove = id => fsp.rm(dir(id), { recursive: true, force: true });

async function files(id) {
  const i = await get(id);
  const out = [];
  for (const [type, folder] of Object.entries(FOLDERS)) {
    for (const f of await fsp.readdir(path.join(dir(id), folder)).catch(() => [])) {
      if (!/\.(jar|zip)(\.disabled)?$/.test(f)) continue;
      const rel = `${folder}/${f.replace(/\.disabled$/, '')}`;
      out.push({ type, folder, file: f, enabled: !f.endsWith('.disabled'), ...(i.content[rel] || {}) });
    }
  }
  return out;
}
const filePath = (id, folder, file) => {
  if (!Object.values(FOLDERS).includes(folder)) throw new Error('Geçersiz klasör');
  return u.inside(path.join(dir(id), folder), file);
};
async function toggle(id, folder, file) {
  const from = filePath(id, folder, file);
  await fsp.rename(from, file.endsWith('.disabled') ? from.slice(0, -9) : from + '.disabled');
}
async function removeFile(id, folder, file) {
  await fsp.rm(filePath(id, folder, file), { force: true });
  const i = await get(id);
  delete i.content[`${folder}/${file.replace(/\.disabled$/, '')}`];
  await save(i);
}

module.exports = { LOADERS, FOLDERS, dir, get, save, list, create, remove, files, toggle, removeFile };
