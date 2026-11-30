'use strict';
/* Pagina Reception per il telefono: viene servita dallo script Google (stesso indirizzo del collegamento). Calendario, elenco, nuova prenotazione, elimina. */
const MOBILE_HTML = String.raw`<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0a0f1c"><title>Reception</title>
<style>
:root{--bg:#0a0f1c;--p:#111a2c;--p2:#162238;--line:rgba(255,255,255,.1);--ink:#e8eef7;--mut:#8fa3b8;--acc:#22d3ee;--dir:#10b981;--bk:#3b82f6;--blk:#5b6677;--red:#ef4444}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{padding:0 0 calc(76px + env(safe-area-inset-bottom));min-height:100vh;background:radial-gradient(900px 400px at 80% -10%,rgba(124,92,240,.16),transparent),var(--bg)}
header{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top)) 16px 10px;background:rgba(10,15,28,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
header b{font-size:18px;flex:1}button{font:inherit;color:inherit}
.ib{width:38px;height:38px;border-radius:11px;border:1px solid var(--line);background:var(--p);font-size:18px}
main{padding:14px 14px 0}
.chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chip{flex:none;padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:var(--p);color:var(--mut);font-size:13px}.chip.on{color:#fff;border-color:rgba(34,211,238,.6);background:linear-gradient(135deg,rgba(34,211,238,.2),rgba(124,92,240,.2))}
.mh{display:flex;align-items:center;justify-content:space-between;margin:4px 0 10px}.mh b{font-size:17px;text-transform:capitalize}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.wd{font-size:11px;color:var(--mut);text-align:center;padding:2px 0}
.d{aspect-ratio:1;border-radius:9px;border:1px solid var(--line);background:var(--p);position:relative;display:flex;align-items:flex-start;justify-content:flex-start;padding:4px 5px;font-size:12px;color:var(--mut);overflow:hidden}
.d.o{opacity:.25}.d.t{border-color:var(--acc);color:#fff}.d span{position:relative;z-index:1}.d.f{color:#fff;font-weight:600}
.leg{display:flex;gap:12px;font-size:12px;color:var(--mut);margin:12px 2px 0;flex-wrap:wrap}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.card{background:var(--p);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:10px;display:block;width:100%;text-align:left}
.card .r{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.card small{color:var(--mut)}
.tag{display:inline-block;font-size:11px;padding:2px 8px;border-radius:999px;color:#fff}
nav{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(10,15,28,.95);backdrop-filter:blur(8px);border-top:1px solid var(--line);z-index:6}
nav button{flex:1;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--p);color:var(--mut);font-weight:600}nav button.on{color:#fff;border-color:rgba(34,211,238,.6);background:linear-gradient(135deg,rgba(34,211,238,.2),rgba(124,92,240,.2))}
nav .add{flex:none;width:54px;color:#fff;background:linear-gradient(135deg,#22a7e8,#7c5cf0);border:0;font-size:22px}
#sh{position:fixed;inset:0;z-index:20;display:none;background:rgba(0,0,0,.6)}#sh.on{display:flex;align-items:flex-end}
.sheet{width:100%;max-height:92vh;overflow:auto;background:var(--p2);border-radius:20px 20px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom));border-top:1px solid var(--line)}
.sheet h3{margin:0 0 12px;font-size:18px}label{display:block;font-size:12px;color:var(--mut);margin:10px 0 4px}
input,select{width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line);background:#0b1322;color:var(--ink);font:inherit;min-height:44px}
.seg{display:flex;gap:6px}.seg button{flex:1;padding:10px 4px;border-radius:11px;border:1px solid var(--line);background:#0b1322;color:var(--mut)}.seg button.on{color:#fff;border-color:rgba(34,211,238,.6);background:rgba(34,211,238,.15)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.btn{width:100%;padding:13px;border-radius:12px;border:0;font-weight:700;margin-top:14px;background:linear-gradient(135deg,#22a7e8,#7c5cf0);color:#fff}.btn.g{background:var(--p);border:1px solid var(--line);font-weight:600}.btn.d{background:rgba(239,68,68,.14);color:#f87171;border:1px solid rgba(239,68,68,.4)}
.err{background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4);color:#fca5a5;border-radius:11px;padding:9px 12px;margin-top:10px;font-size:13px}
.row2{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)}.row2 span:first-child{color:var(--mut)}.row2 a{color:var(--acc)}
.top{position:fixed;left:14px;right:14px;top:calc(64px + env(safe-area-inset-top));z-index:30;padding:10px 14px;border-radius:12px;background:#1c2a44;border:1px solid var(--line);display:none;font-size:14px}.top.on{display:block}
.empty{color:var(--mut);text-align:center;padding:28px 10px}
</style></head><body>
<header><b>Reception</b><button class="ib" id="rf" title="Aggiorna">↻</button></header>
<div class="top" id="toast"></div>
<main id="m"></main>
<nav><button data-t="cal" class="on">Calendario</button><button data-t="list">Prenotazioni</button><button class="add" id="add">+</button></nav>
<div id="sh"><div class="sheet" id="sc"></div></div>
<script>
var K = '__K__';
var COL = { direct: '#10b981', booking: '#3b82f6', ical: '#3b82f6', whatsapp: '#10b981', block: '#5b6677' };
var LAB = { direct: 'Diretta', booking: 'Booking', ical: 'Booking', whatsapp: 'Diretta', block: 'Chiusura' };
var U = [], B = {}, srv = 0, tab = 'cal', unit = '', month = '', busy = false;
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function p2(n) { return String(n).padStart(2, '0'); }
function fd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function pd(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
function addD(s, n) { var d = pd(s); d.setDate(d.getDate() + n); return fd(d); }
function nights(a, b) { return Math.round((pd(b) - pd(a)) / 864e5); }
function it(s) { var a = s.split('-'); return a[2] + '/' + a[1] + '/' + a[0]; }
var today = fd(new Date()); month = today.slice(0, 7);
function toast(t) { var e = $('toast'); e.textContent = t; e.className = 'top on'; clearTimeout(toast.t); toast.t = setTimeout(function () { e.className = 'top'; }, 2600); }
function call(q) {
  if (!(window.google && google.script && google.script.run)) { // aperta dalla rete locale (dal PC), non da Google
    return fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ t: K }, q)) })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.err || 'errore'); return j; })
      .catch(function (e) { throw new Error(e && e.message || 'nessuna connessione'); });
  }
  return new Promise(function (ok, ko) {
    google.script.run.withSuccessHandler(function (r) { try { var j = JSON.parse(r); j.ok ? ok(j) : ko(new Error(j.err || 'errore')); } catch (e) { ko(e); } })
      .withFailureHandler(function (e) { ko(new Error(e && e.message || 'nessuna connessione')); }).api(K, JSON.stringify(q));
  });
}
function apply(recs) {
  recs.forEach(function (r) {
    if (r.c === 'units') { U = U.filter(function (x) { return x.id !== r.id; }); if (!r.del) { try { U.push(JSON.parse(r.d)); } catch (e) {} } }
    else if (r.c === 'bookings') { if (r.del) delete B[r.id]; else { try { var o = JSON.parse(r.d); o.upd = r.upd; B[r.id] = o; } catch (e) {} } }
  });
}
function load(full) {
  if (busy) return Promise.resolve(); busy = true; $('rf').style.opacity = .5;
  return call({ a: 'sync', since: full ? 0 : Math.max(0, srv - 1500), recs: [], light: 1 }).then(function (j) { apply(j.recs || []); srv = j.srv; draw(); })
    .catch(function (e) { toast('Non aggiornato: ' + e.message); }).then(function () { busy = false; $('rf').style.opacity = 1; });
}
function units() { return U.filter(function (u) { return u.active !== false; }); }
function act() { return Object.keys(B).map(function (k) { return B[k]; }).filter(function (b) { return b.status !== 'cancelled'; }); }
function colOf(b) { return COL[b.source] || COL.direct; }
function draw() {
  var us = units(); if (!unit || !us.some(function (u) { return u.id === unit; })) unit = us.length ? us[0].id : '';
  $('m').innerHTML = tab === 'cal' ? vCal(us) : vList(us);
}
function vCal(us) {
  if (!us.length) return '<div class="empty">Nessun alloggio: aprilo prima dal programma sul PC.</div>';
  var a = month.split('-'), y = +a[0], m = +a[1] - 1, first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  var bs = act().filter(function (b) { return b.unitId === unit; });
  var h = '<div class="chips">' + us.map(function (u) { return '<button class="chip ' + (u.id === unit ? 'on' : '') + '" data-u="' + esc(u.id) + '">' + esc(u.name) + '</button>'; }).join('') + '</div>';
  h += '<div class="mh"><button class="ib" data-m="-1">‹</button><b>' + first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) + '</b><button class="ib" data-m="1">›</button></div><div class="grid">';
  ['L', 'M', 'M', 'G', 'V', 'S', 'D'].forEach(function (x) { h += '<div class="wd">' + x + '</div>'; });
  for (var i = 0; i < lead; i++) h += '<div></div>';
  for (var d = 1; d <= days; d++) {
    var s = y + '-' + p2(m + 1) + '-' + p2(d), night = null, arr = null, dep = null;
    bs.forEach(function (b) { if (b.in <= s && s < b.out) night = b; if (b.in === s) arr = b; if (b.out === s) dep = b; });
    var bg = '', full = false;
    if (night && !arr) { bg = colOf(night); full = true; }
    else if (arr && dep) bg = 'linear-gradient(135deg,' + colOf(dep) + ' 48%,#0a0f1c 48%,#0a0f1c 52%,' + colOf(arr) + ' 52%)';
    else if (arr) bg = 'linear-gradient(135deg,transparent 48%,#0a0f1c 48%,#0a0f1c 52%,' + colOf(arr) + ' 52%)';
    else if (dep) bg = 'linear-gradient(135deg,' + colOf(dep) + ' 48%,#0a0f1c 48%,#0a0f1c 52%,transparent 52%)';
    h += '<button class="d ' + (s === today ? 't' : '') + ((night || arr || dep) ? ' f' : '') + '" data-d="' + s + '" style="' + (bg ? 'background:' + bg : '') + '"><span>' + d + '</span></button>';
  }
  h += '</div><div class="leg"><span><i style="background:var(--dir)"></i>Diretta</span><span><i style="background:var(--bk)"></i>Booking</span><span><i style="background:var(--blk)"></i>Chiusura</span></div>';
  return h;
}
function vList(us) {
  var l = act().filter(function (b) { return b.out >= today; }).sort(function (x, y) { return x.in < y.in ? -1 : x.in > y.in ? 1 : 0; });
  if (!l.length) return '<div class="empty">Nessuna prenotazione in programma.</div>';
  return l.map(function (b) {
    var u = U.filter(function (x) { return x.id === b.unitId; })[0] || {};
    return '<button class="card" data-b="' + esc(b.id) + '"><div class="r"><b>' + esc(b.guest || LAB[b.source] || '—') + '</b><span class="tag" style="background:' + colOf(b) + '">' + esc(LAB[b.source] || '') + '</span></div><small>' + esc(u.name || '') + '</small><div class="r" style="margin-top:4px"><span>' + it(b.in) + ' → ' + it(b.out) + '</span><small>' + nights(b.in, b.out) + ' nott' + (nights(b.in, b.out) === 1 ? 'e' : 'i') + '</small></div></button>';
  }).join('');
}
function open(html) { $('sc').innerHTML = html; $('sh').className = 'on'; }
function close() { $('sh').className = ''; }
function detail(id) {
  var b = B[id]; if (!b) return; var u = U.filter(function (x) { return x.id === b.unitId; })[0] || {};
  var r = function (k, v) { return v ? '<div class="row2"><span>' + k + '</span><span>' + v + '</span></div>' : ''; };
  open('<h3>' + esc(b.guest || LAB[b.source] || 'Prenotazione') + ' <span class="tag" style="background:' + colOf(b) + '">' + esc(LAB[b.source] || '') + '</span></h3>' +
    r('Alloggio', esc(u.name || '')) + r('Arrivo', it(b.in)) + r('Partenza', it(b.out)) + r('Notti', nights(b.in, b.out)) + r('Ospiti', esc(b.guests || '')) +
    r('Telefono', b.phone ? '<a href="tel:' + esc(b.phone) + '">' + esc(b.phone) + '</a>' : '') + r('Totale', b.total !== '' && b.total != null ? '€ ' + esc(b.total) : '') + r('Note', esc(b.notes || '')) +
    '<button class="btn d" data-del="' + esc(id) + '">Elimina prenotazione</button><button class="btn g" data-close="1">Chiudi</button>');
}
function dayList(s) {
  var l = act().filter(function (b) { return b.unitId === unit && b.in <= s && s <= b.out; });
  var u = U.filter(function (x) { return x.id === unit; })[0] || {};
  var h = '<h3>' + esc(u.name || '') + ' · ' + it(s) + '</h3>';
  if (!l.length) h += '<div class="empty" style="padding:10px 0">Libero.</div>';
  l.forEach(function (b) { h += '<button class="card" data-b="' + esc(b.id) + '"><div class="r"><b>' + esc(b.guest || LAB[b.source]) + '</b><span class="tag" style="background:' + colOf(b) + '">' + esc(LAB[b.source]) + '</span></div><div>' + it(b.in) + ' → ' + it(b.out) + '</div></button>'; });
  open(h + '<button class="btn" data-new="' + s + '">Nuova prenotazione da qui</button><button class="btn g" data-close="1">Chiudi</button>');
}
var F = { src: 'direct' };
function form(s) {
  var us = units(); F = { src: 'direct' };
  open('<h3>Nuova prenotazione</h3><div class="seg" id="sg"><button data-s="direct" class="on">Diretta</button><button data-s="booking">Booking</button><button data-s="block">Chiusura</button></div>' +
    '<label>Alloggio</label><select id="fu">' + us.map(function (u) { return '<option value="' + esc(u.id) + '"' + (u.id === unit ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('') + '</select>' +
    '<div class="two"><div><label>Arrivo</label><input type="date" id="fi" value="' + (s || today) + '"></div><div><label>Partenza</label><input type="date" id="fo" value="' + addD(s || today, 1) + '"></div></div>' +
    '<div id="fg"><label>Ospite</label><input id="fn" placeholder="Nome e cognome" autocomplete="off"><div class="two"><div><label>Telefono</label><input id="fp" type="tel"></div><div><label>N. ospiti</label><input id="fq" type="number" min="1" inputmode="numeric" value="2"></div></div><label>Totale €</label><input id="ft" type="number" min="0" inputmode="decimal"></div>' +
    '<div id="fe"></div><button class="btn" id="fs">Salva</button><button class="btn g" data-close="1">Annulla</button>');
}
function save() {
  var v = function (id) { return $(id).value; }, b = { unitId: v('fu'), 'in': v('fi'), out: v('fo'), source: F.src, status: 'confirmed', guest: F.src === 'block' ? '' : v('fn').trim(), phone: v('fp').trim(), guests: v('fq') === '' ? '' : Number(v('fq')), total: v('ft') === '' ? '' : Number(v('ft')), notes: '', created: new Date().toISOString() };
  if (F.src === 'block') { b.total = ''; b.guests = ''; b.phone = ''; }
  var er = function (t) { $('fe').innerHTML = '<div class="err">' + esc(t) + '</div>'; };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b['in']) || !/^\d{4}-\d{2}-\d{2}$/.test(b.out) || b.out <= b['in']) return er('Date non valide: la partenza deve essere dopo l\'arrivo.');
  var ov = act().filter(function (x) { return x.unitId === b.unitId && x['in'] < b.out && x.out > b['in']; });
  if (ov.length) return er('Date già occupate (' + (LAB[ov[0].source] || '') + (ov[0].guest ? ' · ' + ov[0].guest : '') + ', ' + it(ov[0]['in']) + ' → ' + it(ov[0].out) + ').');
  b.id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); var now = Date.now(); b.upd = now;
  $('fs').disabled = true; $('fs').textContent = 'Salvo…';
  call({ a: 'sync', since: Math.max(0, srv - 1500), light: 1, recs: [{ c: 'bookings', id: b.id, upd: now, del: 0, d: JSON.stringify(b) }] }).then(function (j) {
    B[b.id] = b; apply(j.recs || []); srv = j.srv; unit = b.unitId; month = b['in'].slice(0, 7); close(); draw(); toast('Prenotazione salvata');
  }).catch(function (e) { $('fs').disabled = false; $('fs').textContent = 'Salva'; er('Non salvata: ' + e.message); });
}
function del(id) {
  var now = Date.now();
  call({ a: 'sync', since: Math.max(0, srv - 1500), light: 1, recs: [{ c: 'bookings', id: id, upd: now, del: 1 }] }).then(function (j) { delete B[id]; apply(j.recs || []); srv = j.srv; close(); draw(); toast('Prenotazione eliminata'); })
    .catch(function (e) { toast('Non eliminata: ' + e.message); });
}
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-t],[data-u],[data-m],[data-d],[data-b],[data-del],[data-new],[data-close],[data-s],#add,#rf,#fs,#sh'); if (!t) return;
  if (t.id === 'sh') { if (e.target === t) close(); return; }
  if (t.dataset.t) { tab = t.dataset.t; document.querySelectorAll('nav [data-t]').forEach(function (x) { x.className = x === t ? 'on' : ''; }); draw(); }
  else if (t.dataset.u) { unit = t.dataset.u; draw(); }
  else if (t.dataset.m) { var a = month.split('-'), d = new Date(+a[0], +a[1] - 1 + (+t.dataset.m), 1); month = d.getFullYear() + '-' + p2(d.getMonth() + 1); draw(); }
  else if (t.dataset.d) dayList(t.dataset.d);
  else if (t.dataset.b) detail(t.dataset.b);
  else if (t.dataset.del) { if (t.dataset.arm) del(t.dataset.del); else { t.dataset.arm = '1'; t.textContent = 'Tocca ancora per confermare'; } }
  else if (t.dataset.new !== undefined) form(t.dataset.new);
  else if (t.dataset.close) close();
  else if (t.dataset.s) { F.src = t.dataset.s; document.querySelectorAll('#sg button').forEach(function (x) { x.className = x === t ? 'on' : ''; }); $('fg').style.display = F.src === 'block' ? 'none' : ''; }
  else if (t.id === 'add') form(''); else if (t.id === 'rf') load(false); else if (t.id === 'fs') save();
});
document.addEventListener('visibilitychange', function () { if (!document.hidden) load(false); });
setInterval(function () { if (!document.hidden && $('sh').className !== 'on') load(false); }, 30000);
load(true);
</script></body></html>`;
if (typeof module !== 'undefined' && module.exports) module.exports = { MOBILE_HTML };
else window.MOBILE_HTML = MOBILE_HTML;
