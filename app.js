'use strict';
/* Reception - gestionale per B&B e appartamenti. */
const DAY = 864e5;
(function () { const ac = window.alert, cc = window.confirm, rf = () => { try { api.refocus(); } catch (_) {} }; window.alert = m => { ac.call(window, m); rf(); }; window.confirm = m => { const r = cc.call(window, m); rf(); return r; }; })();
const p2 = n => String(n).padStart(2, '0');
const pd = s => { const [a, b, c] = s.split('-').map(Number); return Date.UTC(a, b - 1, c); };
const fd = t => new Date(t).toISOString().slice(0, 10);
const addDays = (s, n) => fd(pd(s) + n * DAY);
const nightsBetween = (a, b) => Math.round((pd(b) - pd(a)) / DAY);
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const itDate = s => s ? s.split('-').reverse().join('/') : '';
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fd(pd(s)) === s;
const anyDate = s => { s = (s || '').trim(); let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); if (m) s = `${m[3]}-${p2(m[2])}-${p2(m[1])}`; return validDate(s) ? s : null; };
const TIPI = ['Appartamento', 'Monolocale', 'Camera', 'Suite', 'B&B', 'Casa vacanze', 'Villa', 'Casa indipendente', 'Altro'];
const lettiOf = u => { const m = Math.max(0, Math.floor(Number(u.matr) || 0)), g = Math.max(0, Math.floor(Number(u.sing) || 0)); return [m ? m + (m === 1 ? ' matrimoniale' : ' matrimoniali') : '', g ? g + (g === 1 ? ' singolo' : ' singoli') : ''].filter(Boolean).join(' + '); };
const tipoOf = u => u.tipo === 'Altro' ? (u.tipoAltro || 'Altro') : (u.tipo || 'Appartamento');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => (n == null || n === '' || isNaN(n)) ? '—' : Number(n).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const GS = 'LMMGVSD';

const DEFAULT_TPL = {
  completa: 'Grazie per aver scelto {attivita}, la prenotazione a nome {nomecompleto} è confermata! 🏖️\n\n{alloggio}\nArrivo: {arrivo_lungo}\nPartenza: {partenza_lunga}\n{ospiti} ospiti, {notti} notti\nCosto locazione: {totale}\n\nPer questioni organizzative sarebbe gradita la comunicazione dell\'orario di arrivo.\n\nPer altre informazioni ecco i nostri contatti:\n{contatti}',
  indicazioni: 'Ciao {nome}, ti aspettiamo il {arrivo}. Appena sei in arrivo scrivimi qui su WhatsApp così ti accolgo e ti consegno le chiavi. A presto!',
  saldo: 'Ciao {nome}, ti ricordo il saldo di {saldo} per il soggiorno dal {arrivo} al {partenza}. Grazie!',
  saluto: 'Ciao {nome}, grazie per aver scelto di soggiornare da noi! Speriamo che il soggiorno sia piaciuto: ti aspettiamo la prossima volta.'
};

function defaultRcp() {
  return { title: 'Ricevuta', numLabel: 'N.', fromLabel: 'Ricevuto da', descLabel: 'Descrizione', amountLabel: 'Importo', footer: 'Ricevuta di pagamento generica, documento non fiscale. L\'eventuale marca da bollo è a cura del cliente.', showCir: true, showStay: true, showContacts: true,
    causali: ['Pagamento soggiorno', 'Acconto soggiorno', 'Saldo soggiorno'].map(t => ({ id: 'q' + Math.random().toString(36).slice(2, 7), t })) };
}
function defaultState() {
  const units = [];
  for (let i = 1; i <= 1; i++) units.push({ id: 'u' + i, name: 'Alloggio ' + i, tipo: 'Appartamento', active: true, cin: '', cir: '', feedUrl: '', price: 0, incl: 2, extra: 0, listino: [], seasons: '', matr: '', sing: '', description: '', videos: '', photos: [] });
  return {
    v: 1, units, bookings: [], quotes: [], expenses: [], bkAdj: [], receipts: [], messages: [], del: [], sync: {},
    settings: {
      backupDir: '', depositPct: 30,
      brand: { name: '', phone: '', email: '', address: '', site: '', logo: '' },
      inclusi: '', links: defaultLinks(), taxDay: '', notifOff: {},
      tplNames: {}, tplSubj: {}, contattiExtra: '', condizioni: '', videos: '', tpl: Object.assign({}, DEFAULT_TPL)
    }
  };
}

let S = null;                       // dati
let UPD = { s: 'idle' }, APPVER = '';
const UI = { notif: false, sel: null, year: new Date().getFullYear(), runit: '', punit: '', view: 'oggi', month: todayStr().slice(0, 7), list: 'future', q: '', incMonth: todayStr().slice(0, 7), quote: null };

/* ---------- salvataggio ---------- */
let saveT = null, lastSaveMsg = '';
function save(now) {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    UI.snap = SyncCore.stamp(S, UI.snap);
    const r = await api.save(S, S.settings.backupDir);
    lastSaveMsg = r.ok ? ('Salvato' + (r.backup ? ' · backup ' + r.backup.replace(/^(lca|reception)-backup-/, '').replace('.json', '') : ' · nessun backup configurato')) : ('ERRORE salvataggio: ' + r.error);
    const f = document.getElementById('savemsg'); if (f && f.classList.contains('foot')) f.textContent = lastSaveMsg;
    if (!r.ok) toast(lastSaveMsg);
    if (typeof syncSoon === 'function') syncSoon();
  }, now ? 0 : 350);
}
function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }

/* ---------- logica ---------- */
const unitOf = id => S.units.find(u => u.id === id);
const active = b => b.status !== 'cancelled';
function overlapsList(unitId, a, b, excludeId) {
  return S.bookings.filter(x => x.unitId === unitId && x.id !== excludeId && active(x) && x.in < b && x.out > a);
}
function conflictIds() {
  const ids = new Set(), t = todayStr();
  const l = S.bookings.filter(b => active(b) && b.out >= t);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i].unitId === l[j].unitId && l[i].in < l[j].out && l[j].in < l[i].out) { ids.add(l[i].id); ids.add(l[j].id); }
  return ids;
}
function seasonsOf(u) {
  const r = [];
  (u.seasons || '').split(/\r?\n/).forEach(l => { const p = l.split('|').map(x => x.trim()); if (p.length === 3) { const a = anyDate(p[0]), b = anyDate(p[1]), pr = parseFloat(p[2].replace(',', '.')); if (a && b && !isNaN(pr)) r.push([a, b, pr]); } });
  return r;
}
function rowsOf(u) { return Array.isArray(u.listino) ? u.listino.filter(r => validDate(r.da) && validDate(r.a) && r.price !== '' && r.price != null && !isNaN(Number(r.price))) : seasonsOf(u).map(s => ({ da: s[0], a: s[1], price: s[2], extra: '' })); }
function nightly(u, a, b, guests) {
  const rows = rowsOf(u), out = [], incl = Number(u.incl) > 0 ? Number(u.incl) : 2, g = Number(guests) > 0 ? Number(guests) : 0;
  for (let t = pd(a); t < pd(b); t += DAY) {
    const d = fd(t); let p = Number(u.price) || 0, ex = Number(u.extra) || 0;
    const r = rows.find(x => d >= x.da && d <= x.a);
    if (r) { p = Number(r.price); if (r.extra !== '' && r.extra != null && !isNaN(Number(r.extra))) ex = Number(r.extra); }
    out.push(Math.round((p + Math.max(0, g - incl) * ex) * 100) / 100);
  }
  return out;
}
function priceFor(u, a, b, guests) { return Math.round(nightly(u, a, b, guests).reduce((x, y) => x + y, 0) * 100) / 100; }
function priceLines(u, a, b, guests) {
  const n = nightly(u, a, b, guests), res = [];
  n.forEach(p => { const l = res[res.length - 1]; if (l && l.p === p) l.n++; else res.push({ p, n: 1 }); });
  return res;
}
const CAL_BASE = [{ id: 'booking', name: 'Booking', color: '#3b82f6' }, { id: 'airbnb', name: 'Airbnb', color: '#ff5a5f' }];
function ensureCals(u) {
  if (!Array.isArray(u.cals)) u.cals = [{ id: 'booking', name: 'Booking', url: u.feedUrl || '', on: u.feedOn !== false, color: '#3b82f6' }, { id: 'airbnb', name: 'Airbnb', url: u.feedUrlAirbnb || '', on: u.feedOnAirbnb !== false, color: '#ff5a5f' }];
  CAL_BASE.forEach(c => { if (!u.cals.some(x => x.id === c.id)) u.cals.push({ id: c.id, name: c.name, url: '', on: true, color: c.color }); });
  return u.cals;
}
const feedsOf = u => ensureCals(u).map(c => ({ ch: c.id, name: c.name || 'Calendario', url: String(c.url || '').trim(), on: c.on !== false, color: c.color || '#8b5cf6', key: c.id === 'booking' ? u.id : u.id + ':' + c.id, base: c.id === 'booking' || c.id === 'airbnb' }));
const activeFeeds = u => (u.active ? feedsOf(u).filter(f => f.url && f.on) : []);
const calOf = b => { const u = unitOf(b.unitId); return u ? feedsOf(u).find(f => f.ch === (b.channel || 'booking')) : null; };
const isOta2 = b => b.source === 'ical' && (b.channel || 'booking') !== 'booking';
const calColor = b => { const f = b.source === 'ical' ? calOf(b) : null; return f ? f.color : '#8b5cf6'; };
const calLegend = () => { const m = new Map(); S.units.forEach(u => feedsOf(u).forEach(f => { if (f.ch !== 'booking' && (f.url || S.bookings.some(b => b.source === 'ical' && b.unitId === u.id && b.channel === f.ch))) m.set(f.name.toLowerCase(), f); })); return [...m.values()].map(f => `<span style="background:${f.color}!important">${esc(f.name)}</span>`).join(''); };
const blockNames = () => { const n = new Set(); S.units.forEach(u => feedsOf(u).forEach(f => { if (f.url) n.add(f.name); })); return n.size ? [...n].join(', ').replace(/, ([^,]*)$/, ' e $1') : 'Booking'; };
const srcLabel = b => b.source === 'ical' ? (isOta2(b) ? ((calOf(b) || {}).name || 'Calendario') : 'Booking/iCal') : ({ direct: 'Diretta', whatsapp: 'WhatsApp', block: 'Chiusura', booking: 'Booking' }[b.source] || b.source);
const needsBlock = b => (b.source === 'direct' || b.source === 'whatsapp') && b.status !== 'cancelled' && !b.blocked && b.out >= todayStr();
function fill(tpl, b) {
  const u = unitOf(b.unitId) || {};
  const saldo = (Number(b.total) || 0) - (b.depositPaid ? (Number(b.deposit) || 0) : 0) - (b.balancePaid ? ((Number(b.total) || 0) - (Number(b.deposit) || 0)) : 0);
  const st = S.settings, br = st.brand || {}, mesi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const lung = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? (+d.slice(8)) + ' ' + mesi[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : '';
  const cont = [br.phone && 'Tel/WhatsApp: ' + br.phone, br.email && 'Email: ' + br.email, br.site && 'Sito: ' + br.site, br.address && 'Indirizzo: ' + br.address, (st.contattiExtra || '').trim()].filter(Boolean).join('\n');
  const map = { nomecompleto: b.guest || '', attivita: br.name || '', notti: b.in && b.out && b.out > b.in ? String(nightsBetween(b.in, b.out)) : '', ospiti: b.guests ? String(b.guests) : '', arrivo_lungo: lung(b.in), partenza_lunga: lung(b.out), orario_checkin: st.checkin || '', orario_checkout: st.checkout || '', dotazioni: (st.dotazioni || '').trim(), contatti: cont, nome: (b.guest || '').split(' ')[0] || '', appartamento: u.name || '', alloggio: u.name || '', arrivo: itDate(b.in), partenza: itDate(b.out), totale: eur(b.total), acconto: eur(b.deposit), saldo: eur(saldo > 0 ? saldo : 0) };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => k in map ? map[k] : m);
}
const phoneDigits = p => { let d = String(p || '').replace(/[^\d+]/g, ''); if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.length === 10 && d.startsWith('3')) d = '39' + d; return d; };
const waLink = (phone, text) => 'https://api.whatsapp.com/send?phone=' + phoneDigits(phone) + '&text=' + encodeURIComponent(text);

/* ---------- iCal ---------- */
function parseIcal(txt) {
  if (!/BEGIN:VCALENDAR/i.test(txt)) return null;
  txt = txt.replace(/\r?\n[ \t]/g, '');
  const ev = []; let cur = null;
  for (const line of txt.split(/\r?\n/)) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') {
      if (cur && cur.DTSTART) {
        let out = cur.DTEND || addDays(cur.DTSTART, 1); if (out <= cur.DTSTART) out = addDays(cur.DTSTART, 1);
        ev.push({ uid: cur.UID || (cur.DTSTART + out), in: cur.DTSTART, out, summary: cur.SUMMARY || '' });
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const k = line.slice(0, i).split(';')[0].toUpperCase(), v = line.slice(i + 1).trim();
    if (k === 'DTSTART' || k === 'DTEND') { const m = v.match(/^(\d{4})(\d{2})(\d{2})/); if (m) cur[k] = `${m[1]}-${m[2]}-${m[3]}`; }
    else if (k === 'UID' || k === 'SUMMARY') cur[k] = v;
  }
  return ev;
}
let syncing = false;
async function syncAll(manual) {
  if (syncing) return; syncing = true;
  let changed = false;
  for (const u of S.units) {
    for (const f of activeFeeds(u)) {
    const r = await api.fetchFeed(f.url);
    const st = S.sync[f.key] = { at: new Date().toISOString(), msg: '' };
    if (!r.ok) { st.msg = 'Errore: ' + r.error + ' (dati precedenti mantenuti)'; st.err = true; continue; }
    const ev = parseIcal(r.text);
    if (!ev) { st.msg = 'Risposta non valida (dati precedenti mantenuti)'; st.err = true; continue; }
    const seen = new Set(); let added = 0, removed = 0;
    let ex2;
    for (const e of ev) {
      const key = f.ch + ':' + e.uid; seen.add(key);
      const ex = S.bookings.find(b => b.source === 'ical' && b.unitId === u.id && b.uid === key);
      if (ex) { if (ex.in !== e.in || ex.out !== e.out) { ex.in = e.in; ex.out = e.out; changed = true; } }
      else if (f.ch === 'booking' && (ex2 = S.bookings.find(b => b.source === 'booking' && b.unitId === u.id && b.in === e.in && b.out === e.out && b.status !== 'cancelled'))) { ex2.source = 'ical'; ex2.channel = 'booking'; ex2.uid = key; changed = true; }
      else { S.bookings.push({ unitId: u.id, in: e.in, out: e.out, source: 'ical', channel: f.ch, uid: key, id: SyncCore.icalId(u.id, key), status: 'confirmed', guest: '', notes: e.summary, created: new Date().toISOString() }); added++; changed = true; }
    }
    const t = todayStr();
    S.bookings = S.bookings.filter(b => { const gone = b.source === 'ical' && b.unitId === u.id && (b.channel || 'booking') === f.ch && b.out >= t && !seen.has(b.uid); if (gone) { removed++; changed = true; } return !gone; });
    st.msg = `ok · ${ev.length} eventi` + (added ? ` · ${added} nuovi` : '') + (removed ? ` · ${removed} rimossi` : '');
    }
  }
  syncing = false;
  save();
  if (manual || changed) { toast(changed ? 'Calendari aggiornati' : 'Calendari già aggiornati'); }
  if (UI.view !== 'impostazioni' && !document.getElementById('dlg').open) render();
}


