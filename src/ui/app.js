'use strict';
const $ = s => document.querySelector(s);
const call = (...a) => window.billur.call(...a);

// Builds DOM nodes; text always goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return el;
}
const PATHS = {
  home: 'M12 2.8 20.5 7.5v9L12 21.2 3.5 16.5v-9zM3.8 7.6 12 12l8.2-4.4M12 12v9',
  browse: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z',
  accounts: 'M12 12a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4zM4 20.4c1.3-3.6 4.4-5.2 8-5.2s6.7 1.6 8 5.2',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  play: 'M8 5.5v13l11-6.5z', stop: 'M7 7h10v10H7z', plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13', folder: 'M3 6.5h6l2 2.5h10v10H3z',
  down: 'M12 4v11m-5-5 5 5 5-5M5 20h14', back: 'M15 5l-7 7 7 7',
  fabric: 'M5 4h14v16H5zM5 9h14M5 15h14M10 4v16', quilt: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.500 13l3.500 3.500-3.500 3.500-3.500-3.500z',
  forge: 'M3 7h12v4c-3 0-4 2-4 4h3v4H6v-4h2c0-2-2-4-5-4zM15 8h6c-1 2-3 3-6 3', neoforge: 'M12 3c1 4 6 5 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 4 2-2 2-5 1-9z',
  optifine: 'M2.5 12s3.5-6.500 9.500-6.500 9.500 6.500 9.500 6.500-3.500 6.500-9.500 6.500S2.500 12 2.500 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  vanilla: 'M12 2.8 20.500 7.500v9L12 21.200 3.500 16.500v-9zM3.800 7.600 12 12l8.200-4.400M12 12v9'
};
function icon(n) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('class', 'ic'); s.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', PATHS[n]); s.append(p);
  return s;
}
const btn = (label, ic, onclick, cls = '') => h('button.btn' + cls, { onclick }, ic && icon(ic), label);
const cube = loader => h('div.cube.' + loader, {}, icon(loader));
const NAMES = { vanilla: 'Vanilla', fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge', optifine: 'OptiFine' };
const label = i => `${NAMES[i.loader]} ${i.gameVersion}`;

function toast(text, err) {
  const t = h('div.glass' + (err ? '.err' : ''), {}, text);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), err ? 9000 : 3500);
}
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };
window.addEventListener('unhandledrejection', e => toast(e.reason?.message || String(e.reason), true));

const state = { page: 'home', instance: null, type: 'mod', logs: {}, progress: {}, renderId: 0 };

async function go(page, instance = null) {
  Object.assign(state, { page, instance });
  await render(true);
}
async function render(animate) {
  const id = ++state.renderId;
  const nodes = await PAGES[state.page]();
  if (id !== state.renderId) return;
  const main = $('#page'), top = main.scrollTop;
  main.classList.toggle('enter', !!animate);
  main.replaceChildren(...nodes.filter(Boolean));
  main.scrollTop = animate ? 0 : top;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.page === (state.page === 'instance' ? 'home' : state.page)));
  paintProgress();
}
function paintProgress() {
  document.querySelectorAll('[data-prog]').forEach(el => {
    const p = state.progress[el.dataset.prog];
    el.hidden = !p;
    if (!p) return;
    el.querySelector('p').textContent = p.total > 1 ? `${p.label} · ${p.done}/${p.total}` : p.label;
    el.querySelector('i').style.width = (p.total > 1 ? p.done / p.total * 100 : 100) + '%';
  });
}
const hasClient = (loader, gv) => (loader === 'fabric' || loader === 'quilt') && gv === '1.21.11';
const applyClient = async id => {
  toast('Billur Client kuruluyor…');
  const r = await call('client.apply', id);
  delete state.progress[id];
  toast(r.skipped.length ? 'Kurulamayanlar:\n' + r.skipped.join('\n') : 'Billur Client hazır', r.skipped.length > 0);
};
const progressBar = id => h('div', { 'data-prog': id, hidden: true }, h('p.dim'), h('div.prog', {}, h('i')));

