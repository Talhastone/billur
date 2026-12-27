'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { spawn } = require('child_process');
const AdmZip = require('adm-zip');
const u = require('./util');
const mc = require('./minecraft');

const FABRIC = 'https://meta.fabricmc.net/v2';
const QUILT = 'https://meta.quiltmc.org/v3';
const FORGE_META = 'https://files.minecraftforge.net/net/minecraftforge/forge/maven-metadata.json';
const FORGE = 'https://maven.minecraftforge.net/net/minecraftforge/forge';
const NEO_API = 'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge';
const NEO = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';

// 1.21.11 -> "21.11.", 1.21 -> "21.0.", 26.1 -> "26.1.0.", 26.1.2 -> "26.1.2."
function neoPrefix(gv) {
  const p = gv.split('.');
  if (p[0] === '1') return `${p[1]}.${p[2] || 0}.`;
  return `${p[0]}.${p[1]}.${p[2] || 0}.`;
}

// Newest first.
async function listVersions(loader, gv) {
  if (loader === 'fabric' || loader === 'quilt') {
    const base = loader === 'fabric' ? FABRIC : QUILT;
    const res = await u.request(`${base}/versions/loader/${encodeURIComponent(gv)}`);
    if (!res.ok) return [];
    const all = (await res.json()).map(x => x.loader.version);
    return [...all.filter(v => !v.includes('beta')), ...all.filter(v => v.includes('beta'))];
  }
  if (loader === 'forge') return [...((await u.json(FORGE_META))[gv] || [])].reverse();
  if (loader === 'neoforge') {
    const pre = neoPrefix(gv);
    return (await u.json(NEO_API)).versions.filter(v => v.startsWith(pre)).reverse();
  }
  return [];
}

function run(cmd, args, cwd, log) {
  return new Promise((res, rej) => {
    const c = spawn(cmd, args, { cwd });
    let tail = '';
    const take = d => { tail = (tail + d).slice(-3000); log && log(String(d)); };
    c.stdout.on('data', take); c.stderr.on('data', take);
    c.on('error', rej);
    c.on('close', code => code === 0 ? res() : rej(new Error('Kurulum başarısız:\n' + tail)));
  });
}

async function installProfile(loader, gv, lv) {
  const base = loader === 'fabric' ? FABRIC : QUILT;
  const profile = await u.json(`${base}/versions/loader/${encodeURIComponent(gv)}/${encodeURIComponent(lv)}/profile/json`);
  await u.writeJson(mc.versionJsonPath(profile.id), profile);
  return profile.id;
}

async function installForgeLike(loader, gv, lv, javaBin, log) {
  const url = loader === 'forge'
    ? `${FORGE}/${lv}/forge-${lv}-installer.jar`
    : `${NEO}/${lv}/neoforge-${lv}-installer.jar`;
  const jar = u.inside(u.root('cache'), `${loader}-${lv}-installer.jar`);
  await u.download(url, jar);
  const zip = new AdmZip(jar);
  const read = n => { const e = zip.getEntry(n); return e && JSON.parse(e.getData().toString('utf8')); };
  const profile = read('install_profile.json');

  if (profile.versionInfo) { // Forge 1.12 and older: no headless installer
    const id = profile.versionInfo.id;
    const info = { ...profile.versionInfo, inheritsFrom: profile.versionInfo.inheritsFrom || gv };
    info.libraries = info.libraries.filter(l => l.clientreq !== false).map(l =>
      /:(forge|minecraftforge):/.test(l.name)
        ? { ...l, downloads: { artifact: { path: mc.mavenPath(l.name), url: '' } } }
        : { ...l, url: (l.url || 'https://libraries.minecraft.net/').replace('http://files.minecraftforge.net/maven', 'https://maven.minecraftforge.net') });
    const dest = u.inside(u.root('libraries'), mc.mavenPath(profile.install.path));
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, zip.getEntry(profile.install.filePath).getData());
    await u.writeJson(mc.versionJsonPath(id), info);
    return id;
  }

  const id = read('version.json').id;
  const launcherProfiles = u.root('launcher_profiles.json');
  if (!await u.exists(launcherProfiles)) await u.writeJson(launcherProfiles, { profiles: {} });
  await run(javaBin, ['-jar', jar, '--installClient', u.root()], u.root('cache'), log);
  if (!await u.exists(mc.versionJsonPath(id))) throw new Error('Kurulum bitti ama sürüm dosyası yok: ' + id);
  return id;
}

// optifineJar is the file the user downloaded from optifine.net.
async function installOptifine(gv, optifineJar, javaBin, log) {
  const m = path.basename(optifineJar).match(/OptiFine_([\d.]+)_(HD_U_[A-Za-z0-9_]+?)(?: \(\d+\))?\.jar$/);
  if (!m) throw new Error('Bu bir OptiFine dosyasına benzemiyor.');
  if (m[1] !== gv) throw new Error(`Bu OptiFine ${m[1]} için, instance ise ${gv}.`);
  const ofVersion = `${m[1]}_${m[2]}`;
  const zip = new AdmZip(optifineJar);
  const libs = u.root('libraries');
  const target = u.inside(libs, `optifine/OptiFine/${ofVersion}/OptiFine-${ofVersion}.jar`);
  await fsp.mkdir(path.dirname(target), { recursive: true });

  const vanilla = await mc.versionJson(gv);
  const client = u.root('versions', gv, gv + '.jar');
  await u.download(vanilla.downloads.client.url, client, vanilla.downloads.client.sha1);
  if (zip.getEntry('optifine/Patcher.class')) await run(javaBin, ['-cp', optifineJar, 'optifine.Patcher', client, optifineJar, target], u.root(), log);
  else await fsp.copyFile(optifineJar, target);

  const libraries = [{ name: `optifine:OptiFine:${ofVersion}`, downloads: { artifact: { path: `optifine/OptiFine/${ofVersion}/OptiFine-${ofVersion}.jar`, url: '' } } }];
  const lwTxt = zip.getEntry('launchwrapper-of.txt');
  if (lwTxt) {
    const v = lwTxt.getData().toString().trim();
    if (!/^[\w.]+$/.test(v)) throw new Error('Geçersiz launchwrapper sürümü');
    const rel = `optifine/launchwrapper-of/${v}/launchwrapper-of-${v}.jar`;
    const dest = u.inside(libs, rel);
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, zip.getEntry(`launchwrapper-of-${v}.jar`).getData());
    libraries.push({ name: `optifine:launchwrapper-of:${v}`, downloads: { artifact: { path: rel, url: '' } } });
  } else libraries.push({ name: 'net.minecraft:launchwrapper:1.12' });

  const id = `${gv}-OptiFine_${m[2]}`;
  const profile = { id, inheritsFrom: gv, type: 'release', mainClass: 'net.minecraft.launchwrapper.Launch', libraries };
  const tweak = ['--tweakClass', 'optifine.OptiFineTweaker'];
  if (vanilla.arguments) profile.arguments = { game: tweak, jvm: [] };
  else profile.minecraftArguments = vanilla.minecraftArguments + ' ' + tweak.join(' ');
  await u.writeJson(mc.versionJsonPath(id), profile);
  return id;
}

module.exports = { listVersions, installProfile, installForgeLike, installOptifine, neoPrefix, run };