function ring(pct, color, big, small) {
  const R = 44, C = 2 * Math.PI * R, v = Math.max(0, Math.min(100, pct)), len = C * v / 100;
  return `<div class="ring"><svg viewBox="0 0 110 110"><circle class="rt" r="${R}" cx="55" cy="55" fill="none" stroke-width="9"/><circle r="${R}" cx="55" cy="55" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${len} ${C - len}" transform="rotate(-90 55 55)"/></svg><div class="rv"><b>${big}</b><small>${small}</small></div></div>`;
}
function kpiOggi() {
  const t = todayStr(), us = S.units.filter(u => u.active), L = S.bookings.filter(b => active(b) && b.source !== 'block');
  const occNow = us.filter(u => S.bookings.some(b => b.unitId === u.id && active(b) && b.in <= t && b.out > t)).length;
  const ym = t.slice(0, 7), days = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate();
  let nn = 0; S.bookings.filter(b => active(b) && b.source !== 'block').forEach(b => { for (let x = pd(b.in); x < pd(b.out); x += DAY) if (fd(x).slice(0, 7) === ym) nn++; });
  const occM = us.length ? Math.min(100, 100 * nn / (days * us.length)) : 0;
  const open = S.bookings.filter(b => active(b) && (b.source === 'direct' || b.source === 'whatsapp') && b.total && !b.balancePaid).reduce((s, b) => s + (Number(b.total) || 0) - (b.depositPaid ? Number(b.deposit) || 0 : 0), 0);
  return `<div class="grid g4 kpi"><div class="card">${ring(us.length ? 100 * occNow / us.length : 0, '#22d3ee', occNow + '/' + us.length, 'oggi')}<h3>Alloggi occupati</h3><div class="mut">adesso</div></div>
  <div class="card">${ring(occM, '#a78bfa', Math.round(occM) + '%', 'mese')}<h3>Occupazione di ${MESI[Number(ym.slice(5)) - 1].toLowerCase()}</h3><div class="mut">${nn} notti su ${days * us.length}</div></div>
  <div class="card"><div class="big">${L.filter(b => b.in === t).length}<span> arrivi</span></div><div class="big">${L.filter(b => b.out === t).length}<span> partenze</span></div><h3>Oggi</h3></div>
  <div class="card"><div class="big" style="color:#f59e0b">${eur(open)}</div><h3>Saldi da incassare</h3><div class="mut">prenotazioni dirette</div></div></div>`;
}
/* ---------- viste ---------- */
const NAVI = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
const NAV_ICON = {
  messaggi: NAVI('<path d="M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.5A8.5 8.5 0 1 1 21 11.5z"/>'),
  ricevute: NAVI('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  oggi: NAVI('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/>'),
  calendario: NAVI('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  prenotazioni: NAVI('<rect x="5" y="3.5" width="14" height="17.5" rx="2.5"/><path d="M9 3.5h6v3H9z"/><path d="m9 13 2 2 4-4"/>'),
  preventivi: NAVI('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  contratti: NAVI('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m8.5 17 2-3 1.5 2 1.5-1 1.5 2"/>'),
  conti: NAVI('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path d="M4 7.5V17a2 2 0 0 0 2 2h12.5a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18.5 8H6.5A2.5 2.5 0 0 1 4 7.5z"/><circle cx="16" cy="13.5" r="1.1"/>'),
  appartamenti: NAVI('<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>')
};
const NAV_ALL = [['oggi', 'Riepilogo'], ['calendario', 'Calendario'], ['prenotazioni', 'Prenotazioni'], ['contratti', 'Contratti'], ['ricevute', 'Ricevute'], ['messaggi', 'Messaggi'], ['conti', 'Contabilità'], ['appartamenti', 'Alloggi'], ['impostazioni', 'Impostazioni']];
function navList() {
  const ord = (S && S.settings && Array.isArray(S.settings.navOrder)) ? S.settings.navOrder : [];
  const out = ord.map(k => NAV_ALL.find(x => x[0] === k)).filter(Boolean);
  NAV_ALL.forEach(x => { if (!out.includes(x)) out.push(x); });
  return out;
}
function render() {
  document.getElementById('side').innerHTML = '<div class="brand"><img src="logo.svg" alt=""><h1>Reception<br><span>Gestionale alloggi</span></h1></div>' +
    navList().map(([k, l]) => `<a class="${UI.view === k ? 'on' : ''}" data-nav="${k}">${NAV_ICON[k] || ''}<span>${l}</span></a>`).join('') +
    (['available', 'progress', 'ready'].includes(UPD.s) ? (UPD.s === 'available' ? `<a class="updbtn" data-upd="download" title="${esc(UPD.notes || '')}">⬆ Nuova versione ${esc(UPD.v)}<small>Clicca per aggiornare</small></a>` : UPD.s === 'progress' ? `<a class="updbtn busy">⬇ Scaricamento… ${UPD.pct}%</a>` : `<a class="updbtn ready" data-upd="install">⟳ Riavvia e installa<small>Aggiornamento ${esc(UPD.v)} pronto</small></a>`) : '') +
    `${S.settings.backupDir ? `<div class="foot" id="savemsg">${esc(lastSaveMsg)}</div>` : '<a class="bkbtn" data-act="gobackup" title="I dati sono solo su questo PC: scegli una cartella per le copie di sicurezza"><i class="dot am"></i><span>Attiva il backup<small>Dati solo su questo PC</small></span></a>'}${typeof APPVER === 'string' && APPVER ? `<div class="ver">v${esc(APPVER)}${typeof syTag === 'function' ? syTag() : ''}</div>` : ''}`;
  const v = { oggi: vOggi, calendario: vCalendario, prenotazioni: vPrenotazioni, contratti: (t, v) => vContratti(t, v), ricevute: vRicevute, messaggi: vMessaggi, conti: vConti, appartamenti: vAppartamenti, impostazioni: vImpostazioni }[UI.view];
  const top = document.getElementById('top'), view = document.getElementById('view');
  top.innerHTML = ''; v(top, view); moveActions(top); drawNotif(); enhanceCards();
}
/* Barra in alto = solo titolo; tutti i comandi della schermata vanno nella barra azioni in basso a destra */
document.addEventListener('click', e => { const g = e.target.closest('[data-goset]'); if (!g) return; UI.setsec = g.dataset.goset; UI.view = 'impostazioni'; render(); });
function moveActions(top) {
  let bar = document.getElementById('actbar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'actbar'; document.querySelector('main').appendChild(bar); }
  bar.innerHTML = '';
  const SETS = { contratti: 'ctr', ricevute: 'rcp', messaggi: 'msg' };
  if (SETS[UI.view]) { const g = document.createElement('button'); g.className = 'icb'; g.dataset.goset = SETS[UI.view]; g.title = 'Apri le impostazioni di questa pagina'; g.innerHTML = ICON_GEAR.replace('width="20" height="20"', 'width="17" height="17"') + '<span>Impostazioni</span>'; top.appendChild(g); }
  [...top.children].forEach(el => { if (el.tagName !== 'H2') bar.appendChild(el); });
  bar.classList.toggle('empty', !bar.children.length);
}
/* Pannelli richiudibili: clic sul titolo (freccia a destra). Lo stato si ricorda per ogni pannello. */
const COLL_KEY = 'reception.collapsed';
function collMap() { try { return JSON.parse(localStorage.getItem(COLL_KEY) || '{}') || {}; } catch (_) { return {}; } }
function collSave(m) { try { localStorage.setItem(COLL_KEY, JSON.stringify(m)); } catch (_) {} }
function cardKey(h) { return UI.view + (UI.view === 'impostazioni' ? ':' + UI.setsec : '') + '|' + h.textContent.trim().slice(0, 60); }
function enhanceCards() {
  const m = collMap();
  document.querySelectorAll('#view .card > h3:first-child').forEach(h => {
    if (h.querySelector('input,button,select')) return;
    h.classList.add('cl'); h.setAttribute('role', 'button'); h.tabIndex = 0;
    const off = !!m[cardKey(h)];
    h.parentElement.classList.toggle('collapsed', off); h.setAttribute('aria-expanded', off ? 'false' : 'true');
  });
}
function toggleCard(h) {
  const m = collMap(), k = cardKey(h), off = !h.parentElement.classList.contains('collapsed');
  h.parentElement.classList.toggle('collapsed', off); h.setAttribute('aria-expanded', off ? 'false' : 'true');
  if (off) m[k] = 1; else delete m[k]; collSave(m);
}
document.addEventListener('click', e => { const h = e.target.closest('#view .card > h3.cl'); if (h && !e.target.closest('a,button,input,select')) toggleCard(h); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('#view .card > h3.cl')) { e.preventDefault(); toggleCard(e.target); } });

function updBanner() {
  if (UPD.s === 'available') return `<div class="ok"><b>Nuova versione ${esc(UPD.v)} disponibile.</b><div style="white-space:pre-line;margin:4px 0 6px;opacity:.9">${esc(UPD.notes || '')}</div><button class="pri sm" data-upd="download" style="margin-left:10px">Aggiorna ora</button></div>`;
  if (UPD.s === 'progress') return `<div class="ok">Scaricamento aggiornamento… ${UPD.pct}%</div>`;
  if (UPD.s === 'ready') return `<div class="ok"><b>Aggiornamento ${esc(UPD.v)} pronto.</b> Il programma si riavvierà e i tuoi dati restano al loro posto. <button class="pri sm" data-upd="install" style="margin-left:10px">Riavvia e installa</button></div>`;
  return '';
}
function notifOff(keys) {
  const off = S.settings.notifOff = S.settings.notifOff || {}, now = Date.now();
  keys.forEach(k => { off[k] = now; });
  Object.keys(off).forEach(k => { if (now - off[k] > 150 * 864e5) delete off[k]; });
  save(); render();
}
/* promemoria dei collegamenti: data e ora, attivabili con un flag; se "ogni mese" si sposta da solo al mese dopo */
function linkDue() {
  const now = new Date(), out = [];
  (S.settings.links || []).forEach(x => {
    const r = x.rem; if (!r || !r.on || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) return;
    const at = new Date(r.date + 'T' + (/^\d{2}:\d{2}$/.test(r.time || '') ? r.time : '09:00') + ':00');
    if (isNaN(at) || at > now) return;
    const key = 'lk:' + x.id + ':' + r.date + ' ' + (r.time || '');
    if ((S.settings.notifOff || {})[key]) return;
    out.push({ id: x.id, name: String(x.name || '').trim() || 'Collegamento', key, when: itDate(r.date) + (r.time ? ' ore ' + r.time : '') });
  });
  return out;
}
function linkDone(id) {
  const x = (S.settings.links || []).find(l => l.id === id); if (!x || !x.rem) return;
  const r = x.rem;
  if (r.repeat === 'month') {
    const [Y, M, D] = r.date.split('-').map(Number); let y = Y, m = M; const t = todayStr();
    do { m++; if (m > 12) { m = 1; y++; } r.date = y + '-' + p2(m) + '-' + p2(Math.min(D, new Date(y, m, 0).getDate())); } while (r.date <= t);
  } else r.on = false;
  save(true); render();
}
function notifiche() {
  const n = [], c = conflictIds();
  linkDue().forEach(x => n.push({ k: x.key, l: 'warn', t: '⏰ ' + x.name, h: 'Promemoria del ' + x.when + '. <a href="#" data-act="linkdone" data-id="' + esc(x.id) + '">Segna come fatto</a>' }));
  if (c.size) n.push({ k: 'conf:' + [...c].sort().join(','), l: 'err', t: 'Prenotazioni sovrapposte', h: 'Risolvile subito: sono le celle rosse nel calendario.' });
  const nb = S.bookings.filter(needsBlock);
  if (nb.length) n.push({ k: 'blk:' + nb.map(b => b.id).sort().join(','), l: 'warn', t: `Da bloccare su ${blockNames()} (${nb.length})`, h: nb.map(b => `<a href="#" data-edit="${b.id}">${esc((unitOf(b.unitId) || {}).name)} ${itDate(b.in)}→${itDate(b.out)}</a>`).join(' · ') });
  const errs = []; S.units.forEach(u => activeFeeds(u).forEach(f => { const s = S.sync[f.key]; if (s && s.err) errs.push({ k: f.key, t: u.name + ' · ' + f.name, m: s.msg }); }));
  if (errs.length) n.push({ k: 'err:' + errs.map(x => x.k + x.m).join('|'), l: 'warn', t: 'Sincronizzazione dei calendari con problemi', h: errs.map(x => esc(x.t) + ' (' + esc(x.m) + ')').join('; ') });
  const nofeed = S.units.filter(u => u.active && !activeFeeds(u).length).length;
  if (nofeed === S.units.filter(u => u.active).length && S.units.some(u => u.active)) n.push({ k: 'nofeed', l: 'warn', t: 'Nessun calendario collegato', h: 'Inserisci gli indirizzi iCal in <a href="#" data-nav="appartamenti">Alloggi</a>.' });
  const off = S.settings.notifOff || {};
  return n.filter(x => !off[x.k]);
}
function banners() { return ''; }
const ICON_MSG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.2-4.3A8 8 0 1 1 21 12z"/><path d="M8.5 11h7M8.5 14h4"/></svg>';
const ICON_IMP = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6"/><path d="m9.5 14.5 2.5 2.5 2.5-2.5"/></svg>';
const ICON_SYNC = '<svg viewBox="0 0 30 24" width="32" height="25" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v13"/><path d="M2.5 11 8 16.5 13.5 11"/><path d="M2.5 21h11" opacity=".55"/><text x="17" y="18" font-family="Inter,Arial,sans-serif" font-size="15" font-weight="800" fill="currentColor" stroke="none">B</text></svg>';
const ICON_GEAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
NAV_ICON.impostazioni = ICON_GEAR.replace('width="20" height="20"', 'width="18" height="18"');
function drawNotif() {
  const old = document.getElementById('notifpanel'); if (old) old.remove();
  const top = document.getElementById('top'), n = notifiche(); top.querySelectorAll('.bell,.gear,.syncb,.newb').forEach(x => x.remove());
  const b = document.createElement('button'); b.className = 'bell' + (n.length ? ' has' : ''); b.dataset.act = 'notif'; b.title = n.length ? n.length + ' notific' + (n.length === 1 ? 'a' : 'he') : 'Nessuna notifica';
  b.innerHTML = ICON_MSG + (n.length ? `<span class="bdg">${n.length}</span>` : ''); top.appendChild(b);
  if (!UI.notif) return;
  const p = document.createElement('div'); p.id = 'notifpanel';
  p.innerHTML = `<div class="nh"><span>Centro notifiche</span>${n.length ? '<button class="sm" data-act="notifclear">Cancella tutte</button>' : ''}</div>` + (n.length ? n.map(x => `<div class="ni ${x.l}"><button class="nx" data-nd="${esc(x.k)}" title="Elimina questa notifica" aria-label="Elimina">×</button><b>${x.t}</b><div>${x.h}</div></div>`).join('') : '<div class="ni ok2">Tutto a posto: nessuna notifica.</div>');
  document.body.appendChild(p);
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-act=notif]')) { e.stopPropagation(); UI.notif = !UI.notif; drawNotif(); return; }
  if (UI.notif && !e.target.closest('#notifpanel') ) { UI.notif = false; drawNotif(); }
  else if (UI.notif && e.target.closest('#notifpanel [data-edit],#notifpanel [data-nav]')) UI.notif = false;
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI.notif) { UI.notif = false; drawNotif(); } });

/* riquadri di azione rapida nel Riepilogo */
const TAB_ICO = { new: NAVI('<path d="M12 5v14M5 12h14"/>'), sync: NAVI('<path d="M21 12a9 9 0 0 1-15.5 6.2M3 12a9 9 0 0 1 15.5-6.2"/><path d="M18.5 2v4h-4M5.5 22v-4h4"/>') };
function oggiTabs() {
  const ats = Object.values(S.sync || {}).map(x => x && x.at).filter(Boolean).sort(), last = ats.length ? new Date(ats[ats.length - 1]) : null;
  const lastTxt = last ? 'Ultimo aggiornamento: ' + (last.toDateString() === new Date().toDateString() ? 'oggi alle ' : last.toLocaleDateString('it-IT') + ' alle ') + last.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : 'Scarica ora le prenotazioni dai calendari collegati.';
  return `<div class="qacts"><a class="card qact" data-act="new" title="Nuova prenotazione o chiusura">${TAB_ICO.new}<div><b>Nuova prenotazione</b><span class="mut">Diretta, oppure chiusura di date</span></div></a>` +
    `<a class="card qact${syncing ? ' busy' : ''}" data-act="sync" title="Scarica ora le prenotazioni da Booking e Airbnb">${TAB_ICO.sync}<div><b>${syncing ? 'Aggiornamento in corso…' : 'Sincronizza da Booking'}</b><span class="mut">${esc(lastTxt)}</span></div></a></div>`;
}
function vOggi(top, view) {
  top.innerHTML = '<h2>Oggi · ' + new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) + '</h2>';
  const t = todayStr(), t7 = addDays(t, 7);
  const L = S.bookings.filter(b => active(b) && b.source !== 'block');
  const row = (b, kind) => `<tr><td>${esc((unitOf(b.unitId) || {}).name)}</td><td><a href="#" data-edit="${b.id}">${esc(b.guest || srcLabel(b))}</a></td><td>${itDate(b.in)} → ${itDate(b.out)}</td><td>${esc(b.phone || '')}</td><td>` +
    (kind === 'in' ? `<button class="sm" data-tog="${b.id}:ci">${b.ciDone ? '✔ Check-in fatto' : 'Segna check-in'}</button>` : '') +
    (kind === 'out' ? `<button class="sm" data-tog="${b.id}:co">${b.coDone ? '✔ Check-out fatto' : 'Segna check-out'}</button> <button class="sm" data-tog="${b.id}:cl">${b.cleanDone ? '✔ Pulita' : 'Pulizia fatta'}</button>` : '') + '</td></tr>';
  const tbl = (arr, kind, empty) => arr.length ? `<table><tr><th>Alloggio</th><th>Ospite</th><th>Periodo</th><th>Telefono</th><th></th></tr>${arr.map(b => row(b, kind)).join('')}</table>` : `<p class="mut">${empty}</p>`;
  const clean = L.filter(b => b.out <= t && b.out >= addDays(t, -10) && !b.cleanDone);
  const when = d => { const n = nightsBetween(t, d); return (n === 0 ? 'Oggi' : n === 1 ? 'Domani' : 'Tra ' + n + ' giorni'); };
  const longD = d => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const nextCard = (title, key, empty) => {
    const arr = L.filter(b => b[key] >= t).sort((x, y) => x[key].localeCompare(y[key]) || (x.guest || '').localeCompare(y.guest || ''));
    if (!arr.length) return `<div class="card nxc"><h3>${title}</h3><p class="mut">${empty}</p></div>`;
    const d = arr[0][key], same = arr.filter(b => b[key] === d), later = arr.filter(b => b[key] > d).slice(0, 3);
    return `<div class="card nxc"><h3>${title}</h3><div class="nxw ${d === t ? 'now' : ''}">${when(d)}</div><div class="mut" style="margin-bottom:10px">${longD(d).replace(/^./, c => c.toUpperCase())}</div>
      ${same.map(b => { const n = nightsBetween(b.in, b.out); return `<div class="nxb"><div><a href="#" data-edit="${b.id}"><b>${esc(b.guest || srcLabel(b))}</b></a> · ${esc((unitOf(b.unitId) || {}).name)}</div><div class="mut">${itDate(b.in)} → ${itDate(b.out)} · ${n} nott${n === 1 ? 'e' : 'i'}${b.phone ? ' · ' + esc(b.phone) : ''}</div>${d === t ? (key === 'in' ? `<div style="margin-top:6px"><button class="sm" data-tog="${b.id}:ci">${b.ciDone ? '✔ Check-in fatto' : 'Segna check-in'}</button></div>` : `<div style="margin-top:6px"><button class="sm" data-tog="${b.id}:co">${b.coDone ? '✔ Check-out fatto' : 'Segna check-out'}</button> <button class="sm" data-tog="${b.id}:cl">${b.cleanDone ? '✔ Pulita' : 'Pulizia fatta'}</button></div>`) : ''}</div>`; }).join('')}
      ${later.length ? `<div class="mut" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">Poi: ${later.map(b => `<a href="#" data-edit="${b.id}">${esc(b.guest || srcLabel(b))}</a> (${itDate(b[key]).slice(0, 5)})`).join(' · ')}</div>` : ''}</div>`;
  };
  view.innerHTML = oggiTabs() + banners() + kpiOggi() +
    `<div class="grid g2">${nextCard('Prossimo arrivo', 'in', 'Nessun arrivo in programma.')}${nextCard('Prossima partenza', 'out', 'Nessuna partenza in programma.')}</div>
    <div class="card"><h3>Pulizie da fare (partenze recenti non ancora pulite)</h3>${tbl(clean, 'out', 'Nessuna pulizia in sospeso.')}</div>
    <div class="card"><h3>Collegamenti utili</h3>${(() => { const due = linkDue(), dueIds = new Set(due.map(x => x.id)), L = (S.settings.links || []).map(x => ({ id: x.id, n: String(x.name || '').trim(), u: linkUrl(x.url) })).filter(x => x.n && x.u); const alert = due.map(x => `<div class="warn" style="margin-bottom:8px">⏰ <b>${esc(x.name)}</b>: promemoria del ${esc(x.when)}. <button class="sm" data-act="linkdone" data-id="${esc(x.id)}" style="margin-left:8px">Segna come fatto</button></div>`).join(''); return L.length ? `${alert}<div class="row">${L.map(x => `<a class="btnlink${dueIds.has(x.id) ? ' due' : ''}" href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.n)} ↗</a>`).join('')}</div><p class="mut" style="margin:10px 0 0">I collegamenti si cambiano in Impostazioni → Collegamenti.</p>` : alert + '<p class="mut" style="margin:0">Nessun collegamento impostato. Puoi aggiungerli in Impostazioni → Collegamenti.</p>'; })()}</div>`;
}


