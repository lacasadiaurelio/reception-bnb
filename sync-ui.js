/* Sincronizzazione tra computer sulla stessa rete (Wi-Fi), senza server esterni. Dipende da app.js (S, UI, save, render). */
const SYNC = { busy: false, st: 'off', msg: '', last: 0, timer: null, port: 0, name: '', quiet: 0, cyc: 0, peers: {}, lan: null };
const syCfg = () => (S && S.settings && S.settings.lan && /^[0-9a-f]{16,}$/.test(S.settings.lan.key || '')) ? S.settings.lan : null;
const syTime = t => t ? new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
const syRand = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); };
const LOCAL_SET = ['backupDir', 'sync', 'lan', 'contract'];
const syMe = () => { const c = syCfg(); return { dev: c ? c.dev : '', name: SYNC.name, port: SYNC.port }; };

/* record nel formato di scambio {c,id,upd,del,d} */
function syRemote(recs) {
  const R = { del: [], settings: null, settingsUpd: 0 }; SyncCore.COLL.forEach(c => { R[c] = []; });
  recs.forEach(r => {
    if (r.c === 'settings') { if (!r.del && r.d) { R.settings = JSON.parse(r.d); R.settingsUpd = r.upd; } return; }
    if (r.del) R.del.push({ c: r.c, id: r.id, upd: r.upd });
    else if (R[r.c]) { const o = JSON.parse(r.d); o.upd = r.upd; R[r.c].push(o); }
  });
  return R;
}
function syIndexMap() { // chiave "tipo|id" → {upd, del}
  const m = new Map();
  SyncCore.COLL.forEach(c => (S[c] || []).forEach(r => m.set(c + '|' + r.id, { upd: r.upd || 0, del: 0 })));
  (S.del || []).forEach(d => { const k = d.c + '|' + d.id; if (!m.has(k)) m.set(k, { upd: d.upd, del: 1 }); });
  m.set('settings|settings', { upd: S.settingsUpd || 0, del: 0 });
  return m;
}
function syRec(k) {
  const p = k.indexOf('|'), c = k.slice(0, p), id = k.slice(p + 1);
  if (c === 'settings') { const st = Object.assign({}, S.settings); LOCAL_SET.forEach(x => delete st[x]); return { c, id, upd: S.settingsUpd || 0, del: 0, d: JSON.stringify(st) }; }
  const r = (S[c] || []).find(x => x.id === id);
  if (r) return { c, id, upd: r.upd || 0, del: 0, d: JSON.stringify(r) };
  const d = (S.del || []).find(x => x.c === c && x.id === id);
  return d ? { c, id, upd: d.upd, del: 1 } : null;
}
function syApply(recs) {
  if (!recs || !recs.length) return false;
  const m = SyncCore.merge(S, syRemote(recs)); if (!m.changed) return false;
  const cfg = S.settings.lan; S = m.state; S.settings.lan = cfg;
  UI.snap = SyncCore.snapshot(S);
  SYNC.quiet = Date.now() + 2500; save();
  const busy = document.getElementById('dlg').open || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
  if (!busy) render(); else UI.refreshPending = true;
  return true;
}
function syReplace(recs) { // usa i dati dell'altro PC al posto di questi (solo se ne ha)
  const R = syRemote(recs); if (!SyncCore.COLL.some(c => R[c].length) && !R.settings) return false;
  const keep = {}; LOCAL_SET.forEach(k => { keep[k] = S.settings[k]; });
  SyncCore.COLL.forEach(c => { S[c] = R[c]; }); S.del = R.del;
  if (R.settings) { S.settings = Object.assign({}, R.settings, keep); S.settingsUpd = R.settingsUpd; }
  UI.snap = SyncCore.snapshot(S); SYNC.quiet = Date.now() + 2500; save(true); render();
  return true;
}
function syLearn(p, ip) { // ricorda un altro PC del gruppo
  const c = syCfg(); if (!c || !p || !p.dev || p.dev === c.dev || !p.port) return false;
  c.peers = c.peers || {}; const o = c.peers[p.dev], addr = ip || p.ip;
  if (!addr) return false;
  if (o && o.ip === addr && o.port === p.port && o.name === (p.name || o.name)) return false;
  c.peers[p.dev] = { name: p.name || (o && o.name) || addr, ip: addr, port: p.port, seen: (o && o.seen) || 0 }; return true;
}

