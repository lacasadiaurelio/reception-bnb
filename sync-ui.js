'use strict';
/* Sincronizzazione facoltativa tra più dispositivi tramite un foglio Google (Apps Script). Dipende da app.js (S, UI, save, render). */
const SYNC = { busy: false, st: 'off', msg: '', last: 0, timer: null };
const SY_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
const syCfg = () => (S && S.settings && S.settings.sync && S.settings.sync.url) ? S.settings.sync : null;
const syTime = t => t ? new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';

function syToken() { const a = new Uint8Array(24); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); }
function syEncode(url, tok) { return 'RCP1.' + btoa(JSON.stringify({ u: url, t: tok })); }
function syDecode(code) {
  try { const m = /^RCP1\.([A-Za-z0-9+/=]+)$/.exec(String(code).trim()); if (!m) return null; const o = JSON.parse(atob(m[1])); return o && SY_URL_RE.test(o.u) && /^[0-9a-f]{32,}$/.test(o.t) ? { url: o.u, tok: o.t } : null; } catch (e) { return null; }
}
async function syPost(url, tok, body) {
  const r = await api.syncCall(url, JSON.stringify(Object.assign({ t: tok }, body)));
  if (!r || !r.ok) throw new Error((r && (r.error || ('risposta ' + r.status))) || 'nessuna risposta');
  let j; try { j = JSON.parse(r.text); } catch (e) { throw new Error('risposta non valida: controlla che l\'app web sia pubblicata per "Chiunque"'); }
  if (!j.ok) throw new Error(j.err || 'errore');
  return j;
}
function syRemote(recs) {
  const R = { del: [], settings: null, settingsUpd: 0 }; SyncCore.COLL.forEach(c => { R[c] = []; });
  recs.forEach(r => {
    if (r.c === 'settings') { if (!r.del && r.d) { R.settings = JSON.parse(r.d); R.settingsUpd = r.upd; } return; }
    if (r.del) R.del.push({ c: r.c, id: r.id, upd: r.upd });
    else if (R[r.c]) { const o = JSON.parse(r.d); o.upd = r.upd; R[r.c].push(o); }
  });
  return R;
}
function syPush(since) {
  const recs = [];
  SyncCore.COLL.forEach(c => (S[c] || []).forEach(r => { if ((r.upd || 0) > since) recs.push({ c, id: r.id, upd: r.upd, del: 0, d: JSON.stringify(r) }); }));
  (S.del || []).forEach(d => { if (d.upd > since) recs.push({ c: d.c, id: d.id, upd: d.upd, del: 1 }); });
  if ((S.settingsUpd || 0) > since) { const st = Object.assign({}, S.settings); delete st.backupDir; delete st.sync; delete st.lan; delete st.contract; recs.push({ c: 'settings', id: 'settings', upd: S.settingsUpd, del: 0, d: JSON.stringify(st) }); }
  return recs;
}
const syPending = () => { const c = syCfg(); return c ? syPush(c.pushed || 0).length : 0; };

function syTag() { const c = syCfg(); if (!c) return ''; return SYNC.st === 'err' ? ' · ☁ non sincronizzato' : SYNC.st === 'run' ? ' · ☁ sincronizzo…' : (SYNC.last ? ' · ☁ ' + syTime(SYNC.last) : ' · ☁'); }
function syUpdateTag() { const e = document.querySelector('#side .ver'); if (e) e.textContent = 'v' + APPVER + syTag(); }

/* Scambio con il foglio: invia le modifiche locali, riceve quelle degli altri dispositivi, unisce. */
async function syncNow(manual) {
  const c = syCfg(); if (!c || SYNC.busy) return;
  SYNC.busy = true; SYNC.st = 'run'; syUpdateTag();
  try {
    UI.snap = SyncCore.stamp(S, UI.snap);
    const t0 = Date.now(), recs = syPush(c.pushed || 0);
    const j = await syPost(c.url, c.tok, { a: 'sync', since: Math.max(0, (c.srv || 0) - 1500), recs });
    const m = SyncCore.merge(S, syRemote(j.recs || []));
    c.srv = j.srv; c.pushed = t0;
    if (m.changed) {
      const cfg = S.settings.sync; S = m.state; S.settings.sync = cfg;
      UI.snap = SyncCore.snapshot(S);
      const busy = document.getElementById('dlg').open || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
      if (!busy) render(); else UI.refreshPending = true;
    }
    save();
    SYNC.st = 'ok'; SYNC.msg = ''; SYNC.last = Date.now();
    if (manual) toast('Sincronizzato');
  } catch (e) {
    SYNC.st = 'err'; SYNC.msg = String(e.message || e);
    if (manual) toast('Sincronizzazione non riuscita: ' + SYNC.msg);
  } finally { SYNC.busy = false; syUpdateTag(); if (UI.view === 'impostazioni' && UI.setsec === 'syn' && !document.getElementById('dlg').open && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render(); }
}
function syncSoon() { // dopo un salvataggio: solo se c'è qualcosa da inviare
  if (!syCfg()) return; clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => { if (syPending() > 0) syncNow(false); }, 3000);
}
function syncStart() {
  if (!syCfg()) return;
  setTimeout(() => syncNow(false), 2500);
  setInterval(() => syncNow(false), 45000);
  window.addEventListener('focus', () => syncNow(false));
}