const SRCCOL = { direct: '#10b981', whatsapp: '#0e9f5f', ical: '#3b82f6', booking: '#3b82f6', block: '#5b6677' };
function selHint() {
  return UI.sel ? `<div class="warn" id="selhint">Arrivo scelto: <b>${itDate(UI.sel.day)}</b> (${esc((unitOf(UI.sel.unit) || {}).name)}). Clicca ora il giorno di <b>partenza</b>. <span id="selinfo" style="margin-left:8px;font-weight:600"></span> <button class="sm" data-selcancel style="margin-left:10px">Annulla</button></div>` : '';
}
function calMese(view, conf, t) {
  const [Y, M] = UI.month.split('-').map(Number), days = new Date(Y, M, 0).getDate(), lead = (new Date(Y, M - 1, 1).getDay() + 6) % 7;
  const col = b => conf.has(b.id) ? '#ef4444' : (isOta2(b) ? calColor(b) : (SRCCOL[b.source] || '#10b981'));
  const cards = S.units.filter(u => u.active).map(u => {
    let cells = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map(x => `<div class="mh">${x}</div>`).join('');
    for (let i = 0; i < lead; i++) cells += '<div class="mc off"></div>';
    for (let d = 1; d <= days; d++) {
      const day = `${UI.month}-${p2(d)}`, dow = (lead + d - 1) % 7;
      const bs = S.bookings.filter(b => b.unitId === u.id && active(b));
      const full = bs.find(b => b.in < day && b.out > day), arr = bs.find(b => b.in === day), dep = bs.find(b => b.out === day);
      let bg = '', label = '', tip = '';
      if (full) bg = col(full); else if (arr || dep) bg = `linear-gradient(135deg, ${dep ? col(dep) : 'transparent'} 0 48.5%, rgba(8,14,28,.95) 48.5% 51.5%, ${arr ? col(arr) : 'transparent'} 51.5% 100%)`;
      const main = full || arr;
      if (main) { const nm = main.guest || srcLabel(main); if (main.in === day || d === 1 || dow === 0) label = nm; tip = `${nm} · ${itDate(main.in)} → ${itDate(main.out)}`; }
      const startable = !full && !arr, isSel = UI.sel && UI.sel.unit === u.id && UI.sel.day === day;
      cells += `<div class="mc c ${dow >= 5 ? 'we' : ''} ${day === t ? 'today' : ''} ${main ? 'occ' : ''} ${isSel ? 'selstart' : ''}" data-mc="${u.id}|${day}|${main ? main.id : ''}|${startable ? 1 : 0}" data-u="${u.id}" data-d="${day}" title="${esc(tip || (UI.sel ? 'Clicca per scegliere la partenza' : 'Clicca per scegliere l\'arrivo'))}" style="${bg && !isSel ? 'background:' + bg : ''}"><span class="dn">${d}</span><span class="nm">${esc(label)}</span></div>`;
    }
    return `<div class="card mcard"><h3>${esc(u.name)}</h3><div class="mgrid">${cells}</div></div>`;
  }).join('');
  const hint = selHint();
  view.innerHTML = hint + banners() + `<p class="leg"><span class="s-direct">Diretta</span><span class="s-ical">Booking</span>${calLegend()}<span class="s-block">Chiusura</span><span class="s-conf">Conflitto</span></p><div class="mwrap">${cards}</div><p class="mut">Per creare una prenotazione clicca prima il giorno di <b>arrivo</b> e poi il giorno di <b>partenza</b>: si apre subito la scheda con le date già impostate. Su un giorno occupato il clic apre la prenotazione. Le celle divise in due mostrano partenza e arrivo nello stesso giorno. Esc annulla la scelta.</p>`;
}
function vCalendario(top, view) {
  const [Y, M] = UI.month.split('-').map(Number);
  const days = new Date(Y, M, 0).getDate();
  const prev = fd(Date.UTC(Y, M - 2, 1)).slice(0, 7), next = fd(Date.UTC(Y, M, 1)).slice(0, 7);
  top.innerHTML = `<h2>Calendario</h2><button data-month="${prev}">«</button><b style="min-width:130px;text-align:center">${MESI[M - 1]} ${Y}</b><button data-month="${next}">»</button><button data-month="${todayStr().slice(0, 7)}">Oggi</button><span class="seg"><button data-calview="linea" class="${S.settings.calView !== 'mese' ? 'on' : ''}">Linea</button><button data-calview="mese" class="${S.settings.calView === 'mese' ? 'on' : ''}">Mese</button></span>`;
  const first = `${UI.month}-01`, end = addDays(`${UI.month}-${p2(days)}`, 1), conf = conflictIds(), t = todayStr();
  if (S.settings.calView === 'mese') return calMese(view, conf, t);
  let h = '<table class="cal"><tr><th class="n">Appartamento</th>';
  for (let d = 1; d <= days; d++) { const w = new Date(Y, M - 1, d).getDay(); h += `<th class="${w === 0 || w === 6 ? 'we' : ''}">${d}<br>${'DLMMGVS'[w]}</th>`; }
  h += '</tr>';
  const lastDay = `${UI.month}-${p2(days)}`;
  for (const u of S.units.filter(x => x.active)) {
    h += `<tr><td class="n">${esc(u.name)}<small class="tl">${esc(tipoOf(u))}</small></td>`;
    const ub = S.bookings.filter(b => b.unitId === u.id && active(b) && b.out > first && b.in <= lastDay);
    for (let d = 1; d <= days; d++) {
      const day = `${UI.month}-${p2(d)}`, w = new Date(Y, M - 1, d).getDay();
      const inside = ub.find(b => b.in < day && b.out > day);
      const starting = ub.filter(b => b.in === day || (d === 1 && b.in < first));
      let cls = (w === 0 || w === 6 ? 'we ' : '') + (day === t ? 'today ' : '');
      const bars = starting.map(b => {
        const sPos = b.in >= first ? d - 1 + 0.5 : 0, ePos = b.out <= lastDay ? (Number(b.out.slice(8, 10)) - 1) + 0.5 : days;
        const left = (sPos - (d - 1)) * 100, width = (ePos - sPos) * 100;
        const over = ub.some(o => o !== b && o.in < b.out && o.out > b.in);
        const cl = 'bar s-' + (isOta2(b) ? 'ical' : b.source) + (b.status === 'option' ? ' s-option' : '') + (over || conf.has(b.id) ? ' s-conf' : '') + (b.in >= first ? ' st' : '') + (b.out <= lastDay ? ' en' : '');
        const nm = b.guest || srcLabel(b), n = nightsBetween(b.in, b.out);
        return `<div class="${cl}" data-edit="${b.id}" title="${esc(nm + ' · ' + itDate(b.in) + ' → ' + itDate(b.out) + ' · ' + n + ' nott' + (n === 1 ? 'e' : 'i'))}" style="left:${left}%;width:${width}%${isOta2(b) && !conf.has(b.id) ? ';background:' + calColor(b) + '!important' : ''}"><span>${esc(nm)}</span></div>`;
      }).join('');
      const mainId = inside ? inside.id : ((starting.find(b => b.in === day) || {}).id || ''), startable = !inside && !starting.some(b => b.in === day);
      if (UI.sel && UI.sel.unit === u.id && UI.sel.day === day) cls += 'selstart ';
      const at = ` data-mc="${u.id}|${day}|${mainId}|${startable ? 1 : 0}" data-u="${u.id}" data-d="${day}"`;
      if (inside) h += `<td class="${cls}occ"${at}${starting.length ? ' style="position:relative"' : ''}>${bars}</td>`;
      else h += `<td class="${cls}c"${at} title="${UI.sel ? 'Clicca per scegliere la partenza' : 'Clicca per scegliere l\'arrivo'}" style="position:relative">${bars}</td>`;
    }
    h += '</tr>';
  }
  h += '</table>';
  view.innerHTML = selHint() + banners() + `<p class="leg"><span class="s-direct">Diretta</span><span class="s-ical">Booking</span>${calLegend()}<span class="s-block">Chiusura</span><span class="s-conf">Conflitto</span></p>` + h +
    '<p class="mut">Ogni barra è una prenotazione: inizia a metà del giorno di arrivo e finisce a metà del giorno di partenza, così vedi subito i cambi nello stesso giorno. Per creare una prenotazione clicca il giorno di arrivo e poi quello di partenza: si apre la scheda con le date già impostate. Clic su una barra = apri/modifica. Esc annulla la scelta.</p>';
}

