'use strict';
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const u = require('./util');
const inst = require('./instances');

const API = 'https://api.modrinth.com/v2';
const q = o => new URLSearchParams(o).toString();

// Quilt also runs Fabric mods.
const loadersFor = l => l === 'quilt' ? ['quilt', 'fabric'] : [l];

async function search({ query = '', type = 'mod', gameVersion, loader, offset = 0, sort = 'relevance' }) {
  const facets = [[`project_type:${type}`]];
  if (gameVersion) facets.push([`versions:${gameVersion}`]);
  if ((type === 'mod' || type === 'modpack') && loader && loader !== 'vanilla' && loader !== 'optifine')
    facets.push(loadersFor(loader).map(l => `categories:${l}`));
  return u.json(`${API}/search?${q({ query, facets: JSON.stringify(facets), offset, limit: 20, index: query ? sort : 'downloads' })}`);
}
async function versions(projectId, gameVersion, loaders) {
  const p = {};
  if (gameVersion) p.game_versions = JSON.stringify([gameVersion]);
  if (loaders) p.loaders = JSON.stringify(loaders);
  return u.json(`${API}/project/${encodeURIComponent(projectId)}/version?${q(p)}`);
}
const primary = v => v.files.find(f => f.primary) || v.files[0];

// Installs a project and everything it requires into an instance.
async function install(instanceId, project, progress = () => {}) {
  const i = await inst.get(instanceId);
  const type = project.type || 'mod';
  const folder = inst.FOLDERS[type];
  if (!folder) throw new Error('Bu tür buraya kurulamaz');
  if (type === 'mod' && (i.loader === 'vanilla' || i.loader === 'optifine'))
    throw new Error('Mod için Fabric, Quilt, Forge veya NeoForge instance gerekli.');
  const seen = new Set();
  const added = [];
  async function add(projectId, title, icon, versionId) {
    if (seen.has(projectId)) return;
    seen.add(projectId);
    if (Object.values(i.content).some(c => c.projectId === projectId)) return;
    const v = versionId ? await u.json(`${API}/version/${encodeURIComponent(versionId)}`)
      : (await versions(projectId, i.gameVersion, type === 'mod' ? loadersFor(i.loader) : null))[0];
    if (!v) throw new Error(`"${title || projectId}" için ${i.gameVersion} ${i.loader} sürümü yok.`);
    const f = primary(v);
    progress(title || v.name, 0, 1);
    await u.download(f.url, u.inside(path.join(inst.dir(i.id), folder), f.filename), f.hashes.sha1);
    i.content[`${folder}/${f.filename}`] = { projectId, title: title || v.name, icon: icon || null, version: v.version_number };
    added.push(title || v.name);
    for (const d of v.dependencies || []) {
      if (d.dependency_type !== 'required' || !d.project_id) continue;
      const info = await u.json(`${API}/project/${d.project_id}`);
      await add(d.project_id, info.title, info.icon_url, null);
    }
  }
  try { await add(project.id, project.title, project.icon); }
  finally { await inst.save(i); }
  return added;
}

// Creates a new instance from a .mrpack modpack.
async function installModpack(project, gameVersion, progress = () => {}) {
  const v = (await versions(project.id, gameVersion, null))[0];
  if (!v) throw new Error('Bu modpack için uygun sürüm yok');
  const f = primary(v);
  const pack = await u.download(f.url, u.inside(u.root('cache'), path.basename(f.filename)), f.hashes.sha1);
  const zip = new AdmZip(pack);
  const index = JSON.parse(zip.getEntry('modrinth.index.json').getData().toString('utf8'));
  const dep = index.dependencies;
  const [loader, key] = [['fabric', 'fabric-loader'], ['quilt', 'quilt-loader'], ['forge', 'forge'], ['neoforge', 'neoforge']]
    .find(([, k]) => dep[k]) || ['vanilla'];
  let loaderVersion = key ? dep[key] : null;
  if (loader === 'forge') loaderVersion = `${dep.minecraft}-${loaderVersion}`;
  const i = await inst.create({ name: project.title, gameVersion: dep.minecraft, loader, loaderVersion });
  try {
    const base = inst.dir(i.id);
    const wanted = index.files.filter(x => x.env?.client !== 'unsupported');
    await u.pool(wanted, async x => {
      const url = x.downloads.find(d => d.startsWith('https://'));
      await u.download(url, u.inside(base, x.path), x.hashes.sha1);
    }, (a, b) => progress('Modpack', a, b));
    for (const prefix of ['overrides/', 'client-overrides/']) {
      for (const e of zip.getEntries()) {
        if (e.isDirectory || !e.entryName.startsWith(prefix)) continue;
        const dest = u.inside(base, e.entryName.slice(prefix.length));
        if (path.relative(base, dest) === 'instance.json') continue;
        await fs.promises.mkdir(path.dirname(dest), { recursive: true });
        await fs.promises.writeFile(dest, e.getData());
      }
    }
  } catch (e) { await inst.remove(i.id); throw e; }
  return i;
}

module.exports = { search, versions, install, installModpack, loadersFor };