/* Collegamento (primo dispositivo o altri) */
async function syConnect(url, tok) {
  const wiz = UI.sw || (UI.sw = {}); wiz.err = ''; wiz.busy = true; render();
  try {
    if (/docs\.google\.com\/spreadsheets/.test(url)) throw new Error('Questo è il link di un foglio, non quello dell\'app web. L\'indirizzo giusto si ottiene da Apps Script con Esegui il deployment → Nuovo deployment → Applicazione web (passaggi 4-6).');
    if (!SY_URL_RE.test(url)) throw new Error('L\'indirizzo non è quello giusto: deve iniziare con https://script.google.com/macros/s/ e finire con /exec');
    const p = await syPost(url, tok, { a: 'ping' });
    if ((p.ver || 0) < GAS_VERSION) throw new Error('Il codice incollato nel foglio è vecchio: copialo di nuovo dal programma e pubblica una nuova versione dell\'app web.');
    const hasLocal = S.bookings.length || S.quotes.length || S.expenses.length;
    let replace = false;
    if (p.total > 0 && hasLocal) replace = confirm('Il foglio Google contiene già dei dati e anche questo PC ne ha.\n\nOK = usa i dati del foglio e sostituisci quelli di questo PC\nAnnulla = unisci i due insiemi di dati (possibile qualche doppione)');
    if (replace) { // prima si scaricano i dati del foglio: solo se va bene si sostituiscono quelli locali
      const all = await syPost(url, tok, { a: 'sync', since: 0, recs: [] });
      const R = syRemote(all.recs || []); const cfg = S.settings.sync;
      SyncCore.COLL.forEach(c => { S[c] = R[c]; }); S.del = R.del;
      if (R.settings) { const keep = { backupDir: S.settings.backupDir, lan: S.settings.lan, contract: S.settings.contract }; S.settings = Object.assign({}, R.settings, keep); S.settingsUpd = R.settingsUpd; }
    }
    S.settings.sync = { url, tok, srv: 0, pushed: 0 };
    UI.snap = SyncCore.snapshot(S);
    wiz.mode = null; wiz.busy = false; UI.setsec = 'syn'; save();
    await syncNow(false); syncStart();
    toast('Sincronizzazione attivata');
  } catch (e) { wiz.err = String(e.message || e); wiz.busy = false; }
  render();
}
function syOff() {
  if (!confirm('Disattivo la sincronizzazione su questo PC?\n\nI dati di questo PC restano. Il foglio Google non viene toccato e gli altri dispositivi continuano a funzionare.')) return;
  delete S.settings.sync; SYNC.st = 'off'; save(); render();
}


function syProt() {
  return `<div class="card"><h3>Come sono protetti i tuoi dati</h3>
    <ul class="mut" style="margin:0 0 0 18px;padding:0;line-height:1.7">
      <li><b>Nessun server nostro.</b> I dati stanno in un foglio nel tuo Google Drive e lo script gira con il tuo account.</li>
      <li><b>Accesso limitato a un solo foglio.</b> Lo script è collegato al foglio dei dati: Google gli permette di usare solo quello, non i tuoi altri fogli, né Drive o la posta.</li>
      <li><b>Codice segreto.</b> Il link dello script è pubblico, ma ogni richiesta senza il codice segreto (48 caratteri casuali, impossibile da indovinare) viene rifiutata.</li>
      <li><b>Comunicazione cifrata</b> (HTTPS) tra programma e Google.</li>
      <li><b>Il codice segreto è la chiave:</b> chi lo possiede può leggere e modificare le prenotazioni. Non pubblicarlo e non mandarlo in giro. Se lo perdi, rifai il collegamento con un codice nuovo.</li>
      <li><b>Limiti:</b> i dati non sono cifrati end-to-end (come ogni file su Drive) e il file sul PC non è cifrato.</li>
    </ul></div>`;
}


