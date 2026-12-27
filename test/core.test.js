'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const AdmZip = require('adm-zip');
const u = require('../src/core/util');
const mc = require('../src/core/minecraft');
const loaders = require('../src/core/loaders');
const auth = require('../src/core/auth');
const inst = require('../src/core/instances');
const modrinth = require('../src/core/modrinth');
const { launch } = require('../src/core/launch');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'billur-'));
u.setRoot(path.join(tmp, 'data'));
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
const web = new Map();
const serve = (url, body) => { const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); web.set(url, b); return { url, sha1: sha1(b) }; };
global.fetch = async url => web.has(url) ? new Response(web.get(url)) : new Response('yok', { status: 404 });

// A stand-in "game": a real jar that prints what it was launched with.
const src = path.join(tmp, 'Main.java');
fs.writeFileSync(src, 'public class Main { public static void main(String[] a){ System.out.println("RUN " + String.join(" ", a)); } }');
execFileSync('javac', ['-d', tmp, src], { stdio: 'ignore' });
const zip = new AdmZip(); zip.addLocalFile(path.join(tmp, 'Main.class'));
const client = serve('https://x/client.jar', zip.toBuffer());
const sound = Buffer.from('ses');
serve(`https://resources.download.minecraft.net/${sha1(sound).slice(0, 2)}/${sha1(sound)}`, sound);
const index = serve('https://x/index.json', { objects: { 'a.ogg': { hash: sha1(sound), size: 3 } } });
const version = serve('https://x/1.21.11.json', { id: '1.21.11', type: 'release', mainClass: 'Main', downloads: { client }, assetIndex: { id: '29', ...index }, libraries: [],
  javaVersion: { component: 'java-runtime-delta', majorVersion: 21 },
  arguments: { jvm: ['-cp', '${classpath}'], game: ['--username', '${auth_player_name}', '--version', '${version_name}', { rules: [{ action: 'allow', features: { is_demo_user: true } }], value: '--demo' }] } });
serve('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', { versions: [{ id: '1.21.11', type: 'release', ...version }] });
const lib = serve('https://maven.fabricmc.net/net/fabricmc/loader/1.0/loader-1.0.jar', zip.toBuffer());
serve('https://meta.fabricmc.net/v2/versions/loader/1.21.11', [{ loader: { version: '1.0' } }]);
serve('https://meta.fabricmc.net/v2/versions/loader/1.21.11/1.0/profile/json', { id: 'fabric-loader-1.0-1.21.11', inheritsFrom: '1.21.11', mainClass: 'Main', arguments: { game: ['--fabric'] }, libraries: [{ name: 'net.fabricmc:loader:1.0', url: 'https://maven.fabricmc.net/', sha1: lib.sha1 }] });

test('fabric instance downloads and launches', async () => {
  const account = await auth.offline('Steve_1');
  const i = await inst.create({ name: 'Deneme', gameVersion: '1.21.11', loader: 'fabric' });
  let out = '';
  const child = await launch(i.id, account, { javaPath: 'java', memory: 512 }, () => {}, s => { out += s; });
  const code = await new Promise(r => child.on('close', r));
  assert.strictEqual(code, 0, out);
  assert.match(out, /RUN --username Steve_1 --version fabric-loader-1\.0-1\.21\.11 --fabric/);
  assert.doesNotMatch(out, /--demo/);
});

test('mod install pulls required dependencies', async () => {
  const i = (await inst.list())[0];
  const jar = serve('https://cdn/m.jar', 'mod'), dep = serve('https://cdn/d.jar', 'dep');
  const q = 'game_versions=%5B%221.21.11%22%5D&loaders=%5B%22fabric%22%5D';
  serve(`https://api.modrinth.com/v2/project/AAA/version?${q}`, [{ version_number: '1', files: [{ filename: 'm.jar', url: jar.url, hashes: { sha1: jar.sha1 } }], dependencies: [{ dependency_type: 'required', project_id: 'BBB' }] }]);
  serve(`https://api.modrinth.com/v2/project/BBB/version?${q}`, [{ version_number: '2', files: [{ filename: 'd.jar', url: dep.url, hashes: { sha1: dep.sha1 } }], dependencies: [] }]);
  serve('https://api.modrinth.com/v2/project/BBB', { title: 'Dep' });
  assert.deepStrictEqual(await modrinth.install(i.id, { id: 'AAA', title: 'Mod' }), ['Mod', 'Dep']);
  const files = await inst.files(i.id);
  assert.strictEqual(files.length, 2);
  await inst.toggle(i.id, 'mods', 'm.jar');
  assert.strictEqual((await inst.files(i.id)).find(f => f.title === 'Mod').enabled, false);
});