/* Un altro PC ci chiede qualcosa (arriva dalla rete tramite il programma principale) */
async function lanHandle(op, body, me, from) {
  const c = syCfg(); if (!c) throw new Error('questo PC non è collegato');
  UI.snap = SyncCore.stamp(S, UI.snap);
  if (syLearn(me, from)) save();
  if (op === 'x') {
    const theirs = new Map((body.idx || []).map(e => [e[0], e[1]])), mine = syIndexMap(), give = [], want = [];
    mine.forEach((v, k) => { const t = theirs.get(k); if (t === undefined || t < v.upd) { const r = syRec(k); if (r) give.push(r); } });
    theirs.forEach((t, k) => { const v = mine.get(k); if (!v || v.upd < t) want.push(k); });
    return { give, want, self: syMe(), peers: Object.entries(c.peers || {}).map(([dev, p]) => ({ dev, name: p.name, ip: p.ip, port: p.port })) };
  }
  if (op === 'p') { syApply(body.recs || []); return { ok: true }; }
  throw new Error('richiesta sconosciuta');
}
if (window.api && api.onLanSync) api.onLanSync(async (id, op, body, me, from) => {
  let res; try { res = await lanHandle(op, body, me, from); } catch (e) { res = { err: String(e && e.message || e) }; }
  api.lanSyncOut(id, res);
});

/* Scambio con un altro PC: prima l'elenco delle modifiche, poi solo i record che servono. */
async function lanExchange(ip, port, opt) {
  opt = opt || {};
  UI.snap = SyncCore.stamp(S, UI.snap);
  const idx = opt.empty ? [] : Array.from(syIndexMap(), ([k, v]) => [k, v.upd]);
  const r = await api.lanSyncReq(ip, port, 'x', { idx }, syMe());
  if (!r || !r.ok) throw new Error((r && r.error) || 'nessuna risposta');
  const j = r.res || {}; if (j.err) throw new Error(j.err);
  let ch = syLearn(j.self, ip);
  (j.peers || []).forEach(p => { const c = syCfg(); if (c && p.dev && !(c.peers || {})[p.dev]) ch = syLearn(p) || ch; });
  if (opt.empty) return { j, ch };
  syApply(j.give || []);
  if (j.want && j.want.length) {
    const recs = j.want.map(syRec).filter(Boolean);
    if (recs.length) { const r2 = await api.lanSyncReq(ip, port, 'p', { recs }, syMe()); if (!r2 || !r2.ok) throw new Error((r2 && r2.error) || 'invio non riuscito'); }
  }
  return { j, ch };
}

function syTag() { const c = syCfg(); if (!c) return ''; return SYNC.st === 'run' ? ' · 🔗 sincronizzo…' : (SYNC.last ? ' · 🔗 ' + syTime(SYNC.last) : ' · 🔗'); }
function syUpdateTag() { const e = document.querySelector('#side .ver'); if (e) e.textContent = 'v' + APPVER + syTag(); }
const syPeerList = () => { const c = syCfg(); return c ? Object.entries(c.peers || {}).map(([dev, p]) => Object.assign({ dev }, p)) : []; };