/* Abbinamento in rete locale (stessa Wi-Fi): niente copia e incolla */
function lanHostCard() {
  const l = SYNC.lan; if (!l) return '';
  const pin = l.pin.slice(0, 3) + ' ' + l.pin.slice(3);
  return `<div class="card"><h3>Collega un altro computer</h3>
    <p class="mut" style="margin-top:0">Sull'altro PC apri Reception → Impostazioni → Sincronizzazione → <b>Ho già un codice</b> → <b>Cerca computer sulla rete</b>. Scegli <b>${esc(l.name)}</b> e scrivi questo PIN:</p>
    <div style="font-size:44px;font-weight:700;letter-spacing:.18em;text-align:center;padding:14px 0;color:var(--accent,#22d3ee)">${pin}</div>
    <p class="mut" style="text-align:center;margin:0 0 12px">Valido per 2 minuti, con 3 tentativi. Poi si chiude da solo.</p>
    <p class="mut" style="margin:0 0 12px;font-size:12px">Se l'altro PC non ti trova, scrivi al suo posto l'indirizzo <b>${esc((l.ips[0] || '') + ':' + l.port)}</b> nel campo "Non lo trovi?".</p>
    <div class="row"><button data-sy="lanstop">Chiudi l'abbinamento</button></div></div>`;
}
function lanFindCard(w) {
  const l = w.lan || {};
  const list = (l.list || []).map((x, i) => `<button class="${l.sel === i ? 'pri' : ''}" data-sy="lanpick" data-i="${i}" style="margin:0 8px 8px 0">💻 ${esc(x.name)} <span class="mut" style="font-size:12px">${esc(x.ip)}</span></button>`).join('');
  const pick = true;
  return `<p class="mut" style="margin-top:0"><b>Stessa rete Wi-Fi?</b> Sul computer già collegato premi <b>Collega un altro computer</b>: comparirà un PIN. Poi cerca qui.</p>
    <div class="row" style="margin-bottom:10px"><button class="pri" data-sy="lanscan" ${l.scanning ? 'disabled' : ''}>${l.scanning ? 'Cerco…' : 'Cerca computer sulla rete'}</button></div>
    ${l.list ? (list ? `<div style="margin-bottom:6px">${list}</div>` : '<p class="mut" style="margin:0 0 10px">Nessun computer trovato. Controlla che sull\'altro sia aperta la finestra con il PIN e che siano sulla stessa rete.</p>') : ''}
    <details ${l.manual ? 'open' : ''} style="margin-bottom:10px"><summary class="mut" style="cursor:pointer">Non lo trovi? Scrivi l'indirizzo</summary>
      <input id="lanip" placeholder="192.168.1.20:38987" value="${esc(l.addr || '')}" style="width:100%;margin-top:8px"></details>
    ${pick ? `<div class="row" style="margin-bottom:6px"><input id="lanpin" inputmode="numeric" maxlength="6" placeholder="PIN a 6 cifre" value="${esc(l.pin || '')}" style="width:210px;font-size:16px"><button class="pri" data-sy="lanpair" ${l.busy ? 'disabled' : ''}>${l.busy ? 'Collego…' : 'Collega'}</button></div>` : ''}
    ${l.err ? `<p style="color:#f87171;margin:6px 0 0">${esc(l.err)}</p>` : ''}`;
}
async function lanHostStart() {
  const c = syCfg(); if (!c) return;
  const r = await api.lanHost(syEncode(c.url, c.tok));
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
  const d = syDecode(r.code);
  if (!d) { l.err = 'Il codice ricevuto non è valido.'; render(); return; }
  syConnect(d.url, d.tok);
}
if (window.api && api.onLan) api.onLan(reason => {
  SYNC.lan = null;
  if (reason === 'done') toast('Computer collegato');
  else if (reason === 'tries') toast('Troppi PIN errati: abbinamento chiuso');
  else if (reason === 'expired') toast('Abbinamento scaduto');
  if (UI.view === 'impostazioni' && UI.setsec === 'syn' && !document.getElementById('dlg').open && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) render();
});