const play = safe(async i => {
  if (i.running) return call('stop', i.id);
  const { active } = await call('accounts.list');
  if (!active) { toast('Önce bir hesap ekle'); return go('accounts'); }
  state.logs[i.id] = '';
  state.progress[i.id] = { label: 'Hazırlanıyor…', done: 0, total: 1 };
  paintProgress();
  try { await call('play', i.id); } finally { delete state.progress[i.id]; render(); }
});
const playButton = i => btn(i.running ? 'Durdur' : 'Oyna', i.running ? 'stop' : 'play',
  e => { e.stopPropagation(); if (!i.running) e.currentTarget.disabled = true; play(i); }, i.running ? '.bad' : '.main');

function modal(...kids) {
  const m = $('#modal');
  m.replaceChildren(h('div.glass', {}, ...kids));
  m.className = 'on';
}
const closeModal = () => { $('#modal').className = ''; };
$('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(); });

const newInstance = safe(async () => {
  let loader = 'fabric', seq = 0;
  const name = h('input', { placeholder: 'İsim (boş bırakabilirsin)' });
  const game = h('select'), lv = h('select'), note = h('p.dim'), snaps = h('input', { type: 'checkbox' });
  const dawn = h('input', { type: 'checkbox', checked: true });
  const dawnRow = h('label.dim', {}, dawn, ' Billur Client (özel menü, HUD ve ayarlar)');
  const showDawn = () => { dawnRow.hidden = !hasClient(loader, game.value); };
  const create = btn('Oluştur', 'plus', safe(async () => {
    const i = await call('instances.create', { name: name.value, gameVersion: game.value, loader, loaderVersion: lv.hidden ? null : lv.value });
    const wanted = !dawnRow.hidden && dawn.checked;
    closeModal(); await go('instance', i.id);
    if (wanted) { await applyClient(i.id); render(); }
  }), '.main');
  const loaderVersions = safe(async () => {
    const mine = ++seq;
    showDawn();
    lv.replaceChildren(); lv.hidden = loader === 'vanilla' || loader === 'optifine';
    note.textContent = loader === 'optifine' ? 'OptiFine dosyasını instance sayfasından indireceksin.' : '';
    create.disabled = !lv.hidden;
    if (lv.hidden) return;
    note.textContent = 'Sürümler alınıyor…';
    const list = await call('versions.loader', loader, game.value);
    if (mine !== seq) return;
    lv.replaceChildren(...list.map(v => h('option', { value: v }, v)));
    note.textContent = list.length ? '' : `${NAMES[loader]} henüz ${game.value} için yok.`;
    create.disabled = !list.length;
  });
  const games = safe(async () => {
    const list = await call('versions.game', snaps.checked);
    game.replaceChildren(...list.map(v => h('option', { value: v }, v)));
    await loaderVersions();
  });
  const chips = h('div.chips', {}, Object.keys(NAMES).map(k => h('button.chip' + (k === loader ? '.on' : ''), {
    onclick: e => { loader = k; [...chips.children].forEach(c => c.classList.toggle('on', c === e.target)); loaderVersions(); }
  }, NAMES[k])));
  game.onchange = loaderVersions; snaps.onchange = games;
  modal(h('h1', {}, 'Yeni instance'), name, chips, game, h('label.dim', {}, snaps, ' Snapshot sürümleri'), dawnRow, lv, note, create);
  await games();
});

async function home() {
  const list = await call('instances.list');
  return [
    h('div.bar', {}, h('h1', {}, "Instance'lar"), h('span.grow'), btn('Yeni instance', 'plus', newInstance, '.main')),
    list.length ? h('div.grid', {}, list.map(i => h('div.card.glass.click', { onclick: () => go('instance', i.id) },
      cube(i.loader), h('div', {}, h('h3', {}, i.name), h('p.dim', {}, label(i))), playButton(i), progressBar(i.id))))
      : h('div.card.glass', {}, h('h3', {}, 'Henüz instance yok'), h('p.dim', {}, 'Bir Fabric, Forge, NeoForge, Quilt, OptiFine veya Vanilla instance oluştur.')),
    progressBar('modpack')
  ];
}

async function instancePage() {
  const i = (await call('instances.list')).find(x => x.id === state.instance);
  if (!i) return home();
  const files = await call('instances.files', i.id);
  const log = h('div.log', { id: 'log' }, state.logs[i.id] || 'Oyun günlüğü burada görünecek.');
  const optifine = (i.loader === 'optifine' || i.loader === 'forge') && h('div.card.glass', {},
    h('h3', {}, 'OptiFine'),
    h('p.dim', {}, i.optifineJar ? 'Seçili: ' + i.optifineJar.split(/[\\/]/).pop() : `${i.gameVersion} sürümünü optifine.net'ten indir ("(mirror)" bağlantısına tıkla), Billur gerisini yapar.`),
    h('div.row', {},
      btn('İndir', 'down', safe(async () => { if (await call('optifine.web', i.id)) { toast('OptiFine eklendi'); render(); } }), '.main'),
      btn('Dosya seç', 'folder', safe(async () => { if (await call('optifine.file', i.id)) { toast('OptiFine eklendi'); render(); } }))));
  const clientCard = hasClient(i.loader, i.gameVersion) && h('div.card.glass', {},
    h('h3', {}, 'Billur Client'),
    h('p.dim', {}, 'Billur ana menüsü, Billur menü modu (oyunda Sağ Shift) ve FPS modları.'),
    h('div.row', {}, btn(i.client ? 'Yeniden kur / onar' : 'Kur', 'down', safe(async e => {
      e.currentTarget.disabled = true;
      try { await applyClient(i.id); } finally { delete state.progress[i.id]; render(); }
    }), '.main')));
  const info = await call('boost.info');
  const boostButton = (level, name) => btn(name + (info.suggest === level ? ' (önerilen)' : ''), i.boost === level ? 'play' : 'down', safe(async e => {
    e.currentTarget.disabled = true;
    try {
      toast('FPS Boost uygulanıyor…');
      const r = await call('boost.apply', i.id, level);
      toast(r.skipped.length ? 'Ayarlar uygulandı. Kurulamayan modlar:\n' + r.skipped.join('\n') : 'FPS Boost hazır', r.skipped.length > 0);
    } finally { delete state.progress[i.id]; render(); }
  }), i.boost === level ? '.main' : '');
  const boostCard = h('div.card.glass', { style: 'margin-top:14px' },
    h('h3', {}, 'FPS Boost'),
    h('p.dim', {}, `Bilgisayarında ${(info.ram / 1024).toFixed(1)} GB RAM var. Performans modları, oyun ayarları, bellek ve Java ayarı tek tıkla.`),
    h('div.row', {}, boostButton('low', 'Eski PC'), boostButton('high', 'Güçlü PC'),
      i.boost && btn('Kapat', null, safe(async () => { await call('boost.disable', i.id); render(); }))));
  return [
    h('div.bar', {}, btn('', 'back', () => go('home'), '.small'), cube(i.loader),
      h('div.grow', {}, h('h1', {}, i.name), h('p.dim', {}, label(i) + (i.loaderVersion ? ' · ' + i.loaderVersion : ''))),
      btn('', 'folder', () => call('instances.openFolder', i.id)),
      btn('', 'trash', () => modal(h('h3', {}, `"${i.name}" silinsin mi?`), h('p.dim', {}, 'Dünyalar ve modlar da silinir.'),
        btn('Sil', 'trash', safe(async () => { closeModal(); await call('instances.remove', i.id); go('home'); }), '.bad')), '.bad'),
      playButton(i)),
    progressBar(i.id),
    clientCard,
    boostCard,
    optifine,
    h('div.bar', {}, h('h3', {}, 'İçerik'), h('span.grow'), btn('İçerik ekle', 'plus', () => { state.type = 'mod'; go('browse', i.id); })),
    h('div.list', {}, files.length ? files.map(f => h('div.item.glass' + (f.enabled ? '' : '.off'), {},
      f.icon ? h('img', { src: f.icon, alt: '' }) : h('div.ph'),
      h('div.grow', {}, h('p', {}, f.title || f.file), h('p.dim', {}, f.version || f.folder)),
      btn(f.enabled ? 'Kapat' : 'Aç', null, safe(async () => { await call('instances.toggle', i.id, f.folder, f.file); render(); }), '.small'),
      btn('', 'trash', safe(async () => { await call('instances.removeFile', i.id, f.folder, f.file); render(); }), '.small.bad')))
      : h('p.dim', {}, 'Henüz mod yok.')),
    h('h3', { style: 'margin:20px 0 10px' }, 'Günlük'), log
  ];
}

const TYPES = { mod: 'Modlar', modpack: 'Modpackler', resourcepack: 'Doku paketleri', shader: 'Shaderlar' };
async function browse() {
  const instances = await call('instances.list');
  let target = instances.find(i => i.id === state.instance) || instances[0];
  const results = h('div.list');
  const query = h('input.grow', { placeholder: 'Modrinth\'te ara…', value: state.query || '' });
  let offset = 0, seq = 0, timer;
  const more = btn('Daha fazla', 'down', () => load(true));
  const card = (p, installed) => {
    const done = installed.has(p.project_id);
    const b = btn(done ? 'Kurulu' : 'Kur', done ? null : 'down', safe(async () => {
      b.disabled = true;
      try {
        const project = { id: p.project_id, title: p.title, icon: p.icon_url, type: state.type };
        if (state.type === 'modpack') {
          toast(p.title + ' kuruluyor…');
          const i = await call('modrinth.modpack', project, null);
          toast(i.name + ' hazır'); go('instance', i.id);
        } else {
          if (!target) throw new Error('Önce bir instance oluştur.');
          const added = await call('modrinth.install', target.id, project);
          delete state.progress[target.id]; paintProgress();
          toast(added.length ? 'Kuruldu: ' + added.join(', ') : 'Zaten kurulu');
          b.textContent = 'Kurulu';
        }
      } catch (e) { b.disabled = false; if (target) delete state.progress[target.id]; paintProgress(); throw e; }
    }), '.small.main');
    b.disabled = done;
    return h('div.item.glass', {}, p.icon_url ? h('img', { src: p.icon_url, alt: '', loading: 'lazy' }) : h('div.ph'),
      h('div.grow', {}, h('p', {}, h('b', {}, p.title), h('span.dim', {}, `  ${p.author} · ${Intl.NumberFormat('tr', { notation: 'compact' }).format(p.downloads)} indirme`)),
        h('p.dim', {}, p.description)), b);
  };
  const load = safe(async append => {
    const mine = ++seq;
    offset = append ? offset + 20 : 0;
    if (!append) results.replaceChildren(h('p.dim', {}, 'Aranıyor…'));
    more.hidden = true;
    const pack = state.type === 'modpack';
    const needsLoader = state.type === 'mod' && target && ['vanilla', 'optifine'].includes(target.loader);
    if (needsLoader) return results.replaceChildren(h('p.dim', {}, 'Mod için Fabric, Quilt, Forge veya NeoForge instance seç.'));
    const r = await call('modrinth.search', { query: query.value, type: state.type, gameVersion: pack ? null : target?.gameVersion, loader: pack ? null : target?.loader, offset });
    if (mine !== seq) return;
    const installed = new Set(!pack && target ? Object.values(target.content).map(c => c.projectId) : []);
    const cards = r.hits.map(p => card(p, installed));
    if (append) results.append(...cards); else results.replaceChildren(...(cards.length ? cards : [h('p.dim', {}, 'Sonuç yok.')]));
    more.hidden = offset + 20 >= r.total_hits;
  });
  query.oninput = () => { state.query = query.value; clearTimeout(timer); timer = setTimeout(load, 300); };
  const select = h('select', { onchange: () => { state.instance = select.value; render(); } },
    instances.map(i => h('option', { value: i.id, selected: i.id === target?.id }, `${i.name} (${label(i)})`)));
  select.hidden = state.type === 'modpack' || !instances.length;
  load();
  return [
    h('div.bar', {}, h('h1', {}, 'Keşfet'), h('span.grow'), select),
    h('div.chips', { style: 'margin-bottom:12px' }, Object.entries(TYPES).map(([k, v]) => h('button.chip' + (k === state.type ? '.on' : ''), { onclick: () => { state.type = k; render(true); } }, v))),
    h('div.bar', {}, query),
    target && progressBar(target.id), progressBar('modpack'),
    results, h('div.bar', { style: 'justify-content:center;margin-top:14px' }, more)
  ];
}

async function accounts() {
  const { active, accounts: list } = await call('accounts.list');
  const nick = h('input', { placeholder: 'Oyuncu adı', maxLength: 16 });
  const user = h('input', { placeholder: 'Ely.by kullanıcı adı / e-posta' }), pass = h('input', { type: 'password', placeholder: 'Şifre' });
  const totp = h('input', { placeholder: '2FA kodu (açıksa)' });
  const msBox = h('div', { id: 'ms' });
  const add = (fn) => safe(async () => { await fn(); toast('Hesap eklendi'); render(); });
  const TYPE = { microsoft: 'Microsoft', ely: 'Ely.by', offline: 'Offline' };
  return [
    h('h1', { style: 'margin-bottom:18px' }, 'Hesaplar'),
    h('div.list', {}, list.map(a => h('div.item.glass', {}, h('div.cube.' + { microsoft: 'vanilla', ely: 'quilt', offline: 'forge' }[a.type], {}, icon('accounts')),
      h('div.grow', {}, h('p', {}, h('b', {}, a.name)), h('p.dim', {}, TYPE[a.type])),
      a.id === active ? h('span.chip.on', {}, 'Seçili') : btn('Seç', null, safe(async () => { await call('accounts.select', a.id); render(); }), '.small'),
      btn('', 'trash', safe(async () => { await call('accounts.remove', a.id); render(); }), '.small.bad')))),
    h('div.grid', { style: 'margin-top:18px' },
      h('div.card.glass', {}, h('h3', {}, 'Microsoft'), h('p.dim', {}, 'Resmi hesabınla giriş.'),
        btn('Microsoft ile giriş', 'accounts', safe(async () => {
          const { code } = await call('accounts.msStart');
          msBox.replaceChildren(h('p.dim', {}, "microsoft.com/link adresine bu kodu yaz:"), h('p.code', {}, code));
        }), '.main'), msBox),
      h('div.card.glass', {}, h('h3', {}, 'Ely.by'), user, pass, totp, btn('Giriş yap', 'accounts', add(() => call('accounts.ely', user.value, pass.value, totp.value.trim())), '.main')),
      h('div.card.glass', {}, h('h3', {}, 'Offline'), h('p.dim', {}, 'İnternetsiz / offline sunucular için. Oyuna sahip olman gerekir.'), nick,
        btn('Ekle', 'plus', add(() => call('accounts.offline', nick.value.trim())), '.main')))
  ];
}

async function settingsPage() {
  const s = await call('settings.get');
  const mem = h('input', { type: 'range', min: 1024, max: 16384, step: 512, value: s.memory });
  const memText = h('b', {}, `${s.memory} MB`);
  mem.oninput = () => { memText.textContent = `${mem.value} MB`; };
  const java = h('input', { value: s.javaPath, placeholder: 'Boş = otomatik indir' });
  const cid = h('input', { value: s.msClientId, placeholder: '00000000-0000-0000-0000-000000000000' });
  return [
    h('h1', { style: 'margin-bottom:18px' }, 'Ayarlar'),
    h('div.card.glass', {}, h('h3', {}, 'Bellek'), memText, mem),
    h('div.card.glass', { style: 'margin-top:14px' }, h('h3', {}, 'Java yolu'), java),
    h('div.card.glass', { style: 'margin-top:14px' }, h('h3', {}, 'Microsoft Azure Client ID'),
      h('p.dim', {}, 'Microsoft girişi için kendi Azure uygulamanın kimliği (BENIOKU dosyasında anlatılıyor).'), cid),
    h('div.bar', { style: 'margin-top:16px' }, btn('Kaydet', null, safe(async () => {
      await call('settings.set', { memory: mem.value, javaPath: java.value.trim(), msClientId: cid.value });
      toast('Kaydedildi');
    }), '.main'))
  ];
}

const PAGES = { home, instance: instancePage, browse, accounts, settings: settingsPage };

window.billur.on('progress', p => { if (p.label) state.progress[p.id] = p; else delete state.progress[p.id]; paintProgress(); });
let logQueued = false;
// The game prints many lines; redraw at most a few times a second.
function paintLog() {
  if (logQueued) return;
  logQueued = true;
  setTimeout(() => {
    logQueued = false;
    const l = $('#log');
    if (l && state.logs[state.instance]) { l.textContent = state.logs[state.instance]; l.scrollTop = l.scrollHeight; }
  }, 250);
}
window.billur.on('log', ({ id, line }) => {
  state.logs[id] = ((state.logs[id] || '') + line).slice(-40000);
  if (state.instance === id) paintLog();
});
window.billur.on('state', s => { if (!s.running && s.code) toast(`Oyun hata ile kapandı (kod ${s.code}). Günlüğe bak.`, true); render(); });
window.billur.on('ms', r => {
  toast(r.ok ? 'Microsoft hesabı eklendi' : r.error, !r.ok);
  if (state.page === 'accounts') render();
});
document.querySelectorAll('nav button').forEach(b => { b.append(icon(b.dataset.page)); b.onclick = () => go(b.dataset.page); });
go('home');