function vPrenotazioni(top, view) {
  top.innerHTML = `<h2>Prenotazioni</h2><input id="q" placeholder="Cerca ospite, telefono, note…" value="${esc(UI.q)}" style="width:260px"><button data-list="future" class="${UI.list === 'future' ? 'pri' : ''}">Future</button><button data-list="past" class="${UI.list === 'past' ? 'pri' : ''}">Passate</button><button data-list="cancelled" class="${UI.list === 'cancelled' ? 'pri' : ''}">Annullate</button><select data-x="punit"><option value="">Tutti gli alloggi</option>${S.units.map(u => `<option value="${u.id}" ${UI.punit === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`;
  const t = todayStr(), q = UI.q.toLowerCase();
  let l = S.bookings.filter(b => UI.list === 'cancelled' ? b.status === 'cancelled' : b.status !== 'cancelled' && (UI.list === 'past' ? b.out < t : b.out >= t));
  if (UI.punit) l = l.filter(b => b.unitId === UI.punit);
  if (q) l = l.filter(b => [b.guest, b.phone, b.email, b.notes].join(' ').toLowerCase().includes(q));
  l.sort((a, b) => UI.list === 'past' ? b.in.localeCompare(a.in) : a.in.localeCompare(b.in));
  view.innerHTML = banners() + `<table><tr><th>Alloggio</th><th>Arrivo</th><th>Partenza</th><th>Notti</th><th>Ospite</th><th>Origine</th><th>Stato</th><th>Totale</th><th>Acconto</th></tr>` +
    (l.map(b => `<tr><td>${esc((unitOf(b.unitId) || {}).name)}</td><td>${itDate(b.in)}</td><td>${itDate(b.out)}</td><td>${nightsBetween(b.in, b.out)}</td><td><a href="#" data-edit="${b.id}">${esc(b.guest || '—')}</a><br><span class="mut">${esc(b.phone || '')}</span></td><td>${srcLabel(b)}</td><td>${{ confirmed: 'Confermata', option: 'Opzione', cancelled: 'Annullata' }[b.status]}</td><td>${eur(b.total)}</td><td>${b.deposit != null && b.deposit !== '' ? eur(b.deposit) + (b.depositPaid ? ' ✔' : ' (da ricevere)') : '—'}</td></tr>`).join('') || '<tr><td colspan="9" class="mut">Nessuna prenotazione.</td></tr>') + '</table>';
}

function monthBookings(ym) { return S.bookings.filter(b => active(b) && (b.source === 'direct' || b.source === 'whatsapp') && b.in.slice(0, 7) === ym); }

/* --- appartamenti / impostazioni: campi legati con data-path --- */
const BUILTIN_TPL = [['completa', 'Conferma prenotazione'], ['indicazioni', 'Indicazioni di arrivo'], ['saldo', 'Promemoria saldo'], ['saluto', 'Saluto finale']];
/* elenco dei messaggi: quelli di base più quelli creati da te; si possono anche eliminare */
/* dove si invia un messaggio: per aggiungerne uno basta una riga qui */
const ICO = d => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const CHANNELS = [
  ['whatsapp', 'WhatsApp', ICO('<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/>')],
  ['telegram', 'Telegram', ICO('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/>')],
  ['email', 'Email', ICO('<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M22 6 12 13 2 6"/>')]
];
function tplKeys() {
  const st = S.settings; if (!Array.isArray(st.tplOrder)) st.tplOrder = BUILTIN_TPL.map(x => x[0]).concat(Object.keys(st.tpl || {}).filter(k => !BUILTIN_TPL.some(x => x[0] === k)));
  return st.tplOrder.filter(k => k in (st.tpl || {})).map(k => [k, (BUILTIN_TPL.find(x => x[0] === k) || [0, 'Nuovo messaggio'])[1]]);
}
const tplName = k => String(((S.settings.tplNames || {})[k]) || '').trim() || (BUILTIN_TPL.find(x => x[0] === k) || [0, 'Nuovo messaggio'])[1];
function newLink(name, url) { return { id: 'l' + uid(), name: name || '', url: url || '', rem: { on: false, date: '', time: '09:00', repeat: '' } }; }
function defaultLinks() { return [newLink('Alloggiati Web', 'https://alloggiatiweb.poliziadistato.it/PortaleAlloggiati/'), newLink('Portale delle Questure', 'https://questure.poliziadistato.it/'), newLink('Tassa di soggiorno', '')]; }
function linkUrl(u) { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return /^https?:\/\/[^\s]+\.[^\s]+/i.test(u) ? u : ''; }
function getPath(o, p) { return p.split('.').reduce((x, k) => x == null ? x : x[k], o); }
function setPath(o, p, v) { const k = p.split('.'); const last = k.pop(); const t = k.reduce((x, y) => x[y], o); t[last] = v; }
const inp = (path, label, type = 'text', extra = '') => `<label class="f"><span>${label}</span><input type="${type}" data-path="${path}" value="${esc(getPath(S, path))}" ${extra} style="width:100%"></label>`;
const area = (path, label, rows = 3, ph = '') => `<label class="f"><span>${label}</span><textarea rows="${rows}" data-path="${path}" placeholder="${esc(ph)}">${esc(getPath(S, path))}</textarea></label>`;

function feedRow(u, i, j) {
  const f = feedsOf(u)[j], st = S.sync[f.key], P = `units.${i}.cals.${j}.`;
  const help = f.ch === 'booking' ? 'Su Booking: Calendario → Sincronizza calendari → Esporta calendario → copia l\'indirizzo.' : f.ch === 'airbnb' ? 'Su Airbnb: Calendario → Disponibilità → Sincronizza calendari → Esporta calendario → copia il link. I nomi dei menu possono variare.' : 'Nella piattaforma cerca "Esporta calendario" o "Sincronizza calendario (iCal)" e copia l\'indirizzo che finisce spesso con .ics.';
  const custom = f.base ? '' : `<div class="feedrow" style="margin-bottom:8px"><div style="flex:1">${inp(P + 'name', 'Nome della piattaforma', 'text', 'placeholder="es. Vrbo, Holidu…"')}</div><label class="feedon" title="Colore nel calendario">Colore <input type="color" data-path="${P}color" value="${esc(f.color)}" style="width:34px;height:26px;padding:0;border:0;background:none"></label><button class="sm dng" data-act="delcal" data-unit="${i}" data-j="${j}" title="Elimina questo calendario">Elimina</button></div>`;
  const ph = f.ch === 'booking' ? 'https://admin.booking.com/hotel/hoteladmin/ical.html?t=…' : f.ch === 'airbnb' ? 'https://www.airbnb.it/calendar/ical/….ics?s=…' : 'https://…';
  return `${custom}<div class="feedrow"><div style="flex:1">${inp(P + 'url', f.base ? 'Indirizzo iCal di ' + f.name : 'Indirizzo iCal', 'text', `placeholder="${ph}"`)}</div>
    <label class="feedon" title="Se disattivato il programma non legge questo calendario"><input type="checkbox" data-path="${P}on" ${f.on ? 'checked' : ''}> Attiva</label></div>
    <div class="mut" style="margin:-4px 0 14px">${st ? 'Ultima lettura: ' + new Date(st.at).toLocaleString('it-IT') + ' — ' + esc(st.msg) : 'Mai sincronizzato'}. ${help}</div>`;
}
function vAppartamenti(top, view) {
  top.innerHTML = '<h2>Alloggi</h2><button data-act="savenow" title="Le modifiche si salvano anche da sole mentre scrivi">Salva</button><button class="pri" data-act="addunit">+ Aggiungi alloggio</button>';
  if (UI.aunit == null || !S.units[UI.aunit]) UI.aunit = 0;
  const i = UI.aunit, u = S.units[i], st = S.sync[u.id];
  const list = S.units.map((x, k) => { const s = S.sync[x.id]; return `<a class="alj ${k === i ? 'on' : ''} ${x.active ? '' : 'off'}" data-asel="${k}"><b>${esc(x.name)}</b><span class="albot"><span class="altipo">${esc(tipoOf(x))}</span><small>${!x.active ? 'Non attivo' : !feedsOf(x).some(f => f.url) ? 'Calendari non collegati' : feedsOf(x).some(f => f.url && S.sync[f.key] && S.sync[f.key].err) ? 'Sincronizzazione con problemi' : feedsOf(x).some(f => f.url && S.sync[f.key]) ? feedsOf(x).filter(f => f.url).map(f => f.name).join(' + ') + ' collegato' : 'Mai sincronizzato'}${Number(x.price) ? ' · da ' + eur(x.price) + ' a notte' : ''}</small></span></a>`; }).join('');
  const sec = (h, c) => `<div class="card"><h3>${h}</h3>${c}</div>`;
  const body = sec(`Dati dell'appartamento <span class="tbadge">${esc(tipoOf(u))}</span>`, `<div class="grid g2">${inp(`units.${i}.name`, 'Nome (solo uso interno)')}<label class="f"><span>Tipologia</span><select data-path="units.${i}.tipo" style="width:100%">${TIPI.map(t => `<option ${t === (u.tipo || 'Appartamento') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>${u.tipo === 'Altro' ? `<div style="grid-column:1/-1">${inp(`units.${i}.tipoAltro`, 'Quale tipologia? (es. Chalet, Dammuso, Trullo…)')}</div>` : ''}${inp(`units.${i}.matr`, 'Letti matrimoniali', 'number', 'min="0" max="20"')}${inp(`units.${i}.sing`, 'Letti singoli', 'number', 'min="0" max="20"')}${inp(`units.${i}.cin`, 'CIN')}${inp(`units.${i}.cir`, 'CIR')}</div>
      <label style="display:flex;gap:10px;align-items:center;cursor:pointer;margin-top:4px"><input type="checkbox" data-path="units.${i}.active" ${u.active ? 'checked' : ''} style="width:18px;height:18px"> Attivo (compare nel calendario)</label>
      <p style="margin:16px 0 0"><button class="sm dng" data-act="delunit" data-unit="${i}">Elimina alloggio</button></p>`) + sec('Sincronizzazione calendari con altre piattaforme', `<p class="mut" style="margin-top:0">Incolla l'indirizzo del calendario (iCal) di ogni piattaforma: il programma legge da solo le prenotazioni e le mostra nel calendario. Con "Attiva" scegli se leggerlo o no.</p>${feedsOf(u).map((f, j) => feedRow(u, i, j)).join('')}<p style="margin:4px 0 0"><button class="sm" data-act="addcal" data-unit="${i}">+ Aggiungi calendario</button></p>`) + sec('Prezzi', `<div class="mut" style="margin-bottom:10px">Prezzo a notte per l'alloggio intero, con le persone incluse; per ogni persona in più si aggiunge l'extra. Fuori dai periodi vale il prezzo base; se due periodi si sovrappongono vale quello più in alto.</div>
      <div class="grid g3">${inp(`units.${i}.price`, 'Prezzo base a notte (€)', 'number', 'step="0.01" min="0"')}${inp(`units.${i}.incl`, 'Persone incluse', 'number', 'min="1"')}${inp(`units.${i}.extra`, 'Extra per persona in più (€)', 'number', 'step="0.01" min="0"')}</div>
      <table class="lst"><tr><th>Dal</th><th>Al (compreso)</th><th>Prezzo €</th><th>Extra €</th><th></th></tr>${(u.listino || []).map((r, j) => `<tr><td><input type="date" data-path="units.${i}.listino.${j}.da" value="${esc(r.da)}"></td><td><input type="date" data-path="units.${i}.listino.${j}.a" value="${esc(r.a)}" ${validDate(r.da) ? `min="${r.da}"` : ''}></td><td><input type="number" step="0.01" min="0" data-path="units.${i}.listino.${j}.price" value="${esc(r.price)}"></td><td><input type="number" step="0.01" min="0" placeholder="base" data-path="units.${i}.listino.${j}.extra" value="${esc(r.extra)}"></td><td><button class="sm dng" data-lst="del:${i}:${j}" title="Elimina periodo">×</button></td></tr>`).join('') || '<tr><td colspan="5" class="mut">Nessun periodo: vale sempre il prezzo base.</td></tr>'}</table>
      <p style="margin:8px 0 0"><button class="sm" data-lst="add:${i}">+ Aggiungi periodo</button> <button class="sm" data-lst="sort:${i}">Ordina per data</button></p>`) + sec('Testi e foto per i preventivi', `${area(`units.${i}.description`, 'Descrizione per i preventivi', 5)}${area(`units.${i}.videos`, 'Link video/foto (una per riga: titolo|https://…)', 3, 'Tour video|https://youtu.be/…')}
      <div class="photos">${(u.photos || []).map((p, k) => `<div><img src="${p}"><button class="sm dng" data-delphoto="${i}:${k}">×</button></div>`).join('')}</div>
      <p style="margin:8px 0 0"><button class="sm" data-addphoto="${i}">+ Aggiungi foto (max 4)</button></p>`);
  view.innerHTML = `<div class="alsplit"><div class="alside"><div class="card" style="padding:8px">${list}</div></div>
    <div class="stack">${body}</div></div>`;
}

function vImpostazioni(top, view) {
  top.innerHTML = '<h2>Impostazioni</h2><button data-act="savenow" title="Le modifiche si salvano anche da sole mentre scrivi">Salva</button>';
  const s = S.settings, B = 'settings.brand.';
  const us = { idle: '', checking: 'Controllo in corso…', none: 'Hai già l\'ultima versione.', dev: 'Controllo disponibile solo nel programma installato.', error: 'Impossibile controllare ora: ' + (UPD.m || ''), available: 'Nuova versione ' + UPD.v + ' disponibile.', progress: 'Scaricamento… ' + UPD.pct + '%', ready: 'Aggiornamento pronto.' }[UPD.s] || '';
  const upd = `<div class="card"><h3>Aggiornamenti</h3><div class="row"><span>Versione installata: <b>${esc(APPVER)}</b></span><button data-upd="check">Controlla aggiornamenti</button>${UPD.s === 'available' ? '<button class="pri" data-upd="download">Aggiorna ora</button>' : ''}${UPD.s === 'ready' ? '<button class="pri" data-upd="install">Riavvia e installa</button>' : ''}</div><div class="mut" style="margin-top:6px">${esc(us)}</div>${UPD.notes && ['available', 'progress', 'ready'].includes(UPD.s) ? `<div class="mut" style="white-space:pre-line;margin-top:8px">${esc(UPD.notes)}</div>` : ''}</div>`;
  const bkp = `<div class="card" id="bkcard"><h3>Backup dei dati</h3><p class="mut" style="margin-top:0">Ad ogni salvataggio il programma copia i dati in questa cartella (un file al giorno, ultimi 60 giorni). Di base è la cartella <b>Documenti</b> del PC; per maggiore sicurezza puoi spostarla su OneDrive o su un disco esterno: se il PC si rompe, i dati sono al sicuro.</p>
    <input readonly value="${esc(s.backupDir || 'Nessuna cartella')}" style="width:100%;margin-bottom:8px"><div class="row"><button data-act="backupdir">Cambia cartella…</button><button data-act="backupdefault" title="Torna alla cartella Documenti">Usa Documenti</button><button data-act="exportall">Esporta copia ora…</button><button data-act="importall" class="dng">Ripristina da file…</button></div></div>`;
  const att = `<div class="card"><h3>Dati dell'attività <span class="mut" style="text-transform:none;letter-spacing:0">(compaiono nei preventivi)</span></h3><div class="grid g2">${inp(B + 'name', 'Nome')}${inp(B + 'phone', 'Telefono / WhatsApp')}${inp(B + 'email', 'Email')}${inp(B + 'site', 'Sito')}</div>${inp(B + 'address', 'Indirizzo')}
    <div class="row" style="margin:10px 0"><div>${s.brand.logo ? `<img src="${s.brand.logo}" style="height:50px">` : '<span class="mut">Nessun logo</span>'}</div><button data-act="logo">Scegli logo…</button>${s.brand.logo ? '<button class="dng" data-act="dellogo">Rimuovi</button>' : ''}</div>
    <div class="row"><button class="dng" data-act="resetbrand">Azzera dati dell'attività</button><span class="mut">Svuota nome, contatti, logo, testi e link dei preventivi.</span></div></div>`;
  const prev = `<div class="card"><h3>Preventivi e prenotazioni</h3><div class="grid g3">${inp('settings.depositPct', 'Acconto predefinito (%)', 'number', 'min="0" max="100"')}</div>
    ${area('settings.inclusi', 'Servizi inclusi (testo nei preventivi)', 3)}${area('settings.condizioni', 'Condizioni / regole (testo nei preventivi)', 4, 'Es. cauzione, tassa di soggiorno, orari di arrivo e partenza, politica di cancellazione…')}${area('settings.videos', 'Link video generali (una per riga: titolo|https://…)', 3, 'Canale YouTube|https://…')}</div>`;
  const lks = `<div class="card"><h3>Collegamenti utili</h3><div class="row" style="margin-bottom:10px"><button class="pri sm" type="button" data-act="linkadd">+ Nuovo collegamento</button></div><p class="mut" style="margin-top:0">Compaiono come pulsanti nel Riepilogo. Scrivi il nome e l'indirizzo del sito (Alloggiati Web, tassa di soggiorno del tuo Comune, commercialista…). Per ognuno puoi attivare un <b>promemoria</b> con data e ora: quando arriva, il pulsante si evidenzia e compare una notifica finché non premi "Segna come fatto". Lascia vuoto l'indirizzo per avere solo il promemoria.</p>${(S.settings.links || []).map((x, i) => { const P = 'settings.links.' + i + '.'; return `<div class="card" style="margin:0 0 10px;padding:12px"><div class="grid g2" style="margin-bottom:6px">${inp(P + 'name', 'Nome del pulsante')}${inp(P + 'url', 'Indirizzo del sito', 'text', 'placeholder="https://…"')}</div><div class="row" style="align-items:flex-end;gap:12px"><label class="feedon" title="Attiva o disattiva il promemoria"><input type="checkbox" data-path="${P}rem.on" ${x.rem && x.rem.on ? 'checked' : ''}> Promemoria</label><div style="min-width:150px">${inp(P + 'rem.date', 'Data', 'date')}</div><div style="min-width:110px">${inp(P + 'rem.time', 'Ora', 'time')}</div><label class="f" style="min-width:150px"><span>Ripeti</span><select data-path="${P}rem.repeat" style="width:100%"><option value="" ${!(x.rem && x.rem.repeat) ? 'selected' : ''}>Una volta</option><option value="month" ${x.rem && x.rem.repeat === 'month' ? 'selected' : ''}>Ogni mese</option></select></label><button type="button" class="sm dng" data-act="linkdel" data-i="${i}" style="margin-left:auto">Elimina</button></div></div>`; }).join('') || '<p class="mut">Nessun collegamento. Premi "+ Nuovo collegamento".</p>'}<div class="row"><button data-act="resetlinks">Ripristina i collegamenti iniziali</button></div></div>`;
  const WTOK = [['nome', 'Nome (solo il primo)'], ['nomecompleto', 'Nome e cognome'], ['alloggio', 'Nome alloggio'], ['arrivo', 'Arrivo 29/08/2026'], ['arrivo_lungo', 'Arrivo 29 agosto 2026'], ['partenza', 'Partenza 31/08/2026'], ['partenza_lunga', 'Partenza 31 agosto 2026'], ['notti', 'Numero notti'], ['ospiti', 'Numero ospiti'], ['totale', 'Totale'], ['acconto', 'Acconto'], ['saldo', 'Saldo'], ['contatti', 'Contatti'], ['attivita', 'Nome attività']];
  const msg = `<div class="card"><h3>Messaggi</h3><div class="row" style="align-items:center"><button class="pri sm" type="button" data-wa="add">+ Nuovo messaggio</button><span class="mut">Lo stesso messaggio si invia da WhatsApp, Telegram o email: il canale si sceglie al momento, dalla scheda della prenotazione. Clicca un segnaposto per inserirlo dove si trova il cursore: si riempie dalla prenotazione.</span></div></div>` +
    tplKeys().map(([k, l]) => `<div class="card" data-wk="${k}"><h3>${esc(tplName(k))}</h3><label class="f"><span>Titolo del messaggio</span><input type="text" data-path="settings.tplNames.${k}" value="${esc((S.settings.tplNames || {})[k] || '')}" placeholder="${esc(l)}" style="width:100%"></label><label class="f"><span>Oggetto (quando lo invii per email)</span><input type="text" data-path="settings.tplSubj.${k}" value="${esc((S.settings.tplSubj || {})[k] || '')}" placeholder="es. Conferma della prenotazione" style="width:100%"></label><label class="f"><span>Testo</span><textarea rows="${k === 'completa' ? 16 : 7}" data-path="settings.tpl.${k}" style="width:100%">${esc(getPath(S, 'settings.tpl.' + k))}</textarea></label>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">${WTOK.map(([t, d]) => `<button type="button" class="sm" data-wa="tok" data-k="${t}" title="${esc(d)}">{${t}}</button>`).join('')}</div>
      <div class="row"><button type="button" class="sm" data-wa="prev">Mostra un esempio</button>${DEFAULT_TPL[k] ? '<button type="button" class="sm" data-wa="reset" title="Rimette il testo di esempio del programma">Ripristina il testo di esempio</button>' : ''}<button type="button" class="sm dng" data-wa="del">Elimina questo messaggio</button></div>
      <div class="mut" data-wa-pv style="white-space:pre-wrap;margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:10px" hidden></div></div>`).join('');
  const R = S.settings.rcp, chk = (k, l) => `<label class="feedon"><input type="checkbox" data-path="settings.rcp.${k}" ${R[k] ? 'checked' : ''}> ${l}</label>`;
  const rcp = `<div class="card"><h3>Ricevute</h3><p class="mut" style="margin-top:0">Personalizza il documento che rilasci all'ospite: titoli, diciture e cosa mostrare. Le modifiche valgono per le ricevute che crei o riapri da ora.</p>
    <div class="grid g3">${inp('settings.rcp.title', 'Titolo del documento')}${inp('settings.rcp.numLabel', 'Dicitura del numero')}${inp('settings.rcp.fromLabel', 'Dicitura «ricevuto da»')}</div>
    <div class="grid g3">${inp('settings.rcp.descLabel', 'Intestazione colonna descrizione')}${inp('settings.rcp.amountLabel', 'Intestazione colonna importo')}<span></span></div>
    ${area('settings.rcp.footer', 'Nota in fondo (vuota = nessuna nota)', 3)}
    <div class="row" style="gap:18px;margin:8px 0">${chk('showStay', 'Mostra alloggio e periodo')}${chk('showCir', 'Mostra CIR / CIN')}${chk('showContacts', 'Mostra i contatti')}</div>
    <div class="row"><button type="button" class="sm" data-act="rcprev">Mostra un esempio</button></div></div>
    <div class="card"><h3>Causali</h3><p class="mut" style="margin-top:0">Le voci tra cui scegli quando crei una ricevuta (la prima è quella proposta). Puoi anche scrivere una causale diversa al momento.</p>
    <div class="row" style="margin-bottom:10px"><button type="button" class="pri sm" data-act="rcadd">+ Nuova causale</button></div>
    ${R.causali.map((c, i) => `<div class="row" style="margin-bottom:8px;align-items:center"><div style="flex:1"><input type="text" data-path="settings.rcp.causali.${i}.t" value="${esc(c.t)}" style="width:100%"></div><button type="button" class="sm dng" data-act="rcdel" data-i="${i}">Elimina</button></div>`).join('')}</div>`;
  const NL = navList(), menu = `<div class="card"><h3>Menu</h3><p class="mut" style="margin-top:0">Scegli l'ordine delle voci del menu a sinistra: usa le frecce per spostarle.</p>
    ${NL.map(([k, l], i) => `<div class="row" style="margin-bottom:6px;align-items:center"><span style="display:inline-flex;width:22px;color:var(--acc)">${NAV_ICON[k] || ''}</span><b style="flex:1">${esc(l)}</b><button type="button" class="sm" data-act="navmv" data-k="${k}" data-d="-1" ${i === 0 ? 'disabled' : ''} title="Sposta su">▲</button><button type="button" class="sm" data-act="navmv" data-k="${k}" data-d="1" ${i === NL.length - 1 ? 'disabled' : ''} title="Sposta giù">▼</button></div>`).join('')}
    <div class="row" style="margin-top:10px"><button type="button" class="sm" data-act="navreset">Ripristina l'ordine iniziale</button></div></div>`;
  const syn = syncCard() + syProt();
  const SEC = [['att', 'Dati dell\'attività', 'Nome, contatti, logo', att], ['msg', 'Messaggi', 'WhatsApp, Telegram, email', msg], ['ctr', 'Contratti', 'Modelli di contratto', ctrEditorHtml()], ['nav', 'Menu', 'Ordine delle voci', menu], ['rcp', 'Ricevute', 'Diciture e causali', rcp], ['lnk', 'Collegamenti', 'Alloggiati, Questura, tassa di soggiorno', lks], ['bkp', 'Backup dei dati', s.backupDir ? 'Attivo' : 'Non ancora attivo', bkp], ['syn', 'Sincronizzazione', syCfg() ? (SYNC.st === 'err' ? 'Attiva · problema' : SYNC.st === 'none' ? 'Attiva · in attesa degli altri PC' : 'Attiva · stessa rete Wi-Fi') : 'Più PC · facoltativa', syn], ['upd', 'Aggiornamenti', 'Versione ' + APPVER, upd]];
  if (!SEC.some(x => x[0] === UI.setsec)) UI.setsec = 'att';
  const cur = SEC.find(x => x[0] === UI.setsec);
  view.innerHTML = `<div class="alsplit"><div class="alside">${SEC.map(x => `<a class="alj ${x[0] === UI.setsec ? 'on' : ''}" data-ssel="${x[0]}"><b>${x[1]}</b><small>${esc(x[2])}</small></a>`).join('')}</div><div class="stack">${cur[3]}</div></div>`;
}

/* ---------- preventivi ---------- */
function newQuote() {
  const u = S.units.find(x => x.active) || S.units[0];
  return { id: uid(), created: todayStr(), unitId: u.id, in: '', out: '', guest: '', phone: '', guests: 2, adj: 0, adjLabel: 'Sconto', total: '', deposit: '', validDays: 7, note: '' };
}
function quoteTotals(q) {
  const u = unitOf(q.unitId); if (!u || !validDate(q.in) || !validDate(q.out) || q.out <= q.in) return { base: 0, total: 0, deposit: 0, ok: false };
  const base = priceFor(u, q.in, q.out, q.guests), auto = base + (Number(q.adj) || 0);
  const total = q.total !== '' && q.total != null ? Number(q.total) : auto;
  const deposit = q.deposit !== '' && q.deposit != null ? Number(q.deposit) : Math.round(total * (S.settings.depositPct || 0)) / 100;
  return { base, auto, total, deposit, ok: true };
}
function linesOf(txt) { return (txt || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf('|'); return i > 0 ? { t: l.slice(0, i).trim(), u: l.slice(i + 1).trim() } : { t: l, u: l }; }).filter(x => /^https?:\/\//i.test(x.u)); }
function quoteHtml(q) {
  const u = unitOf(q.unitId) || {}, B = S.settings.brand, T = quoteTotals(q);
  const n = q.in && q.out ? nightsBetween(q.in, q.out) : 0;
  const vids = linesOf(u.videos).concat(linesOf(S.settings.videos));
  const valid = q.validDays ? itDate(addDays(q.created || todayStr(), Number(q.validDays))) : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font:13px/1.5 "Segoe UI",Arial,sans-serif;color:#1b2a33;margin:0;padding:28px 34px}
  .hd{display:flex;align-items:center;gap:16px;border-bottom:3px solid #0e3b4f;padding-bottom:12px;margin-bottom:18px}.hd img{height:56px}
  h1{font:600 22px Georgia,serif;color:#0e3b4f;margin:0}h2{font:600 15px Georgia,serif;color:#0e3b4f;margin:18px 0 6px}
  .mut{color:#667985}table{border-collapse:collapse;width:100%}td,th{padding:6px 8px;border-bottom:1px solid #dde5ea;text-align:left}th{background:#eef3f6;font-size:12px}
  .r{text-align:right}.tot td{font-weight:700;font-size:15px;border-top:2px solid #0e3b4f}.ph{display:flex;gap:8px;margin:8px 0}.ph img{height:110px;border-radius:6px}
  a{color:#14506b}.box{background:#f4f8fa;border-radius:8px;padding:10px 14px}
  </style></head><body>
  <div class="hd">${B.logo ? `<img src="${B.logo}">` : ''}<div><h1>${esc(B.name)}</h1><div class="mut">${esc(B.address)}${B.site ? ' · ' + esc(B.site) : ''}</div></div><div style="margin-left:auto;text-align:right"><b>PREVENTIVO</b><br><span class="mut">del ${itDate(q.created || todayStr())}</span></div></div>
  <div class="box"><b>${esc(q.guest || 'Gentile ospite')}</b>${q.phone ? ' · ' + esc(q.phone) : ''}<br>Soggiorno: <b>${q.in ? itDate(q.in) : '—'} → ${q.out ? itDate(q.out) : '—'}</b> (${n} nott${n === 1 ? 'e' : 'i'}) · ${esc(q.guests || '')} ospit${Number(q.guests) === 1 ? 'e' : 'i'}</div>
  <h2>Alloggio</h2><div><b>${esc(u.name || '')}</b>${u.cin ? ` <span class="mut">· CIN ${esc(u.cin)}</span>` : ''}</div>${lettiOf(u) ? `<div><span class="mut">Posti letto:</span> ${esc(lettiOf(u))}</div>` : ''}${u.description ? `<div>${esc(u.description).replace(/\n/g, '<br>')}</div>` : ''}
  ${(u.photos || []).length ? `<div class="ph">${u.photos.map(p => `<img src="${p}">`).join('')}</div>` : ''}
  ${S.settings.inclusi ? `<div class="mut" style="margin-top:6px"><b>Inclusi:</b> ${esc(S.settings.inclusi)}</div>` : ''}
  <h2>Prezzo</h2><table><tr><th>Descrizione</th><th class="r">Importo</th></tr>
  ${T.ok ? priceLines(u, q.in, q.out, q.guests).map(l => `<tr><td>${l.n} nott${l.n === 1 ? 'e' : 'i'} × ${eur(l.p)}</td><td class="r">${eur(l.n * l.p)}</td></tr>`).join('') : '<tr><td colspan="2" class="mut">Inserisci le date</td></tr>'}
  ${Number(q.adj) ? `<tr><td>${esc(q.adjLabel || 'Rettifica')}</td><td class="r">${eur(q.adj)}</td></tr>` : ''}
  <tr class="tot"><td>Totale soggiorno</td><td class="r">${eur(T.total)}</td></tr>
  <tr><td>Acconto per confermare</td><td class="r">${eur(T.deposit)}</td></tr><tr><td>Saldo all'arrivo</td><td class="r">${eur(Math.max(0, T.total - T.deposit))}</td></tr></table>
  ${valid ? `<p class="mut">Preventivo valido fino al ${valid}, salvo disponibilità.</p>` : ''}
  ${q.note ? `<p>${esc(q.note).replace(/\n/g, '<br>')}</p>` : ''}
  ${vids.length ? `<h2>Guarda l'alloggio</h2>${vids.map(v => `<div>▶ <a href="${esc(v.u)}">${esc(v.t)}</a> <span class="mut">${esc(v.u)}</span></div>`).join('')}` : ''}
  ${S.settings.condizioni ? `<h2>Condizioni</h2><div>${esc(S.settings.condizioni).replace(/\n/g, '<br>')}</div>` : ''}
  <h2>Contatti</h2><div>${esc(B.name)} · WhatsApp ${esc(B.phone)}${B.email ? ' · ' + esc(B.email) : ''}</div></body></html>`;
}
function legacyPaid(b) {
  const tot = Number(b.total) || 0, dep = Math.min(b.deposit === '' || b.deposit == null ? Math.round(tot * (S.settings.depositPct || 0)) / 100 : Number(b.deposit) || 0, tot);
  return (b.depositPaid && dep > 0 ? dep : 0) + (b.balancePaid ? Math.max(0, tot - (b.depositPaid ? dep : 0)) : 0);
}
function receiptHtml(r) {
  const u = unitOf(r.unitId) || {}, B = S.settings.brand || {}, R = Object.assign(defaultRcp(), S.settings.rcp || {}), b = r, paid = Number(r.amount) || 0;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font:13px/1.5 "Segoe UI",Arial,sans-serif;color:#1b2a33;margin:0;padding:28px 34px}
  .hd{display:flex;align-items:center;gap:16px;border-bottom:3px solid #0e3b4f;padding-bottom:12px;margin-bottom:18px}.hd img{height:56px}
  h1{font:600 22px Georgia,serif;color:#0e3b4f;margin:0}h2{font:600 15px Georgia,serif;color:#0e3b4f;margin:18px 0 6px}
  .mut{color:#667985}table{border-collapse:collapse;width:100%}td,th{padding:6px 8px;border-bottom:1px solid #dde5ea;text-align:left}th{background:#eef3f6;font-size:12px}
  .r{text-align:right}.tot td{font-weight:700;font-size:15px;border-top:2px solid #0e3b4f}.box{background:#f4f8fa;border-radius:8px;padding:10px 14px}
  </style></head><body>
  <div class="hd">${B.logo ? `<img src="${B.logo}">` : ''}<div><h1>${esc(B.name || '')}</h1><div class="mut">${esc(B.address || '')}${B.site ? ' · ' + esc(B.site) : ''}</div></div><div style="margin-left:auto;text-align:right"><b style="text-transform:uppercase">${esc(R.title)} ${esc(R.numLabel)} ${esc(r.no || '')}</b><br><span class="mut">del ${itDate(r.date || todayStr())}</span></div></div>
  <div class="box">${esc(R.fromLabel)} <b>${esc(b.guest || 'ospite')}</b></div>
  <table style="margin-top:16px"><tr><th>${esc(R.descLabel)}</th><th class="r">${esc(R.amountLabel)}</th></tr>
  <tr class="tot"><td>${esc(r.note || 'Pagamento soggiorno')}${R.showStay && r.in && r.out ? `<div class="mut" style="font-weight:400;font-size:12px">${esc(u.name || '')} · ${itDate(r.in)} → ${itDate(r.out)}</div>` : ''}</td><td class="r">${eur(paid)}</td></tr></table>
  ${R.showCir && (u.cir || u.cin) ? `<p class="mut" style="margin-top:14px">${u.cir ? 'CIR ' + esc(u.cir) : ''}${u.cir && u.cin ? ' · ' : ''}${u.cin ? 'CIN ' + esc(u.cin) : ''}</p>` : ''}
  ${R.footer ? `<p class="mut" style="margin-top:22px">${esc(R.footer)}</p>` : ''}
  ${R.showContacts ? `<h2>Contatti</h2><div>${esc(B.name || '')}${B.phone ? ' · ' + esc(B.phone) : ''}${B.email ? ' · ' + esc(B.email) : ''}</div>` : ''}</body></html>`;
}
function nextReceiptNo() { // numero progressivo per anno
  const y = todayStr().slice(0, 4);
  const mx = (S.receipts || []).reduce((m, x) => { const r = /^(\d{4})\/(\d+)$/.exec(x.no || ''); return r && r[1] === y ? Math.max(m, Number(r[2])) : m; }, 0);
  return y + '/' + String(mx + 1).padStart(3, '0');
}
function quoteText(q) {
  const u = unitOf(q.unitId) || {}, T = quoteTotals(q), B = S.settings.brand;
  const vids = linesOf(u.videos).concat(linesOf(S.settings.videos));
  return `Ciao ${(q.guest || '').split(' ')[0] || ''}, ecco il preventivo di ${B.name}:\n` +
    `📍 ${u.name}\n📅 dal ${itDate(q.in)} al ${itDate(q.out)} (${nightsBetween(q.in, q.out)} notti)\n💶 Totale ${eur(T.total)} — acconto ${eur(T.deposit)} per confermare\n` +
    (vids.length ? '\nGuarda l\'alloggio:\n' + vids.map(v => `${v.t}: ${v.u}`).join('\n') + '\n' : '') +
    (q.validDays ? `\nValido fino al ${itDate(addDays(q.created || todayStr(), Number(q.validDays)))}, salvo disponibilità.` : '');
}

function vRicevute(top, view) {
  top.innerHTML = '<h2>Ricevute</h2><button class="pri" data-rc="new">+ Crea ricevuta</button>';
  const L = S.receipts.slice().sort((a, b) => (b.date + b.no).localeCompare(a.date + a.no));
  view.innerHTML = `<div class="card"><h3>Ricevute inviate</h3><table><tr><th>N.</th><th>Data</th><th>Ospite</th><th>Alloggio</th><th>Periodo</th><th>Importo</th><th></th></tr>${L.map(r => `<tr><td>${esc(r.no)}</td><td>${itDate(r.date)}</td><td>${esc(r.guest || '—')}</td><td>${esc((unitOf(r.unitId) || {}).name || '')}</td><td>${r.in ? itDate(r.in) + ' → ' + itDate(r.out) : ''}</td><td>${eur(r.amount)}</td><td><button class="sm" data-rc="pdf" data-r="${r.id}">PDF</button> <button class="sm dng" data-rc="del" data-r="${r.id}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="7" class="mut">Nessuna ricevuta rilasciata. Usa "+ Crea ricevuta" e scegli la prenotazione.</td></tr>'}</table></div>`;
}
function rcPdf(r) { return api.savePdf(receiptHtml(r), 'Ricevuta-' + r.no.replace('/', '-') + '-' + (r.guest || 'ospite').replace(/[^\w\- ]/g, '') + '.pdf'); }
function openReceipt(bid) {
  const dlg = document.getElementById('dlg');
  const L = S.bookings.filter(b => b.source !== 'block' && b.status !== 'cancelled').sort((a, b) => (b.in || '').localeCompare(a.in || ''));
  if (!L.length) return toast('Non ci sono prenotazioni per cui rilasciare una ricevuta.');
  const cur = L.find(b => b.id === bid) || L[0];
  const lbl = b => `${b.guest || 'Ospite'} · ${(unitOf(b.unitId) || {}).name || ''} · ${itDate(b.in)} → ${itDate(b.out)}`;
  dlg.innerHTML = `<form method="dialog" id="rf"><div class="h">Crea ricevuta</div><div class="b"><div id="rmsg"></div>
  <label class="f"><span>Prenotazione</span><select name="b" style="width:100%">${L.map(b => `<option value="${b.id}" ${b.id === cur.id ? 'selected' : ''}>${esc(lbl(b))}</option>`).join('')}</select></label>
  <div class="grid g2"><label class="f"><span>Data</span><input type="date" name="date" value="${todayStr()}" style="width:100%"></label><label class="f"><span>Importo € <small id="rhint" class="mut"></small></span><input type="number" step="0.01" min="0" name="amount" style="width:100%"></label></div>
  <label class="f"><span>Causale <small class="mut">(le voci si preparano in Impostazioni › Ricevute)</small></span><input name="note" list="rcl" value="${esc(((S.settings.rcp.causali || [])[0] || {}).t || '')}" style="width:100%"><datalist id="rcl">${(S.settings.rcp.causali || []).map(c => `<option value="${esc(c.t)}">`).join('')}</datalist></label>
  <div class="mut">Documento generico di pagamento, non fiscale. Il numero progressivo è ${nextReceiptNo()}.</div></div>
  <div class="ft"><button type="button" id="rcan">Chiudi</button><button type="submit" class="pri">Crea e salva PDF</button></div></form>`;
  const f = dlg.querySelector('#rf'), pre = () => { const b = S.bookings.find(x => x.id === f.elements.b.value) || cur, p = legacyPaid(b), t = Number(b.total) || 0; f.elements.amount.value = p > 0 ? p : (t || ''); dlg.querySelector('#rhint').textContent = t ? '(totale soggiorno ' + eur(t) + ')' : ''; };
  pre(); f.elements.b.onchange = pre;
  dlg.querySelector('#rcan').onclick = () => dlg.close();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const b = S.bookings.find(x => x.id === f.elements.b.value), amt = Number(f.elements.amount.value), m = dlg.querySelector('#rmsg');
    if (!b) return;
    if (!(amt > 0)) { m.innerHTML = '<div class="warn">Inserisci l\'importo della ricevuta.</div>'; return; }
    const r = { id: 'rc' + uid(), no: nextReceiptNo(), date: f.elements.date.value || todayStr(), bookingId: b.id, guest: b.guest || '', unitId: b.unitId, in: b.in, out: b.out, amount: amt, note: f.elements.note.value.trim() };
    S.receipts.push(r); save(); dlg.close(); UI.view = 'ricevute'; render();
    const p = await rcPdf(r); toast(p ? 'Ricevuta ' + r.no + ' salvata' : 'Ricevuta ' + r.no + ' creata');
  };
  if (!dlg.open) dlg.showModal();
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-rc]'); if (!t) return; const k = t.dataset.rc;
  if (k === 'new') return openReceipt(t.dataset.b);
  const r = S.receipts.find(x => x.id === t.dataset.r); if (!r) return;
  if (k === 'pdf') { const p = await rcPdf(r); toast(p ? 'PDF salvato' : 'PDF non salvato'); }
  if (k === 'del' && confirm('Eliminare la ricevuta n. ' + r.no + '? Il numero non verrà riassegnato in automatico se ne esistono di successive.')) { S.receipts = S.receipts.filter(x => x.id !== r.id); save(); render(); }
});
function vMessaggi(top, view) {
  top.innerHTML = '<h2>Messaggi</h2><button class="pri" data-ms="new">+ Crea messaggio</button>';
  const L = S.messages.slice().sort((a, b) => (b.at || '').localeCompare(a.at || '')), ch = c => (CHANNELS.find(x => x[0] === c) || [c, c])[1];
  view.innerHTML = `<div class="card"><h3>Messaggi inviati</h3><table><tr><th>Data</th><th>Ospite</th><th>Messaggio</th><th>Canale</th><th></th></tr>${L.map(m => `<tr><td>${itDate((m.at || '').slice(0, 10))}</td><td>${esc(m.guest || '—')}</td><td>${esc(m.name || '')}</td><td>${esc(ch(m.ch))}</td><td><button class="sm" data-ms="again" data-m="${m.id}">Rivedi</button> <button class="sm dng" data-ms="del" data-m="${m.id}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="5" class="mut">Nessun messaggio inviato. Usa "+ Crea messaggio", scegli la prenotazione e il testo. I testi si preparano in Impostazioni › Messaggi.</td></tr>'}</table></div>`;
}
function openMessage(bid, tplk, text) {
  const dlg = document.getElementById('dlg'), keys = tplKeys();
  const L = S.bookings.filter(b => b.source !== 'block' && b.status !== 'cancelled').sort((a, b) => (b.in || '').localeCompare(a.in || ''));
  if (!L.length) return toast('Non ci sono prenotazioni a cui scrivere.');
  if (!keys.length) return toast('Prepara prima un messaggio in Impostazioni › Messaggi.');
  const cur = L.find(b => b.id === bid) || L[0], lbl = b => `${b.guest || 'Ospite'} · ${(unitOf(b.unitId) || {}).name || ''} · ${itDate(b.in)} → ${itDate(b.out)}`;
  dlg.innerHTML = `<form method="dialog" id="mf"><div class="h">Crea messaggio</div><div class="b">
  <div class="grid g2"><label class="f"><span>Prenotazione</span><select name="b" style="width:100%">${L.map(b => `<option value="${b.id}" ${b.id === cur.id ? 'selected' : ''}>${esc(lbl(b))}</option>`).join('')}</select></label>
  <label class="f"><span>Messaggio</span><select name="t" style="width:100%">${keys.map(([k]) => `<option value="${k}" ${k === tplk ? 'selected' : ''}>${esc(tplName(k))}</option>`).join('')}</select></label></div>
  <label class="f"><span>Testo (puoi modificarlo prima di inviarlo)</span><textarea name="x" rows="10" style="width:100%"></textarea></label>
  <div class="row" style="gap:6px">${CHANNELS.map(([c, l, i]) => `<button type="button" class="sm chb ${c}" data-ch="${c}" title="Invia con ${l}">${i}<span>${l}</span></button>`).join('')}<button type="button" class="sm" id="mcp">Copia testo</button></div></div>
  <div class="ft"><button type="button" id="mcan">Chiudi</button></div></form>`;
  const f = dlg.querySelector('#mf'), bk = () => S.bookings.find(x => x.id === f.elements.b.value) || cur; let dirty = !!text;
  const gen = () => { if (!dirty) f.elements.x.value = fill(S.settings.tpl[f.elements.t.value] || '', bk()); };
  if (text) f.elements.x.value = text; else gen();
  f.elements.x.addEventListener('input', () => { dirty = true; });
  f.elements.b.onchange = () => { dirty = false; gen(); }; f.elements.t.onchange = () => { dirty = false; gen(); };
  dlg.querySelector('#mcan').onclick = () => dlg.close();
  const log = c => { const b = bk(); S.messages.push({ id: 'ms' + uid(), at: new Date().toISOString(), bookingId: b.id, guest: b.guest || '', tpl: f.elements.t.value, name: tplName(f.elements.t.value), ch: c, text: f.elements.x.value }); save(); if (UI.view === 'messaggi') render(); };
  dlg.querySelectorAll('[data-ch]').forEach(btn => btn.onclick = async () => {
    const c = btn.dataset.ch, b = bk(), txt = f.elements.x.value;
    if (c === 'email') {
      const em = String(b.email || '').trim(); if (!em) { alert('Manca l\'email dell\'ospite: aggiungila nella prenotazione.'); return; }
      api.openExternal('mailto:' + encodeURIComponent(em) + '?subject=' + encodeURIComponent(fill((S.settings.tplSubj || {})[f.elements.t.value] || tplName(f.elements.t.value), b)) + '&body=' + encodeURIComponent(txt)); return log(c);
    }
    if (!b.phone) { alert('Manca il telefono dell\'ospite: aggiungilo nella prenotazione.'); return; }
    if (c === 'telegram') { try { await navigator.clipboard.writeText(txt); } catch (_) {} api.openExternal('https://t.me/+' + phoneDigits(b.phone)); toast('Testo copiato: incollalo nella chat di Telegram'); return log(c); }
    api.openExternal(waLink(b.phone, txt)); log(c);
  });
  dlg.querySelector('#mcp').onclick = async () => { try { await navigator.clipboard.writeText(f.elements.x.value); } catch (_) {} toast('Testo copiato'); };
  if (!dlg.open) dlg.showModal();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ms]'); if (!t) return; const k = t.dataset.ms;
  if (k === 'new') return openMessage();
  const m = S.messages.find(x => x.id === t.dataset.m); if (!m) return;
  if (k === 'again') return openMessage(m.bookingId, m.tpl, m.text);
  if (k === 'del' && confirm('Togliere questo messaggio dall\'elenco?')) { S.messages = S.messages.filter(x => x.id !== m.id); save(); render(); }
});
function vPreventivi(top, view) {
  top.innerHTML = '<h2>Preventivi</h2><button class="pri" data-qnew>+ Nuovo preventivo</button>';
  const q = UI.quote;
  const list = `<div class="card"><h3>Preventivi salvati</h3><table><tr><th>Data</th><th>Ospite</th><th>Alloggio</th><th>Periodo</th><th>Totale</th><th></th></tr>${S.quotes.slice().reverse().map(x => `<tr><td>${itDate(x.created)}</td><td>${esc(x.guest || '—')}</td><td>${esc((unitOf(x.unitId) || {}).name)}</td><td>${itDate(x.in)} → ${itDate(x.out)}</td><td>${eur(quoteTotals(x).total)}</td><td><button class="sm" data-qopen="${x.id}">Apri</button> <button class="sm dng" data-qdel="${x.id}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="6" class="mut">Nessun preventivo salvato.</td></tr>'}</table></div>`;
  if (!q) { view.innerHTML = list; return; }
  const T = quoteTotals(q);
  const free = T.ok ? overlapsList(q.unitId, q.in, q.out, null) : [];
  view.innerHTML = `<div class="grid g2" style="grid-template-columns:380px 1fr"><div><div class="card"><h3>Dati del preventivo</h3>
    <label class="f"><span>Alloggio</span><select data-q="unitId" style="width:100%">${S.units.filter(u => u.active).map(u => `<option value="${u.id}" ${u.id === q.unitId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
    <div class="grid g2"><label class="f"><span>Arrivo</span><input type="date" data-q="in" value="${q.in}" style="width:100%"></label><label class="f"><span>Partenza</span><input type="date" data-q="out" value="${q.out}" style="width:100%"></label></div>
    ${T.ok ? (free.length ? `<div class="err">Date non libere: ${esc(srcLabel(free[0]))} ${itDate(free[0].in)} → ${itDate(free[0].out)}</div>` : '<div class="ok">Date libere in questo appartamento.</div>') : ''}
    <label class="f"><span>Ospite</span><input data-q="guest" value="${esc(q.guest)}" style="width:100%"></label>
    <div class="grid g2"><label class="f"><span>Telefono</span><input data-q="phone" value="${esc(q.phone)}" style="width:100%"></label><label class="f"><span>N. ospiti</span><input type="number" min="1" data-q="guests" value="${esc(q.guests)}" style="width:100%"></label></div>
    <div class="grid g2"><label class="f"><span>Rettifica € (negativa = sconto)</span><input type="number" step="0.01" data-q="adj" value="${esc(q.adj)}" style="width:100%"></label><label class="f"><span>Dicitura rettifica</span><input data-q="adjLabel" value="${esc(q.adjLabel)}" style="width:100%"></label></div>
    <div class="grid g2"><label class="f"><span>Totale € (vuoto = ${eur(T.auto)})</span><input type="number" step="0.01" data-q="total" value="${esc(q.total)}" style="width:100%"></label><label class="f"><span>Acconto € (vuoto = ${S.settings.depositPct}%)</span><input type="number" step="0.01" data-q="deposit" value="${esc(q.deposit)}" style="width:100%"></label></div>
    <label class="f"><span>Validità (giorni)</span><input type="number" min="0" data-q="validDays" value="${esc(q.validDays)}" style="width:100%"></label>
    <label class="f"><span>Nota personale (facoltativa)</span><textarea rows="3" data-q="note">${esc(q.note)}</textarea></label>
    <div class="row"><button class="pri" data-qsave>Salva preventivo</button><button data-qpdf>Salva PDF…</button><button data-qcopy>Copia testo</button>${q.phone ? '<button class="wa" data-qwa>Invia su WhatsApp</button>' : ''}</div>
    <p><button class="sm" data-qbook>Trasforma in prenotazione (opzione)</button></p></div></div>
    <div><iframe class="pv" sandbox="" srcdoc="${esc(quoteHtml(q))}"></iframe></div></div>` + list;
}

/* ---------- finestra prenotazione ---------- */
function openBooking(id, pre) {
  const isNew = !id;
  const b = id ? S.bookings.find(x => x.id === id) : Object.assign({ id: uid(), unitId: (S.units.find(u => u.active) || S.units[0]).id, in: '', out: '', source: 'direct', status: 'confirmed', guest: '', phone: '', email: '', guests: 2, total: '', deposit: '', depositPaid: false, balancePaid: false, blocked: false, ciDone: false, coDone: false, cleanDone: false, docsDone: false, notes: '' }, pre || {});
  const ical = b.source === 'ical';
  const dlg = document.getElementById('dlg');
  const chk = (n, l) => `<label style="margin-right:14px"><input type="checkbox" name="${n}" ${b[n] ? 'checked' : ''}> ${l}</label>`;
  const srcColor = isOta2(b) ? calColor(b) : (SRCCOL[b.source] || '#10b981');
  const chip = (n, l) => `<label class="chip"><input type="checkbox" name="${n}" ${b[n] ? 'checked' : ''}><span>${l}</span></label>`;
  const sel = (n, opts, cur) => `<select name="${n}" style="width:100%">${opts.map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const METH = [['bonifico', 'Bonifico'], ['contanti', 'Contanti'], ['booking', 'Booking']];
  dlg.innerHTML = `<form method="dialog" id="bf"><div class="bk-head" style="--c:${srcColor}"><div class="bk-av" id="bkav"></div><div class="sp"><div class="bk-t" id="bkt"></div><div class="mut" id="bks"></div></div>${ical ? '<span class="pill">da Booking</span>' : ''}<span class="pill" id="bkst"></span></div><div class="b">
  ${ical ? '<div class="warn">Prenotazione letta dal calendario Booking: le date si aggiornano da sole. Puoi aggiungere dati ospite, importo e note.</div>' : ''}
  <div id="bmsg"></div>
  <div class="bk-grid"><div class="bk-main">
    <section class="bk-sec"><h4>Soggiorno</h4>
      <div class="grid g3"><label class="f"><span>Alloggio</span><select name="unitId" ${ical ? 'disabled' : ''} style="width:100%">${S.units.map(u => `<option value="${u.id}" ${u.id === b.unitId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Tipo</span><select name="source" ${ical ? 'disabled' : ''} style="width:100%">${ical ? '<option>' + esc(isOta2(b) ? ((calOf(b) || {}).name || 'Calendario') : 'Booking') + '</option>' : [['direct', 'Diretta'], ['booking', 'Booking'], ['block', 'Chiusura (non disponibile)']].map(([k, l]) => `<option value="${k}" ${b.source === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Stato</span><select name="status" style="width:100%">${[['confirmed', 'Confermata'], ['option', 'Opzione (blocca le date)'], ['cancelled', 'Annullata (libera le date)']].map(([k, l]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="grid g3"><label class="f"><span>Arrivo</span><input type="date" name="in" value="${b.in}" ${ical ? 'readonly' : ''} style="width:100%"></label><label class="f"><span>Partenza</span><input type="date" name="out" value="${b.out}" ${ical ? 'readonly' : ''} style="width:100%"></label><label class="f"><span>N. ospiti</span><input type="number" min="0" name="guests" value="${esc(b.guests)}" style="width:100%"></label></div><div class="nbadge" id="nb"></div></section>
    <section class="bk-sec"><h4>Ospite</h4><div class="grid g3"><label class="f"><span>Nome e cognome</span><input name="guest" value="${esc(b.guest)}" style="width:100%"></label><label class="f"><span>Telefono</span><input name="phone" value="${esc(b.phone)}" style="width:100%"></label><label class="f"><span>Email</span><input name="email" value="${esc(b.email)}" style="width:100%"></label></div></section>
    <section class="bk-sec"><h4>Pagamenti</h4>
      <div class="grid g3"><label class="f"><span>Totale € <small id="auto" class="mut"></small></span><input type="number" step="0.01" min="0" name="total" value="${esc(b.total)}" style="width:100%"></label>
      ${ical ? '<span></span><span></span>' : `<label class="f"><span>Acconto €</span><input type="number" step="0.01" min="0" name="deposit" value="${esc(b.deposit)}" style="width:100%"></label><label class="f"><span>Tassa di soggiorno € (incassata)</span><input type="number" step="0.01" min="0" name="tax" value="${esc(b.tax)}" style="width:100%"></label>`}</div>
      ${ical ? '<div class="mut">Per le prenotazioni di Booking inserisci qui l\'importo incassato: finisce nel report come "Booking".</div>' : `<div class="payrow">${chip('depositPaid', 'Acconto ricevuto')}<label class="f"><span>Acconto pagato con</span>${sel('depositMethod', METH, b.depositMethod || 'bonifico')}</label></div>
      <div class="payrow">${chip('balancePaid', 'Saldo incassato')}<label class="f"><span>Saldo pagato con</span>${sel('balanceMethod', METH, b.balanceMethod || 'contanti')}</label></div>`}</section>
    <section class="bk-sec"><h4>Operatività</h4><div class="chips">${ical ? '' : chip('blocked', 'Bloccato su Booking')}${chip('docsDone', 'Documenti raccolti')}${chip('ciDone', 'Check-in fatto')}${chip('coDone', 'Check-out fatto')}${chip('cleanDone', 'Pulizia fatta')}</div>
      <label class="f" style="margin-top:10px"><span>Note</span><textarea name="notes" rows="3">${esc(b.notes)}</textarea></label></section>
  </div><aside class="bk-side"><div class="sumcard"><div class="mut">Notti</div><div class="big" id="sn">—</div></div>
    <div class="sumcard"><div class="row"><span class="mut sp">Totale</span><b id="st">—</b></div><div class="row"><span class="mut sp">Acconto</span><b id="sd">—</b></div><div class="row"><span class="mut sp">Da incassare</span><b id="ss" style="color:var(--amber)">—</b></div></div>
  </aside></div></div><div class="ft">${isNew || ical ? '' : '<button type="button" class="dng" id="delb" style="margin-right:auto">Elimina</button>'}<button type="button" id="cancelb">Chiudi</button><button type="submit" class="pri" id="saveb" value="ok">Salva</button></div></form>`;
  const f = dlg.querySelector('#bf');
  const read = () => { const fd_ = new FormData(f), o = {}; for (const [k, v] of fd_.entries()) o[k] = v; ['depositPaid', 'balancePaid', 'blocked', 'docsDone', 'ciDone', 'coDone', 'cleanDone'].forEach(k => { if (f.elements[k]) o[k] = f.elements[k].checked; }); return o; };
  const upd = () => {
    const o = read(), u = unitOf(o.unitId || b.unitId), set = (id, v) => { const x = document.getElementById(id); if (x) x.textContent = v; };
    const ok = validDate(o.in) && validDate(o.out) && o.out > o.in, n = ok ? nightsBetween(o.in, o.out) : 0;
    const calc = ok && u ? priceFor(u, o.in, o.out, o.guests) : 0, auto = document.getElementById('auto');
    if (auto) auto.textContent = calc ? '(calcolato: ' + eur(calc) + ')' : '';
    const tot = o.total !== '' && o.total != null ? Number(o.total) : calc;
    const dep = o.deposit !== undefined && o.deposit !== '' ? Number(o.deposit) : Math.round(tot * (S.settings.depositPct || 0)) / 100;
    const paid = o.balancePaid ? tot : (o.depositPaid ? dep : 0);
    const nb = document.getElementById('nb');
    if (nb) { if (ok) { nb.className = 'nbadge'; nb.textContent = `📅 ${n} nott${n === 1 ? 'e' : 'i'} · ${n + 1} giorni (${itDate(o.in)} → ${itDate(o.out)})`; } else if (validDate(o.in) && validDate(o.out)) { nb.className = 'nbadge bad'; nb.textContent = '⚠ La partenza deve essere dopo l\'arrivo'; } else { nb.className = 'nbadge'; nb.textContent = ''; } }
    set('sn', n ? n + (n === 1 ? ' notte' : ' notti') : '—'); set('st', tot ? eur(tot) : '—'); set('sd', tot && o.deposit !== undefined ? eur(dep) : '—'); set('ss', tot && o.source !== 'block' ? eur(Math.max(0, tot - paid)) : '—');
    const nm = (o.guest || '').trim();
    set('bkt', nm || (o.source === 'block' ? 'Chiusura' : (isNew ? 'Nuova prenotazione' : 'Prenotazione'))); set('bkav', (nm || (u && u.name) || '?').charAt(0).toUpperCase());
    set('bks', (u ? u.name : '') + (ok ? ' · ' + itDate(o.in) + ' → ' + itDate(o.out) : ''));
    set('bkst', o.status === 'cancelled' ? 'Annullata' : o.status === 'option' ? 'Opzione' : (tot && paid >= tot ? 'Saldata' : (o.depositPaid ? 'Acconto ricevuto' : 'Confermata')));
  };
  f.addEventListener('input', upd);
  const dIn = f.elements['in'], dOut = f.elements['out'];
  const syncMin = () => { if (!ical && validDate(dIn.value)) dOut.min = addDays(dIn.value, 1); };
  dIn.addEventListener('change', () => { syncMin(); if (!ical && validDate(dIn.value) && (!validDate(dOut.value) || dOut.value <= dIn.value)) dOut.value = addDays(dIn.value, 1); upd(); });
  dOut.addEventListener('change', () => { if (!ical && validDate(dIn.value) && validDate(dOut.value) && dOut.value <= dIn.value) { dOut.value = addDays(dIn.value, 1); toast('La partenza deve essere dopo l\'arrivo: ho corretto la data.'); } upd(); });
  syncMin(); upd();
  dlg.querySelector('#cancelb').onclick = () => dlg.close();
  const del = dlg.querySelector('#delb'); if (del) del.onclick = () => { if (confirm('Eliminare definitivamente? Per liberare le date conserva lo storico con lo stato "Annullata".')) { S.bookings = S.bookings.filter(x => x.id !== b.id); save(); dlg.close(); render(); } };
  f.onsubmit = ev => {
    ev.preventDefault();
    const o = read(); const msg = dlg.querySelector('#bmsg');
    const nb = Object.assign({}, b, o);
    if (ical) { nb.source = 'ical'; nb.unitId = b.unitId; nb.in = b.in; nb.out = b.out; }
    nb.guests = o.guests === '' ? '' : Number(o.guests);
    nb.tax = o.tax === '' || o.tax == null ? '' : Number(o.tax);
    if (ical) nb.total = o.total === '' || o.total == null ? '' : Number(o.total);
    if (!ical) {
      if (!validDate(nb.in) || !validDate(nb.out) || nb.out <= nb.in) { msg.innerHTML = '<div class="err">Date non valide: la partenza deve essere dopo l\'arrivo.</div>'; return; }
      if (nb.status !== 'cancelled') {
        const ov = overlapsList(nb.unitId, nb.in, nb.out, b.id);
        if (ov.length) { const x = ov[0]; msg.innerHTML = `<div class="err"><b>Non salvata:</b> le date si sovrappongono a una prenotazione esistente (${esc(srcLabel(x))}${x.guest ? ' · ' + esc(x.guest) : ''}, ${itDate(x.in)} → ${itDate(x.out)}).</div>`; return; }
      }
      const u = unitOf(nb.unitId);
      if (nb.source === 'block') { nb.total = ''; nb.deposit = ''; }
      else {
        if ((nb.total === '' || nb.total == null) && nb.source !== 'booking') { const p = priceFor(u, nb.in, nb.out, nb.guests); nb.total = p > 0 ? p : ''; }
        if ((nb.deposit === '' || nb.deposit == null) && nb.total !== '' && nb.source !== 'booking') nb.deposit = Math.round(Number(nb.total) * (S.settings.depositPct || 0)) / 100;
        nb.total = nb.total === '' ? '' : Number(nb.total); nb.deposit = nb.deposit === '' ? '' : Number(nb.deposit);
      }
    }
    if (isNew) { nb.created = new Date().toISOString(); S.bookings.push(nb); } else S.bookings[S.bookings.findIndex(x => x.id === b.id)] = nb;
    save(); dlg.close(); render(); toast('Salvata');
  };
  dlg.showModal();
}

/* ---------- eventi ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-nav],[data-edit],[data-new],[data-month],[data-inc],[data-list],[data-act],[data-nd],[data-tog],[data-delphoto],[data-addphoto],[data-qnew],[data-qopen],[data-qdel],[data-qsave],[data-qpdf],[data-qcopy],[data-qwa],[data-qbook]');
  if (!t) return;
  const d = t.dataset;
  if (d.edit !== undefined) { e.preventDefault(); return openBooking(d.edit); }
  if (d.nav) { const ch = UI.view !== d.nav; UI.view = d.nav; render(); if (ch) { const sd = document.getElementById('side').querySelector('a.on'), vw = document.getElementById('view'); if (sd) sd.classList.add('pop'); vw.classList.remove('fadein'); void vw.offsetWidth; vw.classList.add('fadein'); } return; }
  if (d.new) { const [u, day] = d.new.split('|'); return openBooking(null, { unitId: u, in: day }); }
  if (d.month) { UI.month = d.month; return render(); }
  if (d.inc) { UI.incMonth = d.inc; return render(); }
  if (d.list) { UI.list = d.list; return render(); }
  if (d.tog) { const [id, k] = d.tog.split(':'), b = S.bookings.find(x => x.id === id), f = { ci: 'ciDone', co: 'coDone', cl: 'cleanDone' }[k]; b[f] = !b[f]; save(); return render(); }
  if (d.delphoto) { const [i, k] = d.delphoto.split(':').map(Number); S.units[i].photos.splice(k, 1); save(); return render(); }
  if (d.addphoto) { const i = Number(d.addphoto); if ((S.units[i].photos || []).length >= 4) return toast('Massimo 4 foto'); const img = await api.chooseImage(800); if (img) { S.units[i].photos.push(img); save(); render(); } return; }
  if (d.act === 'addunit') { S.units.push({ id: 'u' + uid(), name: 'Alloggio ' + (S.units.length + 1), tipo: 'Appartamento', active: true, cin: '', cir: '', feedUrl: '', price: 0, incl: 2, extra: 0, listino: [], seasons: '', description: '', videos: '', photos: [] }); UI.aunit = S.units.length - 1; UI.atab = 'dati'; save(); render(); return toast('Appartamento aggiunto'); }
  if (d.act === 'delunit') { const u = S.units[Number(d.unit)]; if (S.bookings.some(b => b.unitId === u.id)) return alert('Questo alloggio ha prenotazioni: non si può eliminare. Disattivalo con la spunta "Attivo".'); if (S.units.length <= 1) return alert('Deve restare almeno un alloggio.'); if (confirm('Eliminare ' + u.name + '?')) { S.units.splice(Number(d.unit), 1); save(); render(); } return; }
  if (d.nd !== undefined) { notifOff([d.nd]); return; }
  if (d.act === 'notifclear') { notifOff(notifiche().map(x => x.k)); return; }
  if (d.act === 'linkdone') { linkDone(d.id); return; }
  if (d.act === 'navmv') { const o = navList().map(x => x[0]), i = o.indexOf(d.k), j = i + Number(d.d); if (i >= 0 && j >= 0 && j < o.length) { [o[i], o[j]] = [o[j], o[i]]; S.settings.navOrder = o; save(true); render(); } return; }
  if (d.act === 'navreset') { S.settings.navOrder = NAV_ALL.map(x => x[0]); save(true); render(); return; }
  if (d.act === 'rcadd') { S.settings.rcp.causali.push({ id: 'q' + uid(), t: '' }); save(true); render(); return; }
  if (d.act === 'rcdel') { const c = S.settings.rcp.causali[+d.i]; if (c && S.settings.rcp.causali.length > 1 && confirm('Elimino la causale «' + (c.t || 'vuota') + '»?')) { S.settings.rcp.causali.splice(+d.i, 1); save(true); render(); } else if (c && S.settings.rcp.causali.length <= 1) toast('Ne serve almeno una.'); return; }
  if (d.act === 'rcprev') { const pv = document.createElement('dialog'); pv.style.width = 'min(860px,95vw)'; const u = S.units[0] || {}; pv.innerHTML = '<div class="h">Esempio di ricevuta</div><div class="b"><iframe class="pv" sandbox="" style="height:64vh" srcdoc="' + esc(receiptHtml({ no: nextReceiptNo(), date: todayStr(), guest: 'Mario Rossi', unitId: u.id, in: todayStr(), out: addDays(todayStr(), 3), amount: 150, note: S.settings.rcp.causali[0].t })) + '"></iframe></div><div class="ft"><button type="button">Chiudi</button></div>'; document.body.appendChild(pv); pv.showModal(); pv.querySelector('button').onclick = () => { pv.close(); pv.remove(); }; return; }
  if (d.act === 'linkadd') { (S.settings.links = S.settings.links || []).push(newLink('', '')); save(true); render(); toast('Collegamento aggiunto in fondo'); return; }
  if (d.act === 'linkdel') { const x = (S.settings.links || [])[+d.i]; if (x && confirm('Elimino il collegamento «' + (x.name || 'senza nome') + '»?')) { S.settings.links.splice(+d.i, 1); save(true); render(); } return; }
  if (d.act === 'addcal') { const u = S.units[Number(d.unit)]; ensureCals(u).push({ id: 'c' + uid(), name: '', url: '', on: true, color: ['#8b5cf6', '#f59e0b', '#14b8a6', '#ec4899', '#84cc16'][u.cals.length % 5] }); save(); return render(); }
  if (d.act === 'delcal') { const u = S.units[Number(d.unit)], c = ensureCals(u)[Number(d.j)]; if (c && !CAL_BASE.some(x => x.id === c.id) && confirm('Eliminare il calendario "' + (c.name || 'senza nome') + '"? Le prenotazioni già lette restano nel programma.')) { u.cals.splice(Number(d.j), 1); save(); render(); } return; }
  if (d.act === 'savenow') { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); save(true); toast('Salvato ✓'); return; }
  if (d.act === 'resetlinks') { if (confirm('Ripristinare i collegamenti iniziali? Le tue modifiche ai collegamenti andranno perse.')) { S.settings.links = defaultLinks(); save(); render(); } return; }
  if (d.act === 'new') return openBooking(null);
  if (d.act === 'sync') { if (!S.units.some(u => activeFeeds(u).length)) return toast('Nessun calendario collegato: inserisci l\'indirizzo iCal in Alloggi.'); toast('Aggiornamento da Booking in corso…'); const pr = syncAll(true); render(); return pr; }
  if (d.act === 'logo') { const img = await api.chooseImage(400); if (img) { S.settings.brand.logo = img; save(); render(); } return; }
  if (d.act === 'resetbrand') { if (confirm('Svuotare nome, contatti, logo, servizi inclusi, condizioni e link video? Le prenotazioni non vengono toccate.')) { S.settings.brand = { name: '', phone: '', email: '', address: '', site: '', logo: '' }; S.settings.inclusi = ''; S.settings.condizioni = ''; S.settings.videos = ''; save(); render(); toast('Dati dell\'attività azzerati'); } return; }
  if (d.act === 'dellogo') { S.settings.brand.logo = ''; save(); return render(); }
  if (d.act === 'backupdir') {
    const f = await api.chooseFolder(), old = S.settings.backupDir;
    if (f) {
      let moved = 0;
      if (old && old !== f && confirm('Sposto nella nuova cartella anche le copie di sicurezza già fatte?\n\nOK = sposta (le vecchie vengono tolte dalla cartella precedente)\nAnnulla = lascia le vecchie dove sono')) moved = await api.moveBackups(old, f);
      S.settings.backupDir = f; save(true); render(); toast(moved > 0 ? 'Cartella cambiata: spostate ' + moved + ' copie' : 'Cartella backup impostata');
    }
    return;
  }
  if (d.act === 'backupdefault') { const f = await api.defaultBackup(); if (f && f !== S.settings.backupDir) { const old = S.settings.backupDir; let moved = 0; if (old && confirm('Sposto anche le copie già fatte in Documenti?')) moved = await api.moveBackups(old, f); S.settings.backupDir = f; save(true); render(); toast(moved > 0 ? 'Spostate ' + moved + ' copie in Documenti' : 'Backup in Documenti'); } return; }
  if (d.act === 'exportall') { const p = await api.exportFile(JSON.stringify(S, null, 1), 'reception-copia-' + todayStr() + '.json'); if (p) toast('Copia salvata'); return; }
  if (d.act === 'importall') { if (!confirm('Il ripristino SOSTITUISCE tutti i dati attuali. Continuare?')) return; const o = await api.importFile(); if (o && o.units && o.bookings) { S = o; save(); render(); toast('Dati ripristinati'); } else toast('File non valido'); return; }
  if (d.act === 'csv') {
    const rows = [['Ospite', 'Telefono', 'Alloggio', 'Arrivo', 'Partenza', 'Totale', 'Acconto', 'Acconto ricevuto', 'Saldo incassato']].concat(monthBookings(UI.incMonth).map(b => [b.guest, b.phone, (unitOf(b.unitId) || {}).name, b.in, b.out, b.total, b.deposit, b.depositPaid ? 'sì' : 'no', b.balancePaid ? 'sì' : 'no']));
    const csv = '﻿' + rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const p = await api.exportFile(csv, 'incassi-' + UI.incMonth + '.csv'); if (p) toast('CSV salvato'); return;
  }
  if (d.qnew !== undefined) { UI.quote = newQuote(); return render(); }
  if (d.qopen) { UI.quote = JSON.parse(JSON.stringify(S.quotes.find(x => x.id === d.qopen))); return render(); }
  if (d.qdel) { if (confirm('Eliminare il preventivo?')) { S.quotes = S.quotes.filter(x => x.id !== d.qdel); if (UI.quote && UI.quote.id === d.qdel) UI.quote = null; save(); render(); } return; }
  const q = UI.quote;
  if (d.qsave !== undefined) { const i = S.quotes.findIndex(x => x.id === q.id); if (i >= 0) S.quotes[i] = JSON.parse(JSON.stringify(q)); else S.quotes.push(JSON.parse(JSON.stringify(q))); save(); return toast('Preventivo salvato'); }
  if (d.qpdf !== undefined) { const u = unitOf(q.unitId) || {}; const p = await api.savePdf(quoteHtml(q), 'Preventivo-' + (q.guest || 'ospite').replace(/[^\w\- ]/g, '') + '-' + q.in + '.pdf'); if (p) toast('PDF salvato'); return; }
  if (d.qcopy !== undefined) { await navigator.clipboard.writeText(quoteText(q)); return toast('Testo copiato'); }
  if (d.qwa !== undefined) return api.openExternal(waLink(q.phone, quoteText(q)));
  if (d.qbook !== undefined) {
    const T = quoteTotals(q); if (!T.ok) return alert('Inserisci le date.');
    if (overlapsList(q.unitId, q.in, q.out, null).length) return alert('Le date non sono libere.');
    openBooking(null, { unitId: q.unitId, in: q.in, out: q.out, guest: q.guest, phone: q.phone, guests: Number(q.guests) || '', total: T.total, deposit: T.deposit, status: 'option' }); return;
  }
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset && /^settings\.tplNames\./.test(el.dataset.path || '')) { const h = el.closest('.card') && el.closest('.card').querySelector(':scope > h3'); if (h) h.textContent = el.value.trim() || tplName(el.dataset.path.split('.').pop()); }
  if (!el.dataset || !el.dataset.path || el.tagName === 'SELECT' || ['checkbox', 'date', 'radio'].includes(el.type) || /\.listino\./.test(el.dataset.path)) return;
  let v = el.value; if (el.type === 'number') v = v === '' ? '' : Number(v);
  setPath(S, el.dataset.path, v); save();
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.path) {
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'number') v = v === '' ? '' : Number(v);
    setPath(S, el.dataset.path, v); save();
    if (/\.tipo$/.test(el.dataset.path)) render();
    const lm = /^units\.(\d+)\.listino\.(\d+)\.(da|a)$/.exec(el.dataset.path);
    if (lm) {
      const r = S.units[Number(lm[1])].listino[Number(lm[2])];
      if (validDate(r.da) && validDate(r.a) && r.a < r.da) {
        if (lm[3] === 'da') r.a = r.da; else r.a = r.da;
        save(); render(); toast('La data finale non può essere prima di quella iniziale: l\'ho corretta.');
      } else render();
    }
  }
  if (el.dataset.q && UI.quote) {
    let v = el.value; if (el.type === 'number' && v !== '') v = Number(v);
    UI.quote[el.dataset.q] = v; render();
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { UI.q = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById('q'); n.focus(); n.setSelectionRange(pos, pos); }
});

/* ---------- incassi per modalità ---------- */
function cashIn(b) {
  const r = { contanti: 0, bonifico: 0, booking: 0 };
  const tot = Number(b.total) || 0;
  if (b.source === 'ical' || b.source === 'booking') { if (tot) r.booking += tot; return r; }
  if (b.source === 'block' || !tot) return r;
  const dep = Math.min(Number(b.deposit) || 0, tot);
  if (b.depositPaid) r[b.depositMethod || 'bonifico'] += dep;
  if (b.balancePaid) r[b.balanceMethod || 'contanti'] += tot - dep;
  return r;
}
function sumCash(list) { const r = { contanti: 0, bonifico: 0, booking: 0 }; list.forEach(b => { const c = cashIn(b); r.contanti += c.contanti; r.bonifico += c.bonifico; r.booking += c.booking; }); return r; }
function methodCard(l) {
  const c = sumCash(l), tax = l.reduce((s, b) => s + (Number(b.tax) || 0), 0);
  return `<div class="grid g4"><div class="card"><h3>Incassato in contanti</h3><b style="font-size:20px">${eur(c.contanti)}</b></div><div class="card"><h3>Incassato con bonifico</h3><b style="font-size:20px">${eur(c.bonifico)}</b></div><div class="card"><h3>Tassa di soggiorno raccolta</h3><b style="font-size:20px">${eur(tax)}</b><div class="mut">da versare al Comune, non è un ricavo</div></div><div class="card"><h3>Incassato tramite Booking</h3><b style="font-size:20px">${eur(c.booking)}</b></div></div>`;
}

/* ---------- spese ---------- */
const CATS = ['Pulizie', 'Biancheria e consumabili', 'Utenze (luce, acqua, gas, internet)', 'Manutenzione e riparazioni', 'Commissioni Booking', 'Tasse e imposte', 'Software e marketing', 'Arredi e attrezzature', 'Altro'];
const CATCOL = ['#14506b', '#e0a800', '#2e9e5b', '#8c4fa5', '#1a56a5', '#c62828', '#d97b29', '#5f7f8c', '#8c8f94'];
function openExpense(id) {
  const e = id ? S.expenses.find(x => x.id === id) : { id: uid(), date: todayStr(), cat: CATS[0], desc: '', amount: '', unitId: '' };
  const dlg = document.getElementById('dlg');
  dlg.innerHTML = `<form method="dialog" id="ef"><div class="h">${id ? 'Modifica spesa' : 'Nuova spesa'}</div><div class="b"><div id="emsg"></div>
  <div class="grid g2"><label class="f"><span>Data</span><input type="date" name="date" value="${e.date}" style="width:100%"></label><label class="f"><span>Importo €</span><input type="number" step="0.01" min="0" name="amount" value="${esc(e.amount)}" style="width:100%"></label></div>
  <label class="f"><span>Categoria</span><select name="cat" style="width:100%">${CATS.map(c => `<option ${c === e.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
  <label class="f"><span>Descrizione</span><input name="desc" value="${esc(e.desc)}" style="width:100%"></label>
  <label class="f"><span>Appartamento (vuoto = spesa generale)</span><select name="unitId" style="width:100%"><option value="">Generale</option>${S.units.map(u => `<option value="${u.id}" ${u.id === e.unitId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label></div>
  <div class="ft">${id ? '<button type="button" class="dng" id="edel" style="margin-right:auto">Elimina</button>' : ''}<button type="button" id="ecan">Chiudi</button><button type="submit" class="pri">Salva</button></div></form>`;
  dlg.querySelector('#ecan').onclick = () => dlg.close();
  const d = dlg.querySelector('#edel'); if (d) d.onclick = () => { if (confirm('Eliminare la spesa?')) { S.expenses = S.expenses.filter(x => x.id !== e.id); save(); dlg.close(); render(); } };
  dlg.querySelector('#ef').onsubmit = ev => {
    ev.preventDefault(); const f = ev.target;
    const o = { id: e.id, date: f.date.value, amount: Number(f.amount.value), cat: f.cat.value, desc: f.desc.value.trim(), unitId: f.unitId.value };
    if (!validDate(o.date) || !(o.amount > 0)) { dlg.querySelector('#emsg').innerHTML = '<div class="err">Inserisci una data valida e un importo maggiore di zero.</div>'; return; }
    const i = S.expenses.findIndex(x => x.id === e.id); if (i >= 0) S.expenses[i] = o; else S.expenses.push(o);
    UI.year = Number(o.date.slice(0, 4)); save(); dlg.close(); render(); toast('Spesa salvata');
  };
  dlg.showModal();
}

/* ---------- grafici SVG ---------- */
const MS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
function niceMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
function svgBars(labels, series, fmt) {
  const W = 640, H = 240, pl = 56, pr = 8, pt = 12, pb = 26, n = labels.length;
  const max = niceMax(Math.max(0, ...series.flatMap(s => s.values)));
  const gw = (W - pl - pr) / n, bw = Math.min(26, gw * 0.76 / series.length);
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = pt + (H - pt - pb) * (1 - i / 4); g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="#e3eaee"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#667985">${fmt(max * i / 4)}</text>`; }
  labels.forEach((l, i) => {
    const x0 = pl + gw * i + (gw - bw * series.length) / 2;
    series.forEach((s, k) => { const v = s.values[i], h = (H - pt - pb) * v / max; g += `<rect x="${x0 + bw * k}" y="${H - pb - h}" width="${bw - 1}" height="${Math.max(0, h)}" fill="${s.color}" rx="2"><title>${l} · ${s.name}: ${fmt(v)}</title></rect>`; });
    g += `<text x="${pl + gw * i + gw / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#667985">${l}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${g}</svg>` + (series.length > 1 ? `<div class="leg" style="margin-top:4px">${series.map(s => `<span style="background:${s.color}">${esc(s.name)}</span>`).join('')}</div>` : '');
}
function svgHBars(items, fmt) {
  const max = niceMax(Math.max(0, ...items.map(i => i.v))), W = 640, rh = 26, H = items.length * rh + 6, lw = 190;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${items.map((it, i) => { const w = (W - lw - 90) * it.v / max; return `<text x="${lw - 8}" y="${i * rh + 18}" text-anchor="end" font-size="11" fill="#1b2a33">${esc(it.l)}</text><rect x="${lw}" y="${i * rh + 5}" width="${Math.max(1, w)}" height="16" fill="${it.c}" rx="3"/><text x="${lw + w + 6}" y="${i * rh + 18}" font-size="11" fill="#425a68">${fmt(it.v)}</text>`; }).join('')}</svg>`;
}
function svgDonut(items, fmt) {
  const tot = items.reduce((s, i) => s + i.v, 0); if (!tot) return '<p class="mut">Nessun dato.</p>';
  const R = 52, C = 2 * Math.PI * R; let off = 0, segs = '';
  items.forEach(it => { const len = C * it.v / tot; segs += `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${it.c}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(it.l)}: ${fmt(it.v)}</title></circle>`; off += len; });
  return `<div class="row"><svg viewBox="0 0 140 140" style="width:150px">${segs}</svg><div>${items.map(it => `<div><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${it.c};margin-right:6px"></span>${esc(it.l)}: <b>${fmt(it.v)}</b> (${Math.round(100 * it.v / tot)}%)</div>`).join('')}</div></div>`;
}

/* ---------- report stagione ---------- */
function reportData(year, unitId) {
  const ys = String(year);
  const bks = S.bookings.filter(b => active(b) && b.source !== 'block' && (!unitId || b.unitId === unitId));
  const rev = Array(12).fill(0), nights = Array(12).fill(0), cnt = Array(12).fill(0), exp = Array(12).fill(0);
  let tot = 0, nTot = 0, nPriced = 0, noPrice = 0, tax = 0;
  const perUnit = {}, cash = { contanti: 0, bonifico: 0, booking: 0 }, usedUnits = new Set();
  bks.forEach(b => {
    for (let t = pd(b.in); t < pd(b.out); t += DAY) { const d = fd(t); if (d.slice(0, 4) === ys) { nights[Number(d.slice(5, 7)) - 1]++; usedUnits.add(b.unitId); } }
    if (b.in.slice(0, 4) !== ys) return;
    const m = Number(b.in.slice(5, 7)) - 1; cnt[m]++;
    const v = Number(b.total) || 0;
    if (v) { rev[m] += v; tot += v; nPriced += nightsBetween(b.in, b.out); perUnit[b.unitId] = (perUnit[b.unitId] || 0) + v; } else noPrice++;
    tax += Number(b.tax) || 0;
    const c = cashIn(b); cash.contanti += c.contanti; cash.bonifico += c.bonifico; cash.booking += c.booking;
  });
  S.expenses.filter(e => e.date.slice(0, 4) === ys && (!unitId || e.unitId === unitId)).forEach(e => { exp[Number(e.date.slice(5, 7)) - 1] += Number(e.amount) || 0; });
  const nUnits = unitId ? 1 : Math.max(1, usedUnits.size);
  const occ = nights.map((n, m) => n / (new Date(year, m + 1, 0).getDate() * nUnits) * 100);
  const nightsTot = nights.reduce((a, b) => a + b, 0), expTot = exp.reduce((a, b) => a + b, 0);
  const catTot = CATS.map((c, i) => ({ l: c, v: S.expenses.filter(e => e.date.slice(0, 4) === ys && e.cat === c && (!unitId || e.unitId === unitId)).reduce((s, e) => s + (Number(e.amount) || 0), 0), c: CATCOL[i] })).filter(x => x.v > 0);
  return { rev, nights, cnt, exp, occ, tot, expTot, nightsTot, adr: nPriced ? tot / nPriced : 0, noPrice, tax, perUnit, cash, catTot, nUnits, nBook: cnt.reduce((a, b) => a + b, 0) };
}


/* ---------- contabilità: incassi, spese e report in un'unica schermata ---------- */
function vConti(top, view) {
  const tab = UI.ctab || 'incassi', R = reportData(UI.year, UI.runit), prof = R.tot - R.expTot;
  const e0 = v => Math.round(v).toLocaleString('it-IT', { useGrouping: 'always' }) + ' €';
  top.innerHTML = `<h2>Contabilità</h2><button data-x="year:${UI.year - 1}">«</button><b>${UI.year}</b><button data-x="year:${UI.year + 1}">»</button><select data-x="runit"><option value="">Tutti gli alloggi</option>${S.units.map(u => `<option value="${u.id}" ${UI.runit === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select><button data-act="impbk" class="icb" title="Importa fatture e riepiloghi pagamenti di Booking (PDF)">${ICON_IMP}<span>Importa spesa</span></button><button class="pri" data-x="expnew">+ Nuova spesa</button>`;
  const kpi = (l, v, sub) => `<div class="card"><h3>${l}</h3><b style="font-size:22px">${v}</b>${sub ? `<div class="mut">${sub}</div>` : ''}</div>`;
  const occ = R.nightsTot ? Math.round(R.occ.reduce((x, y) => x + y, 0) / Math.max(1, R.occ.filter(x => x > 0).length)) + '%' : '—';
  const head = (R.noPrice ? `<div class="warn">${R.noPrice} prenotazion${R.noPrice === 1 ? 'e' : 'i'} del ${UI.year} ${R.noPrice === 1 ? 'non ha' : 'non hanno'} un importo e non ${R.noPrice === 1 ? 'entra' : 'entrano'} nei ricavi (per quelle di Booking inserisci il totale nella scheda o importa il riepilogo).</div>` : '') +
    (UI.runit ? '<div class="mut" style="margin-bottom:8px">Con un alloggio selezionato le spese "generali" non sono incluse.</div>' : '') +
    `<div class="grid g4">${kpi('Ricavi lordi', eur(R.tot), R.nBook + ' prenotazioni')}${kpi('Spese', eur(R.expTot))}${kpi('Utile', `<span style="color:${prof >= 0 ? '#34d399' : '#f87171'}">${eur(prof)}</span>`, R.tot ? 'margine ' + Math.round(100 * prof / R.tot) + '%' : '')}${kpi('Notti vendute', R.nightsTot, 'occupazione ' + occ + ' · ' + eur(R.adr) + ' a notte')}</div>
    <div class="grid g2"><div class="card"><h3>Ricavi, spese e utile per mese</h3>${svgBars(MS, [{ name: 'Ricavi', color: '#0e3b4f', values: R.rev }, { name: 'Spese', color: '#e0a800', values: R.exp }, { name: 'Utile', color: '#2e9e5b', values: R.rev.map((v, i) => Math.max(0, v - R.exp[i])) }], e0)}</div>
    <div class="card"><h3>Come hai incassato</h3>${svgDonut([{ l: 'Contanti', v: R.cash.contanti, c: '#2e9e5b' }, { l: 'Bonifico', v: R.cash.bonifico, c: '#0e3b4f' }, { l: 'Booking', v: R.cash.booking, c: '#1a56a5' }].filter(x => x.v > 0), e0)}${R.tax ? `<div class="mut" style="margin-top:6px">Tassa di soggiorno raccolta: ${eur(R.tax)}</div>` : ''}</div></div>
    <div class="seg" style="margin:4px 0 12px">${[['incassi', 'Incassi'], ['spese', 'Spese'], ['mesi', 'Mese per mese']].map(([k, l]) => `<button data-ctab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'incassi') {
    const [Y, M] = UI.incMonth.split('-').map(Number);
    const prev = fd(Date.UTC(Y, M - 2, 1)).slice(0, 7), next = fd(Date.UTC(Y, M, 1)).slice(0, 7);
    const l = monthBookings(UI.incMonth), tot = l.reduce((s, b) => s + (Number(b.total) || 0), 0);
    const inc = b => (b.balancePaid ? Number(b.total) || 0 : (b.depositPaid ? Number(b.deposit) || 0 : 0));
    const got = l.reduce((s, b) => s + inc(b), 0);
    const open = S.bookings.filter(b => active(b) && (b.source === 'direct' || b.source === 'whatsapp') && b.total && !b.balancePaid);
    body = `<div class="card"><div class="row" style="margin-bottom:10px"><h3 style="margin:0;margin-right:auto">Incassi di ${MESI[M - 1]} ${Y}</h3><button data-inc="${prev}">«</button><button data-inc="${next}">»</button></div>
      <div class="mut" style="margin-bottom:8px">Totale ${eur(tot)} · incassato ${eur(got)} · da incassare <b>${eur(tot - got)}</b> (per arrivi del mese)</div>
      <table><tr><th>Ospite</th><th>Alloggio</th><th>Periodo</th><th>Totale</th><th>Acconto</th><th>Saldo</th></tr>${l.map(b => `<tr><td><a href="#" data-edit="${b.id}">${esc(b.guest || '—')}</a></td><td>${esc((unitOf(b.unitId) || {}).name)}</td><td>${itDate(b.in)} → ${itDate(b.out)}</td><td>${eur(b.total)}</td><td>${b.source === 'ical' ? '—' : b.depositPaid ? '✔ ricevuto' : 'da ricevere'}</td><td>${b.source === 'ical' ? 'tramite Booking' : b.balancePaid ? '✔ incassato' : 'da incassare'}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Nessuna prenotazione in questo mese.</td></tr>'}</table>
      <p><button data-act="csv">Esporta mese in CSV</button></p></div>
      ${open.length ? `<div class="card"><h3>Saldi ancora aperti (${open.length})</h3><table>${open.map(b => `<tr><td><a href="#" data-edit="${b.id}">${esc(b.guest || '—')}</a></td><td>${itDate(b.in)} → ${itDate(b.out)}</td><td style="text-align:right">${eur(b.total)}</td><td>${b.depositPaid ? '✔ acconto' : 'acconto da ricevere'}</td></tr>`).join('')}</table></div>` : ''}
      ${bookingAdjCard(Y)}`;
  } else if (tab === 'spese') {
    const l = S.expenses.filter(e => e.date.slice(0, 4) === String(UI.year) && (!UI.runit || e.unitId === UI.runit)).sort((x, y) => y.date.localeCompare(x.date));
    body = `<div class="grid g2" style="grid-template-columns:1fr 2fr"><div class="card"><h3>Per categoria</h3>${R.catTot.length ? svgHBars([...R.catTot].sort((x, y) => y.v - x.v), e0) : '<p class="mut">Nessuna spesa.</p>'}</div>
      <div class="card"><h3>Elenco spese</h3><table><tr><th>Data</th><th>Categoria</th><th>Descrizione</th><th>Alloggio</th><th style="text-align:right">Importo</th></tr>${l.map(e => `<tr><td>${itDate(e.date)}</td><td>${esc(e.cat)}</td><td><a href="#" data-x="expedit:${e.id}">${esc(e.desc || '—')}</a></td><td>${esc((unitOf(e.unitId) || {}).name || 'Generale')}</td><td style="text-align:right">${eur(e.amount)}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Nessuna spesa registrata.</td></tr>'}</table>
      <p><button data-act="csvexp">Esporta spese in CSV</button></p></div></div>`;
  } else {
    body = `<div class="card"><table><tr><th>Mese</th><th>Prenotazioni</th><th>Notti</th><th>Occupazione</th><th style="text-align:right">Ricavi</th><th style="text-align:right">Spese</th><th style="text-align:right">Utile</th></tr>${MS.map((m, i) => `<tr><td>${MESI[i]}</td><td>${R.cnt[i]}</td><td>${R.nights[i]}</td><td>${Math.round(R.occ[i])}%</td><td style="text-align:right">${eur(R.rev[i])}</td><td style="text-align:right">${eur(R.exp[i])}</td><td style="text-align:right">${eur(R.rev[i] - R.exp[i])}</td></tr>`).join('')}<tr><th>Totale</th><th>${R.nBook}</th><th>${R.nightsTot}</th><th></th><th style="text-align:right">${eur(R.tot)}</th><th style="text-align:right">${eur(R.expTot)}</th><th style="text-align:right">${eur(prof)}</th></tr></table><p><button data-act="csvreport">Esporta report CSV</button></p></div>${bookingAdjCard(UI.year)}`;
  }
  view.innerHTML = head + body;
}

/* ---------- gestione eventi nuove viste ---------- */
function csvOut(rows) { return '﻿' + rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n'); }
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-x],[data-act=csvexp],[data-act=csvreport]'); if (!t) return;
  const d = t.dataset;
  if (d.x) {
    e.preventDefault();
    const [k, v] = [d.x.split(':')[0], d.x.split(':').slice(1).join(':')];
    if (k === 'year') { UI.year = Number(v); render(); }
    else if (k === 'expnew') openExpense(null);
    else if (k === 'expedit') openExpense(v);
    return;
  }
  if (d.act === 'csvexp') { const rows = [['Data', 'Categoria', 'Descrizione', 'Alloggio', 'Importo']].concat(S.expenses.filter(x => x.date.slice(0, 4) === String(UI.year)).sort((a, b) => a.date.localeCompare(b.date)).map(x => [x.date, x.cat, x.desc, (unitOf(x.unitId) || {}).name || 'Generale', x.amount])); const p = await api.exportFile(csvOut(rows), 'spese-' + UI.year + '.csv'); if (p) toast('CSV salvato'); }
  if (d.act === 'csvreport') { const R = reportData(UI.year, UI.runit); const rows = [['Mese', 'Prenotazioni', 'Notti', 'Occupazione %', 'Ricavi', 'Spese', 'Utile']].concat(MESI.map((m, i) => [m, R.cnt[i], R.nights[i], Math.round(R.occ[i]), R.rev[i], R.exp[i], R.rev[i] - R.exp[i]])).concat([['Totale', R.nBook, R.nightsTot, '', R.tot, R.expTot, R.tot - R.expTot]]); const p = await api.exportFile(csvOut(rows), 'report-' + UI.year + '.csv'); if (p) toast('CSV salvato'); }
});
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset && el.dataset.x; if (!k) return;
  if (k === 'punit') { UI.punit = el.value; render(); }
  if (k === 'runit') { UI.runit = el.value; render(); }
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-upd]'); if (!t) return;
  const k = t.dataset.upd;
  if (k === 'check') api.updCheck();
  if (k === 'download') { UPD = { s: 'progress', pct: 0 }; render(); api.updDownload(); }
  if (k === 'install') { await api.save(S, S.settings.backupDir); api.updInstall(); }
});

document.addEventListener('click', e => {
  const t = e.target.closest('[data-calview]'); if (!t) return;
  S.settings.calView = t.dataset.calview; save(); render();
});


/* ---------- import fatture e riepiloghi Booking (PDF) ---------- */
const KIND_ADJ = { ritenuta: 'Ritenuta per locazione breve', correzione: 'Correzione del pagamento', rettifica: 'Rettifica commissione', altro: 'Altro movimento' };
function pianoBooking(docs) {
  const used = new Set(), piano = { fatture: [], pagamenti: [], altri: [] };
  docs.forEach(d => {
    if (d.kind === 'fattura') piano.fatture.push({ d, dup: S.expenses.some(e => e.ref === 'bkfat:' + d.numero) });
    else if (d.kind === 'pagamenti') {
      const righe = d.righe.map(r => {
        if (r.tipo === 'prenotazione') {
          const dup = S.bookings.find(b => b.bk && b.bk.res === r.num);
          if (dup) return { r, st: 'dup', b: dup };
          const b = S.bookings.find(x => active(x) && (x.source === 'ical' || x.source === 'booking') && x.in === r.in && x.out === r.out && !x.bk && !used.has(x.id));
          if (b) { used.add(b.id); return { r, st: 'match', b }; }
          return { r, st: 'none' };
        }
        const dup = (S.bkAdj || []).some(x => x.ref === r.num && x.kind === r.tipo && x.date === r.pay);
        return { r, st: dup ? 'dup' : 'adj' };
      });
      piano.pagamenti.push({ d, righe });
    } else piano.altri.push(d);
  });
  return piano;
}
async function importaBooking() {
  const docs = await api.importBookingPdf(); if (!docs) return;
  const piano = pianoBooking(docs), dlg = document.getElementById('dlg');
  let nE = 0, nB = 0, nA = 0, lordo = 0, nDup = 0;
  piano.fatture.forEach(f => { if (f.dup) nDup++; else nE++; });
  piano.pagamenti.forEach(p => p.righe.forEach(x => { if (x.st === 'match') { nB++; lordo += x.r.gross || 0; } else if (x.st === 'adj') nA++; else if (x.st === 'dup') nDup++; }));
  const tot = nE + nB + nA;
  const stato = { match: x => `<span class="okc">✔ abbinata: ${esc((unitOf(x.b.unitId) || {}).name)}</span>${x.b.total && Number(x.b.total) !== x.r.gross ? ` <span class="mut">(importo prima: ${eur(x.b.total)})</span>` : ''}`, dup: () => '<span class="mut">già importata</span>', none: () => '<span class="warnc">non nel calendario: saltata</span>', adj: () => '<span class="okc">✔ verrà registrata</span>' };
  const bloccoF = piano.fatture.map(({ d, dup }) => `<div class="card" style="margin:0 0 10px"><h3>Fattura commissioni · n. ${esc(d.numero)}</h3><table>
    <tr><td>Periodo (data di partenza degli ospiti)</td><td style="text-align:right">${itDate(d.da)} → ${itDate(d.a)}</td></tr>
    <tr><td>Commissioni${d.vendute != null ? ` sul venduto di ${eur(d.vendute)}` : ''}</td><td style="text-align:right">${eur(d.commissione)}</td></tr>
    <tr><td>Costo di transazione</td><td style="text-align:right">${eur(d.transazione)}</td></tr><tr><td>IVA</td><td style="text-align:right">${eur(d.iva)}</td></tr>
    <tr><td><b>Totale (spesa)</b></td><td style="text-align:right"><b>${eur(d.totale)}</b></td></tr></table>
    <p class="mut" style="margin:8px 0 0">${dup ? 'Già importata in precedenza: viene saltata.' : `Verrà registrata come spesa «Commissioni Booking» del ${itDate(d.a)}.`}</p></div>`).join('');
  const bloccoP = piano.pagamenti.map(({ d, righe }) => `<div class="card" style="margin:0 0 10px"><h3>Riepilogo pagamenti · ${esc(d.mese || '')}</h3>
    <p class="${d.quadra ? 'okc' : 'warnc'}" style="margin:0 0 8px">${d.quadra ? `✔ Controllo: la somma delle righe coincide con il totale del PDF (${eur(d.totale)})` : `⚠ La somma delle righe (${eur(d.somma)}) non coincide con il totale del PDF (${eur(d.totale)}): controlla con attenzione`}</p>
    <table><tr><th>Riga</th><th>Periodo</th><th style="text-align:right">Lordo</th><th style="text-align:right">Commissioni</th><th style="text-align:right">Netto</th><th>Esito</th></tr>${righe.map(x => { const r = x.r; const com = (Math.abs(r.comm || 0) + Math.abs(r.tx || 0) + Math.abs(r.vat || 0)); return `<tr><td>${r.tipo === 'prenotazione' ? esc(r.guest || r.num) : esc(KIND_ADJ[r.tipo] || r.tipologia)}</td><td>${r.in ? itDate(r.in) + ' → ' : ''}${r.out ? itDate(r.out) : ''}</td><td style="text-align:right">${r.gross != null ? eur(r.gross) : '—'}</td><td style="text-align:right">${r.gross != null ? eur(-com) : '—'}</td><td style="text-align:right">${eur(r.net)}</td><td>${stato[x.st](x)}</td></tr>`; }).join('')}</table></div>`).join('');
  const bloccoA = piano.altri.length ? `<div class="err">File non riconosciuti: ${piano.altri.map(d => esc(d.name) + (d.msg ? ' (' + esc(d.msg) + ')' : '')).join(', ')}. Servono la fattura mensile o il «Riepilogo pagamenti» scaricati dall'extranet di Booking.</div>` : '';
  dlg.innerHTML = `<form method="dialog" id="bkf"><div class="h">Importa da Booking · anteprima</div><div class="b" style="max-height:62vh;overflow:auto">${bloccoA}${bloccoF}${bloccoP}
    <div class="card" style="margin:0"><b>Cosa verrà registrato</b><ul style="margin:6px 0 0 18px"><li>${nE} spes${nE === 1 ? 'a' : 'e'} di commissioni (da fattura)</li><li>${nB} prenotazion${nB === 1 ? 'e' : 'i'} con l'incasso lordo di ${eur(lordo)}</li><li>${nA} moviment${nA === 1 ? 'o' : 'i'} (ritenute, correzioni, rettifiche)</li>${nDup ? `<li class="mut">${nDup} già present${nDup === 1 ? 'e' : 'i'}: saltat${nDup === 1 ? 'a' : 'e'}</li>` : ''}</ul>
    <p class="mut" style="margin:8px 0 0">Le commissioni delle singole prenotazioni non vengono contate una seconda volta: come spesa vale solo la fattura mensile. Le ritenute non sono spese: restano come movimenti a parte.</p>
    <label class="chip" style="margin-top:8px"><input type="checkbox" id="bknomi" checked> Salva i nomi degli ospiti nelle prenotazioni abbinate</label></div></div>
    <div class="ft"><button type="button" id="bkno">Annulla</button><button type="submit" class="pri" ${tot ? '' : 'disabled'}>Importa</button></div></form>`;
  dlg.querySelector('#bkno').onclick = () => dlg.close();
  dlg.querySelector('#bkf').onsubmit = ev => {
    ev.preventDefault(); const nomi = dlg.querySelector('#bknomi').checked; S.bkAdj = S.bkAdj || [];
    piano.fatture.forEach(({ d, dup }) => { if (!dup) S.expenses.push({ id: uid(), date: d.a, cat: 'Commissioni Booking', desc: `Fattura Booking n. ${d.numero} (${itDate(d.da)} – ${itDate(d.a)})`, amount: d.totale, unitId: '', ref: 'bkfat:' + d.numero }); });
    piano.pagamenti.forEach(p => p.righe.forEach(({ r, st, b }) => {
      if (st === 'match') { b.total = r.gross; b.bk = { res: r.num, gross: r.gross, comm: Math.abs(r.comm || 0), tx: Math.abs(r.tx || 0), vat: Math.abs(r.vat || 0), net: r.net, pay: r.pay }; if (nomi && !b.guest && r.guest) b.guest = r.guest; }
      else if (st === 'adj') S.bkAdj.push({ id: uid(), ref: r.num, kind: r.tipo, amount: r.net, date: r.pay, rif: r.out || '' });
    }));
    save(); dlg.close(); render(); toast(`Importato: ${nE} spese, ${nB} prenotazioni, ${nA} movimenti`);
  };
  dlg.showModal();
}
function bookingAdjCard(year) {
  const l = (S.bkAdj || []).filter(x => x.date.slice(0, 4) === String(year)).sort((a, b) => b.date.localeCompare(a.date));
  if (!l.length) return '';
  const sum = k => l.filter(x => x.kind === k).reduce((s, x) => s + x.amount, 0);
  return `<div class="card"><h3>Movimenti Booking ${year}: ritenute e correzioni</h3><table><tr><td>Ritenute per locazione breve trattenute</td><td style="text-align:right">${eur(sum('ritenuta'))}</td></tr><tr><td>Correzioni e rettifiche</td><td style="text-align:right">${eur(sum('correzione') + sum('rettifica') + sum('altro'))}</td></tr></table>
  <p class="mut" style="margin:8px 0 0">La ritenuta è un'imposta già trattenuta da Booking, non una spesa: per come usarla in dichiarazione chiedi al tuo commercialista.</p></div>`;
}
document.addEventListener('click', e => {
  const SS = e.target.closest('[data-ssel]'); if (SS) { UI.setsec = SS.dataset.ssel; render(); return; }
  const AS = e.target.closest('[data-asel]'); if (AS) { UI.aunit = Number(AS.dataset.asel); render(); return; }
  const AT = e.target.closest('[data-atab]'); if (AT) { UI.atab = AT.dataset.atab; render(); return; }
  const CT = e.target.closest('[data-ctab]'); if (CT) { UI.ctab = CT.dataset.ctab; render(); return; }
  const L = e.target.closest('[data-lst]');
  if (L) {
    const [k, i, j] = L.dataset.lst.split(':'), u = S.units[Number(i)]; u.listino = u.listino || [];
    if (k === 'add') { const last = u.listino[u.listino.length - 1]; const da = last && last.a ? addDays(last.a, 1) : todayStr(); u.listino.push({ id: uid(), da, a: addDays(da, 29), price: u.price || '', extra: '' }); }
    if (k === 'del') u.listino.splice(Number(j), 1);
    if (k === 'sort') u.listino.sort((x, y) => (x.da || '').localeCompare(y.da || ''));
    save(); render(); return;
  }
  if (e.target.closest('[data-act=impbk]')) importaBooking();
  if (e.target.closest('[data-act=gobackup]')) { UI.view = 'impostazioni'; UI.setsec = 'bkp'; render(); const c = document.getElementById('bkcard'); if (c) { c.scrollIntoView({ block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 2200); } }
});

/* selezione rapida arrivo/partenza nel calendario a mese */
document.addEventListener('click', e => {
  if (e.target.closest('[data-selcancel]')) { UI.sel = null; render(); return; }
  let c = e.target.closest('[data-mc]'); if (!c) return;
  if (e.target.closest('.bar')) {
    if (!UI.sel) return;
    const hit = [...c.closest('tr').querySelectorAll('td[data-mc]')].find(td => { const r = td.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
    if (hit) c = hit;
    e.stopImmediatePropagation(); e.preventDefault();
  }
  const [unit, day, mainId, startable] = c.dataset.mc.split('|'), sel = UI.sel;
  if (sel && sel.unit === unit && day === sel.day) { UI.sel = null; render(); return; }
  if (sel && sel.unit === unit && day > sel.day) {
    if (overlapsList(unit, sel.day, day, null).length) { toast('Date non libere: tra arrivo e partenza c\'è già una prenotazione.'); return; }
    const pre = { unitId: unit, in: sel.day, out: day };
    UI.sel = null; render(); openBooking(null, pre); return;
  }
  if (startable === '1') { UI.sel = { unit, day }; render(); return; }
  if (mainId) openBooking(mainId);
}, true);
document.addEventListener('mouseover', e => {
  if (!UI.sel) return;
  const c = e.target.closest('[data-mc]'); if (!c) return;
  const day = c.dataset.d, unit = c.dataset.u;
  document.querySelectorAll('[data-mc].sel').forEach(x => x.classList.remove('sel'));
  const info = document.getElementById('selinfo');
  if (unit !== UI.sel.unit || day <= UI.sel.day) { if (info) info.textContent = ''; return; }
  document.querySelectorAll(`[data-mc][data-u="${unit}"]`).forEach(x => { if (x.dataset.d >= UI.sel.day && x.dataset.d <= day) x.classList.add('sel'); });
  const n = nightsBetween(UI.sel.day, day); if (info) info.textContent = `→ partenza ${itDate(day)}: ${n} nott${n === 1 ? 'e' : 'i'} (${n + 1} giorni)`;
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && UI.sel && !document.getElementById('dlg').open) { UI.sel = null; render(); } });

/* ---------- avvio ---------- */
(async function start() {
  let loaded = await api.load();
  if (!loaded && await api.legacyFound()) {
    if (confirm('Sono stati trovati dati di una versione precedente di questo programma (prenotazioni e impostazioni).\n\nOK = importali\nAnnulla = parti da zero')) loaded = await api.legacyImport();
  }
  S = loaded && loaded.units ? loaded : defaultState();
  if (!S.settings || !S.settings.backupDir) { try { const bd = await api.defaultBackup(); if (bd) { S.settings = S.settings || {}; S.settings.backupDir = bd; } } catch (_) {} }
  S.settings = Object.assign(defaultState().settings, S.settings); delete S.settings.sync; if (!Array.isArray(S.settings.tplOrder)) S.settings.tpl = Object.assign({}, DEFAULT_TPL, S.settings.tpl); if (!S.settings.tplNames || typeof S.settings.tplNames !== 'object') S.settings.tplNames = {};
  S.settings.brand = Object.assign(defaultState().settings.brand, S.settings.brand);
  if (!Array.isArray(S.settings.links)) S.settings.links = defaultLinks();
  S.settings.links.forEach(x => { if (!x.id) x.id = 'l' + uid(); if (!x.rem || typeof x.rem !== 'object') x.rem = { on: false, date: '', time: '09:00', repeat: '' }; });
  { const td = Number(S.settings.taxDay); if (td >= 1 && td <= 31) { const x = S.settings.links[2]; if (x && !x.rem.on && !x.rem.date) { const t = todayStr(), Y = +t.slice(0, 4), M = +t.slice(5, 7); let d = Y + '-' + p2(M) + '-' + p2(Math.min(td, new Date(Y, M, 0).getDate())); if ((S.settings.notifOff || {})['tax:' + t.slice(0, 7)]) { const m2 = M === 12 ? 1 : M + 1, y2 = M === 12 ? Y + 1 : Y; d = y2 + '-' + p2(m2) + '-' + p2(Math.min(td, new Date(y2, m2, 0).getDate())); } x.rem = { on: true, date: d, time: '09:00', repeat: 'month' }; } S.settings.taxDay = ''; } }
  S.bookings.forEach(b => { if (b.source === 'whatsapp') b.source = 'direct'; });
  S.units.forEach(u => { ensureCals(u); if (!Array.isArray(u.listino)) { u.listino = seasonsOf(u).map(s => ({ id: uid(), da: s[0], a: s[1], price: s[2], extra: '' })); u.seasons = ''; } if (u.incl == null) u.incl = 2; if (u.extra == null) u.extra = 0; });
  S.quotes = S.quotes || []; S.expenses = S.expenses || []; S.bkAdj = S.bkAdj || []; S.receipts = S.receipts || []; S.messages = S.messages || []; S.contractLog = S.contractLog || [];
  { const d = defaultRcp(), r = S.settings.rcp = Object.assign(d, S.settings.rcp || {}); if (!Array.isArray(r.causali) || !r.causali.length) r.causali = d.causali; } S.del = S.del || []; S.sync = S.sync || {};
  S.bookings.forEach(b => { if (b.receiptNo && !S.receipts.some(r => r.no === b.receiptNo)) S.receipts.push({ id: 'rc-' + b.id, no: b.receiptNo, date: b.receiptDate || todayStr(), bookingId: b.id, guest: b.guest || '', unitId: b.unitId, in: b.in, out: b.out, amount: legacyPaid(b), note: 'Pagamento soggiorno' }); });
  S.bookings.forEach(b => { if (b.source === 'ical' && b.uid && b.id !== SyncCore.icalId(b.unitId, b.uid)) b.id = SyncCore.icalId(b.unitId, b.uid); }); // stesso id su ogni PC
  UI.snap = SyncCore.stamp(S, null);
  if (!loaded) save();
  APPVER = await api.version();
  api.onUpd(p => { UPD = p; const imp = ['available', 'progress', 'ready'].includes(p.s) || UI.view === 'impostazioni'; if (imp && !document.getElementById('dlg').open && !(UI.view === 'impostazioni' && document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) render(); });
  render();
  setTimeout(() => api.updCheck(), 4000);
  setInterval(() => { if (UPD.s !== 'progress' && UPD.s !== 'ready') api.updCheck(); }, 6 * 3600 * 1000);
  syncAll(false);
  setInterval(() => syncAll(false), 15 * 60 * 1000);
  if (typeof syncStart === 'function') syncStart();
  UI.lkSig = linkDue().map(x => x.key).join('|');
  setInterval(() => {
    const due = linkDue(), sig = due.map(x => x.key).join('|'); if (sig === UI.lkSig) return;
    const fresh = due.filter(x => !(UI.lkSig || '').split('|').includes(x.key)); UI.lkSig = sig;
    if (fresh.length) toast('⏰ Promemoria: ' + fresh.map(x => x.name).join(', '));
    const busy = document.getElementById('dlg').open || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (!busy) render(); else UI.refreshPending = true;
  }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAll(false); });
})();

document.addEventListener('click', e => {
  const b = e.target.closest('[data-wa]'); if (!b) return; e.preventDefault();
  if (b.dataset.wa === 'add') { const k = 'm' + uid(); tplKeys(); S.settings.tpl[k] = ''; S.settings.tplOrder.push(k); S.settings.tplNames[k] = 'Nuovo messaggio'; save(); render(); toast('Messaggio aggiunto in fondo: scrivi titolo e testo'); setTimeout(() => { const c = document.querySelector('[data-wk="' + k + '"]'); if (c) { c.scrollIntoView({ block: 'center' }); const t = c.querySelector('textarea'); if (t) t.focus(); } }, 50); return; }
  const card = b.closest('[data-wk]'), k = card && card.dataset.wk, ta = card && card.querySelector('textarea');
  if (!ta) return;
  if (b.dataset.wa === 'del') { if (!confirm('Elimino il messaggio «' + tplName(k) + '»?')) return; tplKeys(); delete S.settings.tpl[k]; delete S.settings.tplNames[k]; S.settings.tplOrder = S.settings.tplOrder.filter(x => x !== k); save(); render(); toast('Messaggio eliminato'); return; }
  if (b.dataset.wa === 'tok') { const a = ta.selectionStart, z = ta.selectionEnd, ins = '{' + b.dataset.k + '}'; ta.value = ta.value.slice(0, a) + ins + ta.value.slice(z); ta.selectionStart = ta.selectionEnd = a + ins.length; ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  else if (b.dataset.wa === 'prev') {
    const pv = card.querySelector('[data-wa-pv]'), u = S.units.find(x => x.active) || S.units[0] || {};
    const d = new Date(), iso = x => new Date(d.getTime() + x * 864e5).toISOString().slice(0, 10);
    const ex = { id: 'x', unitId: u.id, guest: 'Mario Rossi', in: iso(30), out: iso(32), guests: 2, total: 300, deposit: 90 };
    pv.hidden = !pv.hidden; pv.textContent = fill(ta.value, ex);
  }
  else if (b.dataset.wa === 'reset') { if (!DEFAULT_TPL[k] || !confirm('Sostituisco il testo con quello di esempio del programma?')) return; ta.value = DEFAULT_TPL[k]; ta.dispatchEvent(new Event('input', { bubbles: true })); }
});