/* Scheda nelle Impostazioni */
function syncCard() {
  const c = syCfg(), w = UI.sw || {};
  const head = `<h3>Sincronizzazione tra dispositivi <span class="mut" style="text-transform:none;letter-spacing:0">(facoltativa)</span></h3>`;
  const intro = `<p class="mut" style="margin-top:0">Se usi il programma su un solo PC <b>non devi fare nulla</b>: i dati restano su questo computer e il programma non contatta Google.</p>
    <p class="mut">Se lavori su più PC puoi attivare la sincronizzazione: i dati vengono tenuti in un <b>foglio Google nel tuo Drive</b> e tutti i dispositivi collegati restano allineati.</p>`;
  if (c) {
    const st = SYNC.st === 'err' ? `<span class="tbadge" style="background:rgba(239,68,68,.15);color:#f87171">Non sincronizzato</span> <span class="mut">${esc(SYNC.msg)}</span>` : SYNC.st === 'run' ? '<span class="tbadge">Sincronizzo…</span>' : `<span class="tbadge" style="background:rgba(16,185,129,.15);color:#34d399">Attiva</span> <span class="mut">${SYNC.last ? 'ultimo allineamento alle ' + syTime(SYNC.last) : 'in attesa del primo allineamento'}</span>`;
    return `<div class="stack"><div class="card">${head}<p class="mut" style="margin-top:0">I dati di questo PC sono collegati al tuo foglio Google. Le modifiche partono entro pochi secondi e quelle degli altri dispositivi arrivano ogni circa 45 secondi.</p>
      <div class="row" style="margin-bottom:12px">${st}</div>
      <div class="row"><button class="pri" data-sy="now">Sincronizza ora</button><button data-sy="lanhost">Collega un altro computer</button><button data-sy="copycode">Copia il codice di collegamento</button><button class="dng" data-sy="off">Disattiva su questo PC</button></div>
      <p class="mut" style="margin-bottom:0">Per collegare un altro PC: installa il programma, apri questa scheda e scegli "Ho già un codice". Se i due PC sono sulla stessa rete Wi-Fi usa <b>Collega un altro computer</b>: niente da copiare. Il codice di collegamento è la chiave del tuo foglio: non condividerlo con nessuno.</p></div></div>${lanHostCard()}</div>`;
  }
  if (w.mode === 'first') {
    if (!w.tok) w.tok = syToken();
    return `<div class="card">${head}<p class="mut" style="margin-top:0">Primo dispositivo: 6 passaggi, circa 2 minuti. Tutto avviene nel tuo account Google.</p>
      <ol class="mut" style="margin:0 0 12px 18px;padding:0;line-height:1.8">
        <li>Crea un foglio Google vuoto: <button class="sm" data-sy="sheet">Crea il foglio</button> Si apre una nuova scheda. In alto dagli un nome, per esempio <b>Reception - dati</b>. Non scriverci dentro.</li>
        <li>Nel foglio apri il menu <b>Estensioni → Apps Script</b>. Si apre l'editor di codice, collegato a quel foglio.</li>
        <li>Nell'editor clicca dentro il testo, premi <b>Ctrl+A</b> e poi <b>Canc</b>. Poi premi <button class="sm" data-sy="copygas">Copia il codice</button> e incolla con <b>Ctrl+V</b>. Salva con <b>Ctrl+S</b>; se chiede un nome scrivi "Reception".</li>
        <li>In alto a destra clicca <b>Esegui il deployment → Nuovo deployment</b>. Clicca l'<b>ingranaggio</b> accanto a "Seleziona tipo" e scegli <b>Applicazione web</b>. Imposta "Esegui come": <b>Me</b> e "Utenti autorizzati ad accedere": <b>Chiunque</b>. Premi <b>Esegui il deployment</b>.</li>
        <li>Premi <b>Autorizza l'accesso</b> e scegli il tuo account. Se compare "Google non ha verificato questa app": <b>Avanzate → Vai a… → Consenti</b>. Controlla che il permesso riguardi <b>solo questo foglio</b>: gli altri tuoi fogli restano fuori portata.</li>
        <li>Copia l'<b>URL dell'applicazione web</b> che ti mostra (inizia con https://script.google.com/macros/s/ e finisce con /exec) e incollalo qui sotto.</li></ol>
      <input id="syurl" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(w.url || '')}" style="width:100%;margin-bottom:10px">
      ${w.err ? `<p style="color:#f87171;margin:0 0 10px">${esc(w.err)}</p>` : ''}
      <div class="row"><button class="pri" data-sy="connect1" ${w.busy ? 'disabled' : ''}>${w.busy ? 'Collego…' : 'Collega'}</button><button data-sy="cancel">Annulla</button></div></div>`;
  }
  if (w.mode === 'second') {
    return `<div class="card">${head}${lanFindCard(w)}
      <p class="mut" style="margin:16px 0 8px"><b>Oppure incolla il codice</b> copiato dal primo dispositivo (Impostazioni → Sincronizzazione → "Copia il codice di collegamento"):</p>
      <input id="sycode" placeholder="RCP1.…" value="${esc(w.code || '')}" style="width:100%;margin-bottom:10px">
      ${w.err ? `<p style="color:#f87171;margin:0 0 10px">${esc(w.err)}</p>` : ''}
      <div class="row"><button class="pri" data-sy="connect2" ${w.busy ? 'disabled' : ''}>${w.busy ? 'Collego…' : 'Collega con il codice'}</button><button data-sy="cancel">Annulla</button></div></div>`;
  }
  return `<div class="card">${head}${intro}
    <ul class="mut" style="margin:6px 0 12px 18px;padding:0;line-height:1.7"><li>I dati restano nel tuo account Google: non passano da altri server.</li><li>Se manca internet il programma continua a funzionare e si riallinea al ritorno della connessione.</li><li>Se due dispositivi modificano la stessa prenotazione nello stesso momento, vale la modifica più recente.</li><li>Puoi disattivarla quando vuoi: i dati su questo PC restano e il foglio su Drive non viene toccato.</li></ul>
    <div class="row"><span class="tbadge">Spenta</span><button class="pri" data-sy="first">Attiva la sincronizzazione</button><button data-sy="second">Ho già un codice</button></div></div>`;
}

