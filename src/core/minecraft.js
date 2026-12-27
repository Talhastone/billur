'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const AdmZip = require('adm-zip');
const u = require('./util');

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const JAVA_ALL = 'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';

const OS = { win32: 'windows', darwin: 'osx' }[process.platform] || 'linux';
const javaPlatform = (os = OS, arch = process.arch) => {
  if (os === 'windows') return { x64: 'windows-x64', ia32: 'windows-x86', arm64: 'windows-arm64' }[arch];
  if (os === 'linux') return { x64: 'linux', ia32: 'linux-i386' }[arch];
  return undefined;
};

async function manifest() {
  const cache = u.root('versions', 'manifest.json');
  try { const m = await u.json(MANIFEST); await u.writeJson(cache, m); return m; }
  catch (e) { if (await u.exists(cache)) return u.readJson(cache); throw e; }
}
const versionJsonPath = id => u.inside(u.root('versions'), path.join(id, id + '.json'));

async function versionJson(id) {
  const p = versionJsonPath(id);
  if (await u.exists(p)) return u.readJson(p);
  const entry = (await manifest()).versions.find(v => v.id === id);
  if (!entry) throw new Error('Sürüm bulunamadı: ' + id);
  await u.download(entry.url, p, entry.sha1);
  return u.readJson(p);
}

// "group:artifact:version[:classifier][@ext]" -> repository path
function mavenPath(name) {
  const [coord, ext = 'jar'] = name.split('@');
  const [g, a, v, c] = coord.split(':');
  return `${g.replace(/\./g, '/')}/${a}/${v}/${a}-${v}${c ? '-' + c : ''}.${ext}`;
}
const libKey = l => { const p = l.name.split(':'); return `${p[0]}:${p[1]}:${p[3] || ''}`; };

// Merges a loader profile with the vanilla version it inherits from.
async function resolveVersion(id) {
  const v = await versionJson(id);
  if (!v.inheritsFrom) return v;
  const p = await resolveVersion(v.inheritsFrom);
  const own = new Set((v.libraries || []).map(libKey));
  return {
    ...p, ...v,
    downloads: p.downloads, assetIndex: p.assetIndex, assets: p.assets,
    javaVersion: v.javaVersion || p.javaVersion,
    libraries: [...(v.libraries || []), ...p.libraries.filter(l => !own.has(libKey(l)))],
    arguments: (p.arguments || v.arguments) && {
      game: [...(p.arguments?.game || []), ...(v.arguments?.game || [])],
      jvm: [...(p.arguments?.jvm || []), ...(v.arguments?.jvm || [])]
    },
    minecraftArguments: v.minecraftArguments || p.minecraftArguments
  };
}

function allowed(rules, os = OS) {
  if (!rules) return true;
  let ok = false;
  for (const r of rules) {
    let match = true;
    if (r.os?.name && r.os.name !== os) match = false;
    if (r.os?.arch && r.os.arch !== (process.arch === 'ia32' ? 'x86' : process.arch)) match = false;
    if (r.features) match = false;
    if (match) ok = r.action === 'allow';
  }
  return ok;
}

function libraryFiles(v, os = OS) {
  const classpath = [], natives = [];
  for (const lib of v.libraries) {
    if (!allowed(lib.rules, os)) continue;
    const d = lib.downloads;
    const classifier = lib.natives?.[os]?.replace('${arch}', process.arch === 'ia32' ? '32' : '64');
    if (classifier && d?.classifiers?.[classifier]) natives.push(d.classifiers[classifier]);
    if (d && !d.artifact) continue;
    if (lib.natives && !d) continue;
    const rel = d?.artifact?.path || mavenPath(lib.name);
    const base = lib.url || 'https://libraries.minecraft.net/';
    const url = d?.artifact ? d.artifact.url : base.replace(/\/?$/, '/') + rel;
    classpath.push({ path: rel, url, sha1: d?.artifact?.sha1 || lib.sha1 });
  }
  return { classpath, natives };
}

