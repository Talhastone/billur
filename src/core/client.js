'use strict';
// "Billur Client": our menu resource pack and menu mod, plus performance mods from Modrinth.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const AdmZip = require('adm-zip');
const u = require('./util');
const inst = require('./instances');
const modrinth = require('./modrinth');

const GAME = '1.21.11';
const PACK = 'billur-client.zip';
const MENU = 'billur-menu.jar';
const MODS = ['modmenu', 'sodium', 'lithium', 'iris'];
const supports = i => i.gameVersion === GAME && (i.loader === 'fabric' || i.loader === 'quilt');

async function enablePack(gameDir) {
  const file = path.join(gameDir, 'options.txt');
  const text = await fsp.readFile(file, 'utf8').catch(() => 'version:4671\n');
  const lines = text.split('\n').filter(Boolean);
  const at = lines.findIndex(l => l.startsWith('resourcePacks:'));
  let packs = ['vanilla'];
  if (at >= 0) try { packs = JSON.parse(lines[at].slice('resourcePacks:'.length)); } catch { /* rewrite a broken line */ }
  packs = [...packs.filter(p => p !== 'file/' + PACK), 'file/' + PACK]; // last = highest priority
  const line = 'resourcePacks:' + JSON.stringify(packs);
  if (at >= 0) lines[at] = line; else lines.push(line);
  await fsp.writeFile(file, lines.join('\n') + '\n');
}

// Billur 1.1.0 installed AxolotlClient as part of the client; take it out once.
async function migrate(instanceId) {
  const i = await inst.get(instanceId);
  if (i.client !== true) return;
  for (const f of await inst.files(instanceId)) {
    if (f.type === 'mod' && /axolotl ?client/i.test(f.title || f.file)) await inst.removeFile(instanceId, f.folder, f.file);
  }
  const fresh = await inst.get(instanceId);
  fresh.client = 2;
  await inst.save(fresh);
}

// Puts the current Billur menu mod into the instance. A mod the user switched off stays off.
async function installMenu(instanceId) {
  const mods = path.join(inst.dir(instanceId), 'mods');
  const target = path.join(mods, MENU);
  if (await u.exists(target + '.disabled')) return;
  await fsp.mkdir(mods, { recursive: true });
  await fsp.writeFile(target, await fsp.readFile(path.join(__dirname, '..', 'client', MENU)));
}

async function apply(instanceId, progress = () => {}) {
  if (!supports(await inst.get(instanceId))) throw new Error(`Billur Client şimdilik yalnızca Fabric/Quilt ${GAME} için.`);
  await migrate(instanceId);
  const gameDir = inst.dir(instanceId);
  const zip = new AdmZip();
  zip.addLocalFolder(path.join(__dirname, '..', 'client', 'pack'));
  await fsp.mkdir(path.join(gameDir, 'resourcepacks'), { recursive: true });
  await fsp.writeFile(path.join(gameDir, 'resourcepacks', PACK), zip.toBuffer());
  await enablePack(gameDir);
  await installMenu(instanceId);

  const installed = [], skipped = [];
  for (const slug of MODS) {
    try {
      const p = await u.json(`https://api.modrinth.com/v2/project/${slug}`);
      await modrinth.install(instanceId, { id: p.id, title: p.title, icon: p.icon_url, type: 'mod' }, progress);
      installed.push(p.title);
    } catch (e) { skipped.push(`${slug}: ${e.message}`); }
  }
  const i = await inst.get(instanceId);
  i.client = 2;
  await inst.save(i);
  return { installed, skipped };
}

module.exports = { apply, migrate, installMenu, supports, enablePack, GAME, MODS };