document.addEventListener('input', e => { const w = UI.sw; if (!w) return; if (e.target.id === 'syurl') w.url = e.target.value; if (e.target.id === 'sycode') w.code = e.target.value; const l = w.lan || (w.lan = {}); if (e.target.id === 'lanpin') l.pin = e.target.value.replace(/\D/g, ''); if (e.target.id === 'lanip') { l.addr = e.target.value; l.manual = true; } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-sy]'); if (!b) return; const k = b.dataset.sy; const w = UI.sw || (UI.sw = {});
  if (k === 'first') { UI.sw = { mode: 'first', tok: syToken() }; render(); }
  else if (k === 'second') { UI.sw = { mode: 'second' }; render(); }
  else if (k === 'cancel') { UI.sw = {}; render(); }
  else if (k === 'sheet') api.openExternal('https://sheets.new');
  else if (k === 'script') api.openExternal('https://script.google.com/home');
  else if (k === 'copygas') { await api.copyText(GAS_CODE.replace('__TOKEN__', w.tok)); toast('Codice copiato: incollalo in Apps Script'); }
  else if (k === 'connect1') { const url = String((document.getElementById('syurl') || {}).value || '').trim(); w.url = url; syConnect(url, w.tok); }
  else if (k === 'connect2') { const code = String((document.getElementById('sycode') || {}).value || '').trim(); w.code = code; const d = syDecode(code); if (!d) { w.err = 'Il codice non è valido: controlla di averlo copiato per intero (inizia con RCP1.)'; render(); } else syConnect(d.url, d.tok); }
  else if (k === 'now') syncNow(true);
  else if (k === 'copycode') { const c = syCfg(); if (c) { await api.copyText(syEncode(c.url, c.tok)); toast('Codice di collegamento copiato'); } }
  else if (k === 'off') syOff();
  else if (k === 'lanhost') lanHostStart();
  else if (k === 'lanstop') { await api.lanStop(); SYNC.lan = null; render(); }
  else if (k === 'lanscan') lanScan(w);
  else if (k === 'lanpick') { const l = w.lan || (w.lan = {}); l.sel = +b.dataset.i; l.err = ''; render(); }
  else if (k === 'lanpair') lanPair(w);
});

/* Se la sincronizzazione ha portato modifiche mentre scrivevi, la pagina si aggiorna appena esci dal campo. */
document.addEventListener('focusout', () => { if (UI.refreshPending) setTimeout(() => { const a = document.activeElement; if (UI.refreshPending && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) && !document.getElementById('dlg').open) { UI.refreshPending = false; render(); } }, 250); });