test('unsafe paths, bad names and helpers', async () => {
  assert.throws(() => u.inside('/a/b', '../c'));
  await assert.rejects(inst.toggle('x', 'mods', '../../y'));
  await assert.rejects(auth.offline('a b'));
  assert.strictEqual(auth.offlineUuid('Notch'), 'b50ad385829d3141a2167e7d7539ba7f');
  assert.strictEqual(loaders.neoPrefix('1.21.11'), '21.11.');
  assert.strictEqual(loaders.neoPrefix('26.1'), '26.1.0.');
  assert.strictEqual(mc.mavenPath('a.b:c:1:linux'), 'a/b/c/1/c-1-linux.jar');
  assert.ok(!(await auth.list()).accounts.some(a => 'token' in a));
});

test('Billur Client writes the pack, enables it and reports missing mods', async () => {
  const client = require('../src/core/client');
  const i = await inst.create({ name: 'Client', gameVersion: '1.21.11', loader: 'fabric' });
  fs.writeFileSync(path.join(inst.dir(i.id), 'options.txt'), 'version:4671\nfov:0.5\nresourcePacks:["vanilla","fabric"]\n');
  const r = await client.apply(i.id);
  assert.strictEqual(r.skipped.length, client.MODS.length); // nothing is served here
  const options = fs.readFileSync(path.join(inst.dir(i.id), 'options.txt'), 'utf8');
  assert.match(options, /fov:0\.5/);
  assert.match(options, /resourcePacks:\["vanilla","fabric","file\/billur-client\.zip"\]/);
  const names = new AdmZip(path.join(inst.dir(i.id), 'resourcepacks', 'billur-client.zip')).getEntries().map(e => e.entryName);
  assert.ok(names.includes('pack.mcmeta') && names.includes('assets/minecraft/textures/gui/title/minecraft.png'));
});

test('a Billur Client instance gets the menu mod at launch, unless switched off', async () => {
  const account = await auth.offline('Steve_1');
  const i = await inst.create({ name: 'Menu', gameVersion: '1.21.11', loader: 'fabric' });
  await inst.save({ ...i, client: 2 });
  const jar = path.join(inst.dir(i.id), 'mods', 'billur-menu.jar');
  const play = async () => {
    const child = await launch(i.id, account, { javaPath: 'java', memory: 512 });
    assert.strictEqual(await new Promise(r => child.on('close', r)), 0);
  };
  await play();
  assert.ok(new AdmZip(jar).getEntry('fabric.mod.json'));
  fs.renameSync(jar, jar + '.disabled');
  await play();
  assert.ok(!fs.existsSync(jar));
});

test('FPS Boost picks mods per loader, keeps other settings and fits small machines', async () => {
  const boost = require('../src/core/boost');
  assert.strictEqual(boost.profileMemory('low', 3900), 1792);
  assert.strictEqual(boost.autoMemory(3900), 1792);
  assert.ok(boost.modsFor('neoforge').includes('sodium'));
  assert.ok(boost.modsFor('forge').includes('embeddium') && !boost.modsFor('forge').includes('sodium'));
  assert.ok(!boost.modsFor('fabric', true).includes('sodium'));
  assert.deepStrictEqual(boost.modsFor('vanilla'), []);
  assert.deepStrictEqual(boost.gpuEnv(() => false, () => 1), {});
  const i = await inst.create({ name: 'Boost', gameVersion: '1.21.11', loader: 'vanilla' });
  const file = path.join(inst.dir(i.id), 'options.txt');
  fs.writeFileSync(file, 'version:4671\nfov:0.5\nrenderDistance:32\n');
  await boost.apply(i.id, 'low');
  const text = fs.readFileSync(file, 'utf8');
  assert.match(text, /fov:0\.5/);
  assert.match(text, /renderDistance:8\n/);
  assert.match(fs.readFileSync(file + '.billur-yedek', 'utf8'), /renderDistance:32/);
  const account = await auth.offline('Steve_1');
  const child = await launch(i.id, account, { javaPath: 'java', memory: 4096 });
  assert.strictEqual(await new Promise(r => child.on('close', r)), 0);
  assert.ok(child.spawnargs.includes('-XX:+UseG1GC'));
  assert.ok(child.spawnargs.includes(`-Xmx${boost.profileMemory('low')}M`));
});

test('Windows gets its own natives, rules and Java build', () => {
  const lib = os => ({ name: 'org.lwjgl:lwjgl:3', rules: [{ action: 'allow', os: { name: os } }], downloads: { artifact: { path: os + '.jar', url: 'u' } } });
  const old = { name: 'a:b:1', natives: { windows: 'natives-windows-${arch}', linux: 'natives-linux' }, downloads: { classifiers: { 'natives-windows-64': { path: 'w.jar' }, 'natives-linux': { path: 'l.jar' } } } };
  const r = mc.libraryFiles({ libraries: [lib('windows'), lib('linux'), old] }, 'windows');
  assert.deepStrictEqual(r.classpath.map(f => f.path), ['windows.jar']);
  assert.deepStrictEqual(r.natives.map(f => f.path), ['w.jar']);
  assert.strictEqual(mc.javaPlatform('windows', 'x64'), 'windows-x64');
  assert.strictEqual(mc.javaPlatform('linux', 'x64'), 'linux');
});
