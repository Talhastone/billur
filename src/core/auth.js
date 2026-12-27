'use strict';
const crypto = require('crypto');
const u = require('./util');

const file = () => u.root('accounts.json');
const load = () => u.readJson(file(), { active: null, accounts: [] });
const save = d => u.writeJson(file(), d, 0o600);

async function add(acc) {
  const d = await load();
  d.accounts = d.accounts.filter(a => !(a.type === acc.type && a.uuid === acc.uuid));
  d.accounts.push(acc);
  d.active = acc.id;
  await save(d);
  return acc;
}
async function remove(id) {
  const d = await load();
  d.accounts = d.accounts.filter(a => a.id !== id);
  if (d.active === id) d.active = d.accounts[0]?.id || null;
  await save(d);
}
async function select(id) { const d = await load(); d.active = id; await save(d); }
// What the UI may see: no tokens.
async function list() {
  const d = await load();
  return { active: d.active, accounts: d.accounts.map(({ id, type, name, uuid }) => ({ id, type, name, uuid })) };
}

// Same UUID the game itself derives for offline players.
function offlineUuid(name) {
  const h = crypto.createHash('md5').update('OfflinePlayer:' + name).digest();
  h[6] = (h[6] & 0x0f) | 0x30;
  h[8] = (h[8] & 0x3f) | 0x80;
  return h.toString('hex');
}
async function offline(name) {
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('İsim 3-16 karakter olmalı (harf, rakam, _).');
  const uuid = offlineUuid(name);
  return add({ id: 'offline-' + uuid, type: 'offline', name, uuid, token: '0' });
}

const post = async (url, body, form) => {
  const res = await u.request(url, {
    method: 'POST',
    headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', Accept: 'application/json' },
    body: form ? new URLSearchParams(body).toString() : JSON.stringify(body)
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
};

const ELY = 'https://authserver.ely.by/auth';
async function elyLogin(username, password, totp) {
  const clientToken = crypto.randomUUID();
  const r = await post(ELY + '/authenticate', { username, password: totp ? `${password}:${totp}` : password, clientToken, requestUser: true });
  if (!r.ok) {
    if (/two factor/i.test(r.data.errorMessage || '')) throw new Error('İki adımlı doğrulama açık: kodu da yaz.');
    throw new Error(r.data.errorMessage || 'Ely.by girişi başarısız');
  }
  const p = r.data.selectedProfile;
  return add({ id: 'ely-' + p.id, type: 'ely', name: p.name, uuid: p.id, token: r.data.accessToken, clientToken });
}

const MS = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const SCOPE = 'XboxLive.signin offline_access';
async function msStart(clientId) {
  if (!clientId) throw new Error('Microsoft girişi için önce Ayarlar\'a Azure Client ID gir.');
  const r = await post(MS + '/devicecode', { client_id: clientId, scope: SCOPE }, true);
  if (!r.ok) throw new Error(r.data.error_description || 'Microsoft kodu alınamadı');
  return r.data;
}
async function msPoll(clientId, device, signal) {
  let wait = (device.interval || 5) * 1000;
  const end = Date.now() + device.expires_in * 1000;
  while (Date.now() < end) {
    await new Promise(r => setTimeout(r, wait));
    if (signal?.aborted) throw new Error('İptal edildi');
    const r = await post(MS + '/token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: clientId, device_code: device.device_code }, true);
    if (r.ok) return add(await minecraftAccount(r.data));
    if (r.data.error === 'slow_down') wait += 5000;
    else if (r.data.error !== 'authorization_pending') throw new Error(r.data.error_description || r.data.error);
  }
  throw new Error('Kodun süresi doldu');
}
async function minecraftAccount(ms) {
  const xbl = await post('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: 'd=' + ms.access_token },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT' });
  if (!xbl.ok) throw new Error('Xbox Live girişi başarısız');
  const xsts = await post('https://xsts.auth.xboxlive.com/xsts/authorize', {
    Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.data.Token] }, RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT' });
  if (!xsts.ok) throw new Error(xsts.data.XErr === 2148916233 ? 'Bu hesapta Xbox profili yok.' : 'Xbox yetkisi alınamadı');
  const mcr = await post('https://api.minecraftservices.com/authentication/login_with_xbox', {
    identityToken: `XBL3.0 x=${xbl.data.DisplayClaims.xui[0].uhs};${xsts.data.Token}` });
  if (!mcr.ok) throw new Error('Minecraft servisi reddetti. Azure uygulaman Mojang onayı almamış olabilir.');
  const res = await u.request('https://api.minecraftservices.com/minecraft/profile', { headers: { Authorization: 'Bearer ' + mcr.data.access_token } });
  if (!res.ok) throw new Error('Bu Microsoft hesabında Minecraft Java yok.');
  const p = await res.json();
  return { id: 'ms-' + p.id, type: 'microsoft', name: p.name, uuid: p.id, token: mcr.data.access_token,
    refresh: ms.refresh_token, expires: Date.now() + (mcr.data.expires_in - 300) * 1000 };
}

// Returns the active account with a token that is still valid.
async function session(clientId) {
  const d = await load();
  const a = d.accounts.find(x => x.id === d.active);
  if (!a) throw new Error('Önce bir hesap ekle.');
  if (a.type === 'microsoft' && Date.now() > a.expires) {
    const r = await post(MS + '/token', { grant_type: 'refresh_token', client_id: clientId, refresh_token: a.refresh, scope: SCOPE }, true);
    if (!r.ok) throw new Error('Microsoft oturumu bitmiş, tekrar giriş yap.');
    return add(await minecraftAccount(r.data));
  }
  if (a.type === 'ely') {
    const v = await post(ELY + '/validate', { accessToken: a.token });
    if (!v.ok) {
      const r = await post(ELY + '/refresh', { accessToken: a.token, clientToken: a.clientToken, requestUser: true });
      if (!r.ok) throw new Error('Ely.by oturumu bitmiş, tekrar giriş yap.');
      return add({ ...a, token: r.data.accessToken });
    }
  }
  return a;
}

module.exports = { list, remove, select, offline, offlineUuid, elyLogin, msStart, msPoll, session };
