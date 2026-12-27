'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const u = require('./util');
const mc = require('./minecraft');
const loaders = require('./loaders');
const inst = require('./instances');
const client = require('./client');
const boost = require('./boost');

const AUTHLIB = 'https://authlib-injector.yushi.moe/artifact/latest.json';

async function authlib() {
  const jar = u.root('cache', 'authlib-injector.jar');
  if (await u.exists(jar)) return jar;
  const meta = await u.json(AUTHLIB);
  return u.download(meta.download_url, jar);
}

// Makes sure the instance's version (vanilla or loader) is installed.
async function prepare(id, opts, progress, log) {
  const i = await inst.get(id);
  if (i.loader === 'vanilla') i.versionId = i.gameVersion;
  const vanilla = await mc.versionJson(i.gameVersion);
  const java = opts.javaPath || await mc.ensureJava(vanilla, progress);
  if (!i.versionId || !await u.exists(mc.versionJsonPath(i.versionId))) {
    progress(i.loader + ' kuruluyor', 0, 1);
    if (i.loader === 'optifine') {
      if (!i.optifineJar || !await u.exists(i.optifineJar)) throw new Error('Önce OptiFine dosyasını indir (instance sayfasındaki düğme).');
      i.versionId = await loaders.installOptifine(i.gameVersion, i.optifineJar, java, log);
    } else {
      const lv = i.loaderVersion || (await loaders.listVersions(i.loader, i.gameVersion))[0];
      if (!lv) throw new Error(`${i.gameVersion} için ${i.loader} yok.`);
      i.loaderVersion = lv;
      i.versionId = i.loader === 'fabric' || i.loader === 'quilt'
        ? await loaders.installProfile(i.loader, i.gameVersion, lv)
        : await loaders.installForgeLike(i.loader, i.gameVersion, lv, java, log);
    }
  }
  await inst.save(i);
  return { i, java };
}

function expand(list, vars) {
  const out = [];
  for (const a of list) {
    const values = typeof a === 'string' ? [a] : mc.allowed(a.rules) ? [].concat(a.value) : [];
    for (const s of values) out.push(s.replace(/\$\{(\w+)\}/g, (m, k) => k in vars ? vars[k] : m));
  }
  return out;
}

function buildArgs(v, files, gameDir, account, opts) {
  const jar = files.clientJar;
  const classpath = [...files.classpath, jar].join(path.delimiter);
  const vars = {
    auth_player_name: account.name, auth_uuid: account.uuid, auth_access_token: account.token, auth_session: account.token,
    user_type: account.type === 'microsoft' ? 'msa' : account.type === 'ely' ? 'mojang' : 'legacy',
    user_properties: '{}', clientid: '', auth_xuid: '',
    version_name: v.id, version_type: v.type || 'release', game_directory: gameDir,
    assets_root: u.root('assets'), game_assets: u.root('assets', files.legacyAssets ? 'virtual/legacy' : ''),
    assets_index_name: v.assetIndex.id, natives_directory: files.nativesDir,
    library_directory: u.root('libraries'), classpath_separator: path.delimiter, classpath,
    launcher_name: 'billur', launcher_version: '1.5.0'
  };
  const jvm = [`-Xmx${opts.memory || 4096}M`];
  if (opts.authlibJar) jvm.push(`-javaagent:${opts.authlibJar}=ely.by`);
  if (v.arguments?.jvm?.length) jvm.push(...expand(v.arguments.jvm, vars));
  if (!jvm.includes('-cp')) jvm.push(`-Djava.library.path=${files.nativesDir}`, '-cp', classpath);
  const game = v.arguments?.game ? expand(v.arguments.game, vars) : expand(v.minecraftArguments.split(' '), vars);
  return [...jvm, v.mainClass, ...game];
}

async function launch(id, account, opts = {}, progress = () => {}, log = () => {}) {
  await client.migrate(id);
  const { i, java } = await prepare(id, opts, progress, log);
  const v = await mc.resolveVersion(i.versionId);
  const files = await mc.installFiles(v, progress);
  const gameDir = inst.dir(id);
  if (i.client && client.supports(i)) await client.installMenu(id);
  const authlibJar = account.type === 'ely' ? await authlib() : null;
  const memory = i.boost ? boost.profileMemory(i.boost) : opts.memory;
  const args = buildArgs(v, files, gameDir, account, { ...opts, memory, authlibJar });
  if (i.boost) args.unshift(...boost.jvmFlags(i.boost));
  progress('Oyun açılıyor', 1, 1);
  const child = spawn(java, args, { cwd: gameDir, windowsHide: true, env: { ...process.env, ...(i.boost ? boost.gpuEnv() : {}) } });
  const hide = s => account.token.length > 8 ? s.split(account.token).join('***') : s;
  child.stdout.on('data', d => log(hide(String(d))));
  child.stderr.on('data', d => log(hide(String(d))));
  await new Promise((res, rej) => { child.once('spawn', res); child.once('error', rej); });
  i.lastPlayed = Date.now();
  await inst.save(i);
  return child;
}

module.exports = { prepare, launch, buildArgs };