async function syncNow(manual) {
  const c = syCfg(); if (!c || SYNC.busy) return;
  if (!SYNC.port) { await lanStartServer(); if (!SYNC.port) return; }
  SYNC.busy = true; SYNC.st = 'run'; syUpdateTag();
  let dirty = false;
  try {
    const done = new Set(), bad = [];
    SYNC.cyc++;
    for (const p of syPeerList()) {
      try { const r = await lanExchange(p.ip, p.port); dirty = r.ch || dirty; done.add(p.dev); c.peers[p.dev].seen = Date.now(); SYNC.peers[p.dev] = { ok: 1 }; }
      catch (e) { bad.push(p.dev); SYNC.peers[p.dev] = { ok: 0, err: String(e.message || e) }; }
    }
    if (bad.length || !syPeerList().length || SYNC.cyc % 8 === 1) { // cerca sulla rete (i PC possono aver cambiato indirizzo)
      const found = await api.lanSyncScan() || [];
      for (const f of found) {
        if (done.has(f.dev)) continue;
        dirty = syLearn(f, f.ip) || dirty;
        try { const r = await lanExchange(f.ip, f.port); dirty = r.ch || dirty; done.add(f.dev); if (c.peers[f.dev]) c.peers[f.dev].seen = Date.now(); SYNC.peers[f.dev] = { ok: 1 }; }
        catch (e) { SYNC.peers[f.dev] = { ok: 0, err: String(e.message || e) }; }
      }
    }
    if (dirty) save();
    SYNC.st = done.size ? 'ok' : 'none'; SYNC.msg = ''; if (done.size) SYNC.last = Date.now();
    if (manual) toast(done.size ? 'Sincronizzato' : (syPeerList().length ? 'Nessun altro PC raggiungibile ora: sono accesi e sulla stessa rete?' : 'Nessun altro PC collegato'));
  } catch (e) {
    SYNC.st = 'err'; SYNC.msg = String(e.message || e);
    if (manual) toast('Sincronizzazione non riuscita: ' + SYNC.msg);
  } finally { SYNC.busy = false; syUpdateTag(); if (UI.view === 'impostazioni' && UI.setsec === 'syn' && !document.getElementById('dlg').open && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render(); }
}
function syncSoon() { // dopo un salvataggio fatto da te: invia le modifiche agli altri PC
  if (!syCfg() || Date.now() < SYNC.quiet) return; clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => syncNow(false), 3000);
}
async function lanStartServer() {
  const c = syCfg(); if (!c) return false;
  const r = await api.lanSyncStart({ gid: c.gid, key: c.key, dev: c.dev });
  if (!r || r.error) { SYNC.st = 'err'; SYNC.msg = (r && r.error) || 'rete non disponibile'; return false; }
  SYNC.port = r.port; SYNC.name = r.name; return true;
}
let syStarted = false;
function syncStart() {
  if (!syCfg() || syStarted) return; syStarted = true;
  lanStartServer().then(() => { setTimeout(() => syncNow(false), 2500); });
  setInterval(() => syncNow(false), 45000);
  window.addEventListener('focus', () => syncNow(false));
}
async function syOff() {
  if (!confirm('Scollego questo PC dagli altri?\n\nI dati di questo PC restano. Gli altri PC continuano a funzionare tra loro.')) return;
  await api.lanSyncStop(); delete S.settings.lan; SYNC.port = 0; SYNC.st = 'off'; SYNC.peers = {}; syStarted = false; save(true); render();
}
function syProt() {
  return `<div class="card"><h3>Come sono protetti i tuoi dati</h3>
    <ul class="mut" style="margin:0 0 0 18px;padding:0;line-height:1.7">
      <li><b>Nessun server e nessun account.</b> I dati passano direttamente da un PC all'altro, solo dentro la tua rete di casa. Non escono su internet.</li>
      <li><b>Abbinamento con PIN.</b> Il PIN di 6 cifre vale 2 minuti e 3 tentativi. Serve a scambiare la chiave in modo sicuro: chi ascolta la rete non vede né il PIN né la chiave.</li>
      <li><b>Dati cifrati.</b> Ogni scambio è cifrato (AES-256) con la chiave del tuo gruppo di PC: un computer senza la chiave non riceve niente.</li>
      <li><b>Solo i PC abbinati.</b> Per aggiungerne uno serve avere il PIN, che compare solo sullo schermo di un PC già collegato.</li>
      <li><b>Limiti:</b> i PC si allineano quando sono accesi insieme, sulla stessa rete. Il file dei dati sul PC non è cifrato. Se togli un PC dal gruppo, per escluderlo del tutto crea un gruppo nuovo.</li>
    </ul></div>`;
}