async function installFiles(v, progress = () => {}) {
  const libDir = u.root('libraries');
  const { classpath, natives } = libraryFiles(v);
  const clientJar = u.inside(u.root('versions'), path.join(v.id, v.id + '.jar'));
  // Named after the launched version: Forge/NeoForge ignore lists expect versions/<id>/<id>.jar.
  progress('Oyun dosyası', 0, 1);
  await u.download(v.downloads.client.url, clientJar, v.downloads.client.sha1);

  await u.pool([...classpath, ...natives], async f => {
    const dest = u.inside(libDir, f.path);
    // An empty url means a local file produced by an installer (Forge, OptiFine).
    if (!f.url) { if (!await u.exists(dest)) throw new Error('Eksik kütüphane: ' + f.path); return; }
    await u.download(f.url, dest, f.sha1);
  }, (a, b) => progress('Kütüphaneler', a, b));

  const nativesDir = u.root('versions', v.id, 'natives');
  await fsp.mkdir(nativesDir, { recursive: true });
  for (const n of natives) {
    for (const e of new AdmZip(u.inside(libDir, n.path)).getEntries()) {
      if (e.isDirectory || e.entryName.startsWith('META-INF')) continue;
      await fsp.writeFile(u.inside(nativesDir, path.basename(e.entryName)), e.getData());
    }
  }

  const indexPath = u.inside(u.root('assets', 'indexes'), v.assetIndex.id + '.json');
  await u.download(v.assetIndex.url, indexPath, v.assetIndex.sha1);
  const index = await u.readJson(indexPath);
  const objects = Object.entries(index.objects);
  await u.pool(objects, async ([name, o]) => {
    const sub = `${o.hash.slice(0, 2)}/${o.hash}`;
    const dest = u.inside(u.root('assets', 'objects'), sub);
    if (!await u.exists(dest)) await u.download('https://resources.download.minecraft.net/' + sub, dest, o.hash);
    if (index.virtual || index.map_to_resources) {
      const legacy = u.inside(u.root('assets', 'virtual', 'legacy'), name);
      if (!await u.exists(legacy)) { await fsp.mkdir(path.dirname(legacy), { recursive: true }); await fsp.copyFile(dest, legacy); }
    }
  }, (a, b) => progress('Sesler ve dokular', a, b), 24);

  return { clientJar, nativesDir, classpath: classpath.map(f => u.inside(libDir, f.path)), legacyAssets: !!(index.virtual || index.map_to_resources) };
}

// Downloads the Java build Mojang ships for this version.
async function ensureJava(v, progress = () => {}) {
  const component = v.javaVersion?.component || 'jre-legacy';
  const dir = u.inside(u.root('java'), component);
  const bin = path.join(dir, 'bin', OS === 'windows' ? 'javaw.exe' : 'java');
  const marker = path.join(dir, '.ok');
  if (await u.exists(marker)) return bin;
  const platform = javaPlatform();
  if (!platform) throw new Error('Bu işlemci için Java otomatik inmiyor. Ayarlardan Java yolu seç.');
  const entry = (await u.json(JAVA_ALL))[platform]?.[component]?.[0];
  if (!entry) throw new Error('Java bulunamadı: ' + component);
  const files = Object.entries((await u.json(entry.manifest.url)).files);
  await u.pool(files, async ([rel, f]) => {
    const dest = u.inside(dir, rel);
    if (f.type === 'directory') return fsp.mkdir(dest, { recursive: true });
    if (f.type !== 'file') return;
    await u.download(f.downloads.raw.url, dest, f.downloads.raw.sha1);
    if (f.executable) await fsp.chmod(dest, 0o755);
  }, (a, b) => progress('Java', a, b));
  for (const [rel, f] of files) {
    if (f.type !== 'link') continue;
    const dest = u.inside(dir, rel);
    u.inside(dir, path.join(path.dirname(rel), f.target));
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.rm(dest, { force: true });
    await fsp.symlink(f.target, dest);
  }
  await fsp.writeFile(marker, '');
  return bin;
}

module.exports = { javaPlatform, manifest, versionJson, versionJsonPath, resolveVersion, installFiles, ensureJava, mavenPath, allowed, libraryFiles };
