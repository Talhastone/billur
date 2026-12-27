'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const u = require('./core/util');
const mc = require('./core/minecraft');
const loaders = require('./core/loaders');
const auth = require('./core/auth');
const inst = require('./core/instances');
const modrinth = require('./core/modrinth');
const client = require('./core/client');
const boost = require('./core/boost');
const { launch } = require('./core/launch');

let win;
const running = new Map();
const busy = new Set();
let msAbort = null;

const send = (ch, data) => win && !win.isDestroyed() && win.webContents.send(ch, data);
const settingsFile = () => u.root('settings.json');
const settings = async () => ({ memory: boost.autoMemory(), javaPath: '', msClientId: '', ...await u.readJson(settingsFile(), {}) });

function progressFor(id) {
  let last = 0;
  return (label, done, total) => {
    if (Date.now() - last < 80 && done !== total) return;
    last = Date.now();
    send('progress', { id, label, done, total });
  };
}

async function setOptifine(id, jar) {
  const i = await inst.get(id);
  const name = path.basename(jar);
  const m = name.match(/OptiFine_([\d.]+)_/);
  if (!m || m[1] !== i.gameVersion) throw new Error(`Bu dosya ${i.gameVersion} için bir OptiFine değil: ${name}`);
  if (i.loader === 'forge') {
    fs.mkdirSync(path.join(inst.dir(id), 'mods'), { recursive: true });
    fs.copyFileSync(jar, path.join(inst.dir(id), 'mods', name));
  } else if (i.loader === 'optifine') {
    const kept = u.inside(u.root('cache'), name);
    if (path.resolve(jar) !== kept) fs.copyFileSync(jar, kept);
    i.optifineJar = kept;
    i.versionId = null;
    await inst.save(i);
  } else throw new Error('OptiFine yalnızca OptiFine veya Forge instance içine kurulur.');
}

// The user downloads from optifine.net themselves; we pick up the file.
function optifineWindow(id) {
  return new Promise((resolve, reject) => {
    const w = new BrowserWindow({ parent: win, width: 1000, height: 750, title: 'OptiFine indir', autoHideMenuBar: true,
      webPreferences: { partition: 'optifine', sandbox: true, contextIsolation: true } });
    const ses = w.webContents.session;
    let settled = false;
    const onDownload = (e, item) => {
      const name = path.basename(item.getFilename());
      if (!/^(preview_)?OptiFine_[\w. ()-]+\.jar$/.test(name)) return e.preventDefault();
      fs.mkdirSync(u.root('cache'), { recursive: true });
      const dest = u.root('cache', name.replace(/^preview_/, ''));
      item.setSavePath(dest);
      item.once('done', async (_, state) => {
        if (state !== 'completed') return;
        settled = true;
        try { await setOptifine(id, dest); resolve(true); } catch (err) { reject(err); }
        w.close();
      });
    };
    ses.on('will-download', onDownload);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e, url) => { if (!/^https?:\/\/(www\.)?optifine\.net\//.test(url)) e.preventDefault(); });
    w.on('closed', () => { ses.removeListener('will-download', onDownload); if (!settled) resolve(false); });
    w.loadURL('https://optifine.net/downloads').catch(() => {});
  });
}

const api = {
  'instances.list': async () => (await inst.list()).map(i => ({ ...i, running: running.has(i.id), busy: busy.has(i.id) })),
  'instances.create': o => inst.create(o),
  'instances.remove': id => { if (running.has(id) || busy.has(id)) throw new Error('Önce oyunu kapat.'); return inst.remove(id); },
  'instances.files': id => inst.files(id),
  'instances.toggle': (id, folder, file) => inst.toggle(id, folder, file),
  'instances.removeFile': (id, folder, file) => inst.removeFile(id, folder, file),
  'instances.openFolder': id => shell.openPath(inst.dir(id)),
  'versions.game': async snapshots => (await mc.manifest()).versions.filter(v => v.type === 'release' || (snapshots && v.type === 'snapshot')).map(v => v.id),
  'versions.loader': (loader, gv) => loaders.listVersions(loader, gv),
  'play': async id => {
    if (running.has(id) || busy.has(id)) return;
    busy.add(id);
    try {
      const s = await settings();
      const account = await auth.session(s.msClientId);
      const child = await launch(id, account, s, progressFor(id), line => send('log', { id, line }));
      running.set(id, child);
      send('state', { id, running: true });
      child.on('close', code => { running.delete(id); send('state', { id, running: false, code }); });
    } finally { busy.delete(id); send('progress', { id }); }
  },
  'stop': id => { running.get(id)?.kill(); },
  'optifine.web': id => optifineWindow(id),
  'optifine.file': async id => {
    const r = await dialog.showOpenDialog(win, { filters: [{ name: 'OptiFine', extensions: ['jar'] }], properties: ['openFile'] });
    if (r.canceled) return false;
    await setOptifine(id, r.filePaths[0]);
    return true;
  },
  'client.apply': async id => {
    if (running.has(id) || busy.has(id)) throw new Error('Önce oyunu kapat.');
    busy.add(id);
    try { return await client.apply(id, progressFor(id)); }
    finally { busy.delete(id); send('progress', { id }); }
  },
  'boost.info': () => ({ ram: boost.ramMB(), suggest: boost.suggest() }),
  'boost.apply': async (id, level) => {
    if (running.has(id) || busy.has(id)) throw new Error('Önce oyunu kapat.');
    busy.add(id);
    try { return await boost.apply(id, level, progressFor(id)); }
    finally { busy.delete(id); send('progress', { id }); }
  },
  'boost.disable': id => boost.disable(id),
  'modrinth.search': o => modrinth.search(o),
  'modrinth.install': (id, project) => modrinth.install(id, project, progressFor(id)),
  'modrinth.modpack': async (project, gv) => {
    try { return await modrinth.installModpack(project, gv, progressFor('modpack')); }
    finally { send('progress', { id: 'modpack' }); }
  },
  'accounts.list': () => auth.list(),
  'accounts.select': id => auth.select(id),
  'accounts.remove': id => auth.remove(id),
  'accounts.offline': async name => { await auth.offline(name); },
  'accounts.ely': async (user, pass, totp) => { await auth.elyLogin(user, pass, totp); },
  'accounts.msStart': async () => {
    const { msClientId } = await settings();
    const device = await auth.msStart(msClientId);
    msAbort?.abort();
    msAbort = new AbortController();
    auth.msPoll(msClientId, device, msAbort.signal)
      .then(() => send('ms', { ok: true }), e => send('ms', { ok: false, error: e.message }));
    shell.openExternal('https://www.microsoft.com/link');
    return { code: device.user_code };
  },
  'accounts.msCancel': () => msAbort?.abort(),
  'settings.get': () => settings(),
  'settings.set': async s => u.writeJson(settingsFile(), { memory: Math.min(32768, Math.max(1024, Number(s.memory) || boost.autoMemory())), javaPath: String(s.javaPath || ''), msClientId: String(s.msClientId || '').trim() })
};

app.whenReady().then(() => {
  u.setRoot(process.env.BILLUR_HOME || path.join(app.getPath('appData'), 'billur', 'data'));
  ipcMain.handle('api', async (e, name, args) => {
    if (e.sender !== win.webContents || !Object.hasOwn(api, name)) return { error: 'Geçersiz istek' };
    try { return { value: await api[name](...args) }; }
    catch (err) { return { error: err.message }; }
  });
  win = new BrowserWindow({ width: 1180, height: 760, minWidth: 920, minHeight: 600, backgroundColor: '#0d0f1e',
    autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
});
app.on('window-all-closed', () => app.quit());