/* Abbinamento in rete locale (stessa Wi-Fi): niente copia e incolla */
function lanHostCard() {
  const l = SYNC.lan; if (!l) return '';
  const pin = l.pin.slice(0, 3) + ' ' + l.pin.slice(3);
  return `<div class="card"><h3>Collega un altro computer</h3>
    <p class="mut" style="margin-top:0">Sull'altro PC apri Reception → Impostazioni → Sincronizzazione → <b>Collega questo computer a un altro</b> → <b>Cerca computer sulla rete</b>. Scegli <b>${esc(l.name)}</b> e scrivi questo PIN:</p>
    <div style="font-size:44px;font-weight:700;letter-spacing:.18em;text-align:center;padding:14px 0;color:var(--accent,#22d3ee)">${pin}</div>
    <p class="mut" style="text-align:center;margin:0 0 12px">Valido per 2 minuti, con 3 tentativi. Poi si chiude da solo.</p>
    <p class="mut" style="margin:0 0 12px;font-size:12px">Se l'altro PC non ti trova, scrivi al suo posto l'indirizzo <b>${esc((l.ips[0] || '') + ':' + l.port)}</b> nel campo "Non lo trovi?".</p>
    <div class="row"><button data-sy="lanstop">Chiudi l'abbinamento</button></div></div>`;
}
function lanFindCard(w) {
  const l = w.lan || {};
  const list = (l.list || []).map((x, i) => `<button class="${l.sel === i ? 'pri' : ''}" data-sy="lanpick" data-i="${i}" style="margin:0 8px 8px 0">💻 ${esc(x.name)} <span class="mut" style="font-size:12px">${esc(x.ip)}</span></button>`).join('');
  const pick = true;
  return `<p class="mut" style="margin-top:0"><b>Stessa rete Wi-Fi?</b> Sull'altro computer premi <b>Collega un altro computer</b>: comparirà un PIN. Poi cerca qui.</p>
    <div class="row" style="margin-bottom:10px"><button class="pri" data-sy="lanscan" ${l.scanning ? 'disabled' : ''}>${l.scanning ? 'Cerco…' : 'Cerca computer sulla rete'}</button></div>
    ${l.list ? (list ? `<div style="margin-bottom:6px">${list}</div>` : '<p class="mut" style="margin:0 0 10px">Nessun computer trovato. Controlla che sull\'altro sia aperta la finestra con il PIN e che siano sulla stessa rete.</p>') : ''}
    <details ${l.manual ? 'open' : ''} style="margin-bottom:10px"><summary class="mut" style="cursor:pointer">Non lo trovi? Scrivi l'indirizzo</summary>
      <input id="lanip" placeholder="192.168.1.20:38987" value="${esc(l.addr || '')}" style="width:100%;margin-top:8px"></details>
    ${pick ? `<div class="row" style="margin-bottom:6px"><input id="lanpin" inputmode="numeric" maxlength="6" placeholder="PIN a 6 cifre" value="${esc(l.pin || '')}" style="width:210px;font-size:16px"><button class="pri" data-sy="lanpair" ${l.busy ? 'disabled' : ''}>${l.busy ? 'Collego…' : 'Collega'}</button></div>` : ''}
    ${l.err ? `<p style="color:#f87171;margin:6px 0 0">${esc(l.err)}</p>` : ''}`;
}
async function lanHostStart() {
  let c = syCfg();
  if (!c) { S.settings.lan = c = { gid: syRand(8), key: syRand(24), dev: syRand(6), peers: {} }; save(true); }
  if (!SYNC.port && !(await lanStartServer())) { toast('Non riesco ad aprire la rete: ' + SYNC.msg); return; }
  syStarted || syncStart();
  const r = await api.lanHost(JSON.stringify({ g: c.gid, k: c.key, p: SYNC.port }));
  if (!r || r.error) { toast((r && r.error) || 'Abbinamento non avviato'); return; }
  SYNC.lan = r; render();
}
async function lanScan(w) {
  const l = w.lan = Object.assign(w.lan || {}, { scanning: true, err: '' }); render();
  let list = []; try { list = await api.lanScan() || []; } catch (_) {}
  l.scanning = false; l.list = list; l.sel = list.length === 1 ? 0 : null; render();
}
async function lanPair(w) {
  const l = w.lan || {}; let ip, port;
  if (l.sel != null && l.list && l.list[l.sel]) { ip = l.list[l.sel].ip; port = l.list[l.sel].port; }
  else { const m = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{2,5})$/.exec(String(l.addr || '').trim()); if (m) { ip = m[1]; port = +m[2]; } }
  if (!ip) { l.err = 'Scegli un computer dall\'elenco, oppure scrivi l\'indirizzo nel formato 192.168.1.20:38987.'; render(); return; }
  if (!/^\d{6}$/.test(l.pin || '')) { l.err = 'Il PIN è di 6 cifre: lo vedi sull\'altro computer.'; render(); return; }
  l.busy = true; l.err = ''; render();
  const r = await api.lanPair(ip, port, l.pin);
  l.busy = false;
  if (!r || !r.ok) { l.err = (r && r.error) || 'Abbinamento non riuscito.'; l.pin = ''; render(); return; }
  let d; try { d = JSON.parse(r.code); } catch (_) { d = null; }
  if (!d || !/^[0-9a-f]{16,}$/.test(d.k || '') || !d.g || !(d.p > 0)) { l.err = 'Il codice ricevuto non è valido.'; render(); return; }
  await lanJoin(d, ip, w);
}
if (window.api && api.onLan) api.onLan(reason => {
  SYNC.lan = null;
  if (reason === 'done') toast('Computer collegato');
  else if (reason === 'tries') toast('Troppi PIN errati: abbinamento chiuso');
  else if (reason === 'expired') toast('Abbinamento scaduto');
  if (UI.view === 'impostazioni' && UI.setsec === 'syn' && !document.getElementById('dlg').open && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render();
});


/* Questo PC entra nel gruppo dell'altro, poi si allinea */
async function lanJoin(d, ip, w) {
  const l = w.lan || (w.lan = {});
  const old = syCfg();
  if (old && old.gid !== d.g && !confirm('Questo PC è già collegato ad altri computer. Lo scollego da quelli e lo collego a questo gruppo?')) return;
  if (old) await api.lanSyncStop();
  S.settings.lan = { gid: d.g, key: d.k, dev: syRand(6), peers: {} };
  SYNC.port = 0; SYNC.peers = {}; syStarted = false;
  try {
    if (!(await lanStartServer())) throw new Error(SYNC.msg || 'rete non disponibile');
    const hasLocal = S.bookings.length || S.quotes.length || S.expenses.length;
    let replace = false;
    if (hasLocal) replace = confirm('Questo PC ha già dei dati.\n\nOK = usa i dati dell\'altro PC (sostituiscono quelli di questo PC)\nAnnulla = unisci i dati dei due PC (possibile qualche doppione)');
    if (replace) { const r = await lanExchange(ip, d.p, { empty: true }); if (!syReplace(r.j.give || [])) await lanExchange(ip, d.p); }
    else await lanExchange(ip, d.p);
    SYNC.st = 'ok'; SYNC.last = Date.now(); UI.sw = {}; UI.setsec = 'syn'; save(true); syncStart(); toast('Computer collegato: i dati sono allineati');
  } catch (e) {
    await api.lanSyncStop(); delete S.settings.lan; SYNC.port = 0; save(true);
    l.err = 'Abbinamento riuscito ma lo scambio dei dati no: ' + String(e.message || e) + '. Controlla che entrambi i PC siano sulla stessa rete e riprova.'; l.pin = '';
  }
  render();
}

/* Scheda nelle Impostazioni */
function syncCard() {
  const c = syCfg(), w = UI.sw || {};
  const head = `<h3>Sincronizzazione tra computer <span class="mut" style="text-transform:none;letter-spacing:0">(facoltativa)</span></h3>`;
  if (c) {
    const peers = syPeerList(), P = SYNC.peers || {};
    const st = SYNC.st === 'err' ? `<span class="tbadge" style="background:rgba(239,68,68,.15);color:#f87171">Problema</span> <span class="mut">${esc(SYNC.msg)}</span>` : SYNC.st === 'run' ? '<span class="tbadge">Sincronizzo…</span>' : SYNC.st === 'none' ? '<span class="tbadge" style="background:rgba(245,158,11,.15);color:#fbbf24">In attesa</span> <span class="mut">nessun altro PC raggiungibile ora</span>' : `<span class="tbadge" style="background:rgba(16,185,129,.15);color:#34d399">Attiva</span> <span class="mut">${SYNC.last ? 'ultimo allineamento alle ' + syTime(SYNC.last) : 'in attesa del primo allineamento'}</span>`;
    const list = peers.length ? peers.map(p => { const s = P[p.dev]; return `<div class="row" style="margin:4px 0"><span>💻 <b>${esc(p.name)}</b> <span class="mut" style="font-size:12px">${esc(p.ip)}</span></span> ${s ? (s.ok ? '<span class="tbadge" style="background:rgba(16,185,129,.15);color:#34d399">collegato</span>' : '<span class="tbadge" style="background:rgba(245,158,11,.15);color:#fbbf24">spento o non raggiungibile</span>') : ''}${p.seen ? `<span class="mut" style="font-size:12px">ultimo contatto ${esc(new Date(p.seen).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</span>` : ''}</div>`; }).join('') : '<p class="mut" style="margin:0">Nessun altro computer collegato. Premi <b>Collega un altro computer</b>.</p>';
    return `<div class="stack"><div class="card">${head}<p class="mut" style="margin-top:0">Questo PC si allinea da solo con gli altri computer collegati sulla stessa rete Wi-Fi: le modifiche partono entro pochi secondi e quelle degli altri arrivano ogni circa 45 secondi. Nessun dato passa da internet.</p>
      <div class="row" style="margin-bottom:12px">${st}</div>
      <div style="margin-bottom:14px">${list}</div>
      <div class="row"><button class="pri" data-sy="now">Sincronizza ora</button><button data-sy="lanhost">Collega un altro computer</button><button class="dng" data-sy="off">Scollega questo PC</button></div>
      <p class="mut" style="margin-bottom:0">Con tre o più PC basta abbinare ogni nuovo computer a uno qualsiasi di quelli già collegati: poi si trovano tutti tra loro. Alla prima apertura, Windows può chiedere di consentire Reception sulla rete privata: scegli <b>Consenti</b>.</p></div>${lanHostCard()}</div>`;
  }
  if (w.mode === 'second') {
    return `<div class="card">${head}${lanFindCard(w)}
      <div class="row" style="margin-top:12px"><button data-sy="cancel">Annulla</button></div></div>`;
  }
  return `<div class="card">${head}<p class="mut" style="margin-top:0">Se usi il programma su un solo PC <b>non devi fare nulla</b>. Se lavori su più PC di casa, collegali: restano allineati da soli, sulla stessa rete Wi-Fi, senza account e senza internet.</p>
    <ul class="mut" style="margin:6px 0 12px 18px;padding:0;line-height:1.7"><li>Collega il primo PC con <b>Collega un altro computer</b>: compare un PIN di 6 cifre.</li><li>Sull'altro PC scegli <b>Collega questo computer a un altro</b> e scrivi il PIN.</li><li>I PC si allineano quando sono accesi insieme. Puoi collegarne quanti vuoi.</li></ul>
    <div class="row"><span class="tbadge">Spenta</span><button class="pri" data-sy="lanhost">Collega un altro computer</button><button data-sy="second">Collega questo computer a un altro</button></div></div>${lanHostCard()}`;
}

document.addEventListener('input', e => { const w = UI.sw; if (!w) return; const l = w.lan || (w.lan = {}); if (e.target.id === 'lanpin') l.pin = e.target.value.replace(/\D/g, ''); if (e.target.id === 'lanip') { l.addr = e.target.value; l.manual = true; } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-sy]'); if (!b) return; const k = b.dataset.sy; const w = UI.sw || (UI.sw = {});
  if (k === 'second') { UI.sw = { mode: 'second' }; render(); }
  else if (k === 'cancel') { UI.sw = {}; render(); }
  else if (k === 'now') syncNow(true);
  else if (k === 'off') syOff();
  else if (k === 'lanhost') lanHostStart();
  else if (k === 'lanstop') { await api.lanStop(); SYNC.lan = null; render(); }
  else if (k === 'lanscan') lanScan(w);
  else if (k === 'lanpick') { const l = w.lan || (w.lan = {}); l.sel = +b.dataset.i; l.err = ''; render(); }
  else if (k === 'lanpair') lanPair(w);
});

/* Se la sincronizzazione ha portato modifiche mentre scrivevi, la pagina si aggiorna appena esci dal campo. */
document.addEventListener('focusout', () => { if (UI.refreshPending) setTimeout(() => { const a = document.activeElement; if (UI.refreshPending && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) && !document.getElementById('dlg').open) { UI.refreshPending = false; render(); } }, 250); });
