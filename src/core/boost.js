'use strict';
// "FPS Boost": performance mods, game settings, Java flags, memory and (on laptops) the fast GPU.
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const u = require('./util');
const inst = require('./instances');
const modrinth = require('./modrinth');

const ramMB = (bytes = os.totalmem()) => Math.round(bytes / 1048576);
// Half of the machine, between 1.5 and 4 GB.
const autoMemory = (total = ramMB()) => Math.floor(Math.min(4096, Math.max(1536, total / 2)) / 256) * 256;
function profileMemory(level, total = ramMB()) {
  if (level === 'low') return total <= 4600 ? 1792 : total <= 8600 ? 2560 : 3072;
  return Math.round(Math.min(6144, Math.max(2048, total * 0.4)) / 256) * 256;
}
const suggest = (total = ramMB()) => total <= 8600 || os.cpus().length <= 4 ? 'low' : 'high';

const OPTIONS = {
  low: { renderDistance: 8, simulationDistance: 5, entityDistanceScaling: 0.75, particles: 2, renderClouds: '"false"',
    entityShadows: false, biomeBlendRadius: 0, mipmapLevels: 0, ao: false, enableVsync: false, maxFps: 260 },
  high: { renderDistance: 16, simulationDistance: 8, entityDistanceScaling: 1.0, particles: 0, renderClouds: '"fast"',
    entityShadows: true, biomeBlendRadius: 2, mipmapLevels: 4, ao: true, enableVsync: false, maxFps: 260 }
};

function jvmFlags(level) {
  return ['-XX:+UnlockExperimentalVMOptions', '-XX:+UseG1GC', '-XX:G1NewSizePercent=20', '-XX:G1ReservePercent=20',
    '-XX:MaxGCPauseMillis=50', `-XX:G1HeapRegionSize=${level === 'low' ? 16 : 32}M`];
}

function modsFor(loader, hasOptifine) {
  if (!['fabric', 'quilt', 'neoforge', 'forge'].includes(loader)) return [];
  const renderer = hasOptifine ? [] : [loader === 'forge' ? 'embeddium' : 'sodium']; // OptiFine replaces the renderer itself
  const logic = loader === 'forge' ? [] : ['lithium'];
  return [...renderer, ...logic, 'ferrite-core', 'entityculling', 'immediatelyfast', 'dynamic-fps'];
}

async function setOptions(gameDir, values) {
  const file = path.join(gameDir, 'options.txt');
  const old = await fsp.readFile(file, 'utf8').catch(() => null);
  if (old !== null && !await u.exists(file + '.billur-yedek')) await fsp.writeFile(file + '.billur-yedek', old);
  const lines = (old || '').split('\n').filter(Boolean);
  for (const [key, value] of Object.entries(values)) {
    const at = lines.findIndex(l => l.startsWith(key + ':'));
    if (at >= 0) lines[at] = `${key}:${value}`; else lines.push(`${key}:${value}`);
  }
  await fsp.writeFile(file, lines.join('\n') + '\n');
}

async function apply(id, level, progress = () => {}) {
  if (!OPTIONS[level]) throw new Error('Bilinmeyen profil');
  const i = await inst.get(id);
  const gameDir = inst.dir(id);
  const hasOptifine = (await inst.files(id)).some(f => f.enabled && /^(preview_)?optifine/i.test(f.file));
  if (i.gameVersion === '1.21.11' && !await u.exists(path.join(gameDir, 'options.txt')))
    await fsp.writeFile(path.join(gameDir, 'options.txt'), 'version:4671\n');
  await setOptions(gameDir, OPTIONS[level]);

  const installed = [], skipped = [];
  for (const slug of modsFor(i.loader, hasOptifine)) {
    try {
      const p = await u.json(`https://api.modrinth.com/v2/project/${slug}`);
      await modrinth.install(id, { id: p.id, title: p.title, icon: p.icon_url, type: 'mod' }, progress);
      installed.push(p.title);
    } catch (e) { skipped.push(`${slug}: ${e.message}`); }
  }
  const fresh = await inst.get(id);
  fresh.boost = level;
  await inst.save(fresh);
  return { installed, skipped };
}

async function disable(id) {
  const i = await inst.get(id);
  delete i.boost;
  await inst.save(i);
}

// Hybrid laptops render on the weak GPU unless asked otherwise.
function gpuEnv(exists = fs.existsSync, cards = () => fs.readdirSync('/sys/class/drm').filter(n => /^card\d+$/.test(n)).length) {
  if (exists('/proc/driver/nvidia/version')) return { __NV_PRIME_RENDER_OFFLOAD: '1', __GLX_VENDOR_LIBRARY_NAME: 'nvidia' };
  try { return cards() > 1 ? { DRI_PRIME: '1' } : {}; } catch { return {}; }
}

module.exports = { apply, disable, suggest, autoMemory, profileMemory, jvmFlags, modsFor, setOptions, gpuEnv, ramMB };
