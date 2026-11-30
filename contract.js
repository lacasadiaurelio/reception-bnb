'use strict';
/* Contratti di locazione: modelli incollati (o importati da Word) nella sezione Contratti, dati dell'ospite inseriti a mano,
   contratto compilato da stampare e firmare in alloggio. Tutto solo su questo PC, mai sincronizzato.
   Dipende da app.js (S, save, render, esc, itDate, unitOf, priceFor, toast). */
const CTR_TOKENS = [
  ['nome', 'Nome e cognome'], ['nascita_luogo', 'Luogo di nascita'], ['nascita_data', 'Data di nascita'], ['residenza', 'Residenza (città)'],
  ['indirizzo', 'Indirizzo'], ['cf', 'Codice fiscale'], ['dal', 'Dal'], ['al', 'Al'], ['totale', 'Totale €'], ['acconto', 'Acconto €'],
  ['acconto_data', 'Data acconto'], ['saldo', 'Saldo €'], ['data', 'Data di oggi']
];
const CTR_GUEST = ['nome', 'nascita_luogo', 'nascita_data', 'residenza', 'indirizzo', 'cf'];
/* Modelli di contratto: solo su questo PC (non fanno parte dei dati sincronizzati). Migra il vecchio testo unico, se c'era. */
function ctrTpls() {
  if (!Array.isArray(S.contractTpls)) {
    S.contractTpls = [];
    const old = S.settings.contract;
    if (old && old.text) S.contractTpls.push({ id: 't' + uid(), name: 'Contratto di locazione', text: old.text });
  }
  return S.contractTpls;
}
const ctrPaid = b => b.source === 'booking' || b.source === 'ical';
function ctrPick(b) {
  const T = ctrTpls(), g = ctrOf(b.id), k = ctrPaid(b) ? 'paid' : 'direct';
  return T.find(x => x.id === g.tpl) || T.find(x => x.uso === k) || T.find(x => !x.uso) || T[0];
}
const ctrOf = id => ((S.contracts = S.contracts || {})[id] = S.contracts[id] || {});

/* Trasforma le righe vuote del Word (____) nei campi del modello, in base alle parole che le precedono. */
function ctrRecognise(t) {
  const U = '_{3,}';
  const R = [
    [new RegExp('(Sig\\.?\\s*)' + U), '$1{nome}'],
    [new RegExp('(nato\\s+a\\s*)' + U + '\\s*\\(\\s*\\)'), '$1{nascita_luogo}'],
    [new RegExp('(il\\s*)' + U + '(\\s*,\\s*e\\s+residente)'), '$1{nascita_data}$2'],
    [new RegExp('(residente\\s+a\\s+in\\s*)' + U), '$1{residenza}'],
    [new RegExp('(Via\\s*/\\s*piazza,?\\s*)' + U), '$1{indirizzo}'],
    [new RegExp('(\\bCF\\s*)' + U), '$1{cf}'],
    [new RegExp('(Euro\\s*)' + U), '$1{totale}'],
    [new RegExp('(quota\\s*€\\s*)' + U), '$1{acconto}'],
    [new RegExp('(bonifico\\s+del\\s*)' + U), '$1{acconto_data}'],
    [new RegExp('(saldo\\s+di\\s*€\\s*)' + U), '$1{saldo}'],
    [new RegExp('(li\\s*)' + U + '\\s*$', 'm'), '$1{data}'],
    [new RegExp('\\b(dal)\\s*' + U + '\\s*(al)\\s*' + U, 'i'), '$1 {dal} $2 {al}'],
    [/\bdalal\b/i, 'dal {dal} al {al}']
  ];
  R.forEach(([re, to]) => { t = t.replace(re, to); });
  // spazi attorno ai campi inseriti dove nel Word le righe vuote erano attaccate al testo
  return t.replace(/([A-Za-zàèéìòù.,:])(\{\w+\})/g, '$1 $2').replace(/(\{\w+\})(?=[A-Za-z(])/g, '$1 ').replace(/(\{\w+\})(\s*)(?=,\s*\n|,$)/g, '$1');
}
const ctrMissing = t => String(t).split('\n').filter(l => !/^\s*X?[_\s]*$/.test(l)).join('\n').match(/_{3,}/g)?.length || 0; // le righe delle firme non contano

const ctrNum = v => (v === '' || v == null || isNaN(+v)) ? '' : (+v).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ctrDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? itDate(d) : (d || '');

/* Valori del contratto per una prenotazione: dati della prenotazione + dati ospite locali. */
function ctrVals(b) {
  const g = (S.contracts && S.contracts[b.id]) || {}, u = unitOf(b.unitId) || {};
  const calc = (b.in && b.out && b.out > b.in && u) ? priceFor(u, b.in, b.out, b.guests) : 0;
  const tot = b.total !== '' && b.total != null ? Number(b.total) : calc;
  const dep = b.deposit !== '' && b.deposit != null ? Number(b.deposit) : Math.round(tot * (S.settings.depositPct || 0)) / 100;
  const v = {
    nome: b.guest || g.nome || '', nascita_luogo: g.nascita_luogo || '', nascita_data: ctrDate(g.nascita_data), residenza: g.residenza || '', indirizzo: g.indirizzo || '', cf: (g.cf || '').toUpperCase(),
    dal: ctrDate(b.in), al: ctrDate(b.out), totale: tot ? ctrNum(tot) : '', acconto: dep ? ctrNum(dep) : '', acconto_data: ctrDate(b.depositDate),
    saldo: tot ? ctrNum(Math.max(0, tot - (dep || 0))) : '', data: ctrDate(new Date().toISOString().slice(0, 10))
  };
  return v;
}
const ctrFill = (text, v) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (k in v) ? (v[k] || '________') : m);

/* ---------- Sezione Contratti (come Alloggi: elenco a sinistra, modello a destra) ---------- */
/* Menu Contratti: storico dei contratti stampati. I modelli si gestiscono in Impostazioni › Contratti. */
function vContratti(top, view) {
  top.innerHTML = '<h2>Contratti</h2><button class="pri" data-ct="mkdoc" title="Scegli una prenotazione, completa i dati dell ospite e stampa">+ Crea contratto</button>';
  const L = (S.contractLog || []).slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  view.innerHTML = `<div class="card"><h3>Contratti rilasciati</h3><table><tr><th>Data</th><th>Ospite</th><th>Alloggio</th><th>Periodo</th><th>Modello</th><th></th></tr>${L.map(c => `<tr><td>${itDate((c.at || '').slice(0, 10))}</td><td>${esc(c.guest || '—')}</td><td>${esc((unitOf(c.unitId) || {}).name || '')}</td><td>${c.in ? itDate(c.in) + ' → ' + itDate(c.out) : ''}</td><td>${esc(c.name || '')}</td><td>${S.bookings.some(b => b.id === c.bookingId) ? `<button class="sm" data-ct="reopen" data-id="${c.bookingId}">Riapri</button> ` : ''}<button class="sm dng" data-ct="logdel" data-id="${c.id}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="6" class="mut">Nessun contratto stampato. Usa "+ Crea contratto", scegli la prenotazione e stampa. I modelli si preparano in Impostazioni › Contratti.</td></tr>'}</table></div>`;
}
/* Impostazioni › Contratti: modelli di contratto */
function ctrEditorHtml() {
  const T = ctrTpls();
  if (UI.ctpl == null || !T[UI.ctpl]) UI.ctpl = 0;
  const i = UI.ctpl, t = T[i];
  const list = T.map((x, k) => `<button type="button" class="sm ${k === i ? 'pri' : ''}" data-ct="sel" data-i="${k}">${esc(x.name || 'Senza nome')}</button>`).join(' ');
  const intro = `<div class="card"><h3>Modelli di contratto</h3><p class="mut" style="margin-top:0">Crea un modello per ogni tipo di locazione e incolla il testo. Nel testo scrivi i <b>campi</b> tra graffe, come <b>{nome}</b> o <b>{dal}</b>: dal menu Contratti il programma li riempie con i dati della prenotazione e puoi stamparlo. I modelli restano <b>solo su questo PC</b>, non passano da internet e non si sincronizzano con gli altri PC.</p>
    <div class="row" style="gap:6px;flex-wrap:wrap">${list}<button type="button" class="sm" data-ct="add">+ Nuovo modello</button><button type="button" class="sm" data-ct="importnew" title="Carica un contratto da un file: Word, PDF, ODT, RTF, testo">Importa da file…</button></div></div>`;
  if (!t) return intro + `<div class="card"><p class="mut" style="margin:0">Non hai ancora nessun modello: importane uno da file oppure creane uno nuovo.</p></div>`;
  const toks = CTR_TOKENS.map(([k, l]) => `<button class="sm" type="button" data-ct="tok" data-k="${k}" title="${esc(l)}">{${k}}</button>`).join(' ');
  const miss = ctrMissing(t.text);
  const body = `<div class="card"><h3>Dati del contratto</h3>
      ${inp(`contractTpls.${i}.name`, 'Nome (tipo di locazione)', 'text', 'placeholder="es. Locazione turistica breve"')}
      <label class="f"><span>Si usa per</span><select data-path="contractTpls.${i}.uso" style="width:100%"><option value="" ${!t.uso ? 'selected' : ''}>Tutte le prenotazioni</option><option value="direct" ${t.uso === 'direct' ? 'selected' : ''}>Prenotazioni dirette (l'ospite paga a me)</option><option value="paid" ${t.uso === 'paid' ? 'selected' : ''}>Booking, Airbnb e altre piattaforme (già pagato)</option></select></label>
      <p style="margin:14px 0 0"><button class="sm dng" data-ct="del">Elimina questo contratto</button></p></div>
    <div class="card"><h3>Testo del contratto</h3>
      <p class="mut" style="margin-top:0">Incolla qui il testo (oppure <a href="#" data-ct="import" style="color:var(--acc)">carica un file dal computer</a>: Word, PDF, ODT, RTF, testo). ${t.text ? (miss ? `<span style="color:#fbbf24">Restano ${miss} righe vuote (____): sostituiscile con un campo o scrivi il testo fisso.</span>` : '<span style="color:#34d399">Nessuna riga vuota rimasta.</span>') : ''}</p>
      <textarea id="ctrtext" rows="22" data-path="contractTpls.${i}.text" placeholder="Incolla qui il contratto…" style="width:100%;font:13px/1.5 ui-monospace,Consolas,monospace">${esc(t.text)}</textarea>
      <p class="mut" style="margin:10px 0 4px">Inserisci un campo dove si trova il cursore:</p><div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">${toks}</div>
      <div class="row"><button data-ct="recog">Riconosci i campi dalle righe vuote</button><button data-ct="prev">Mostra un esempio</button></div>
      <div id="ctrprev" class="mut" style="white-space:pre-wrap;margin-top:12px;padding:12px;border:1px solid var(--line);border-radius:10px;max-height:320px;overflow:auto" hidden></div></div>`;
  return intro + body;
}
const SAMPLE = { nome: 'Mario Rossi', nascita_luogo: 'Milano (MI)', nascita_data: '01/02/1980', residenza: 'Torino (TO)', indirizzo: 'Via Esempio 1', cf: 'RSSMRA80B01F205X', dal: '10/07/2027', al: '17/07/2027', totale: '700,00', acconto: '210,00', acconto_data: '15/06/2027', saldo: '490,00', data: '01/07/2027' };

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ct]'); if (!b) return; e.preventDefault();
  const k = b.dataset.ct, T = ctrTpls(), t = T[UI.ctpl || 0];
  if (k === 'add') { T.push({ id: 't' + uid(), name: 'Contratto ' + (T.length + 1), text: '' }); UI.ctpl = T.length - 1; save(); render(); }
  else if (k === 'mkdoc') ctrOpen();
  else if (k === 'reopen') ctrOpen(b.dataset.id);
  else if (k === 'logdel') { if (confirm('Togliere questo contratto dall\'elenco?')) { S.contractLog = (S.contractLog || []).filter(x => x.id !== b.dataset.id); save(); render(); } }
  else if (k === 'importnew') {
    const r = await api.importDoc(); if (!r) return;
    if (r.error) { alert('Non riesco a leggere il file: ' + r.error); return; }
    const miss0 = r.name.replace(/\.\w+$/, '');
    T.push({ id: 't' + uid(), name: miss0 || 'Contratto ' + (T.length + 1), text: ctrRecognise(r.text) }); UI.ctpl = T.length - 1; save(); render(); toast('Contratto importato: controlla i campi e scegli "Si usa per"');
  }
  else if (k === 'sel') { UI.ctpl = +b.dataset.i; render(); }
  else if (!t) return;
  else if (k === 'del') { if (confirm('Elimino il contratto «' + (t.name || 'senza nome') + '»? Le prenotazioni non cambiano.')) { T.splice(UI.ctpl, 1); UI.ctpl = 0; save(); render(); } }
  else if (k === 'import') {
    const r = await api.importDoc(); if (!r) return;
    if (r.error) { alert('Non riesco a leggere il file: ' + r.error); return; }
    if (t.text && !confirm('Sostituisco il testo di questo contratto con quello del file?')) return;
    t.text = ctrRecognise(r.text); if (!t.name || /^Contratto \d+$/.test(t.name)) t.name = r.name.replace(/\.\w+$/, ''); save(); render(); toast('Testo caricato');
  }
  else if (k === 'recog') { t.text = ctrRecognise(t.text); save(); render(); }
  else if (k === 'prev') { const p = document.getElementById('ctrprev'); if (p) { p.hidden = !p.hidden; p.textContent = ctrFill(t.text, SAMPLE); } }
  else if (k === 'tok') {
    const x = document.getElementById('ctrtext'); if (!x) return; const s = x.selectionStart, en = x.selectionEnd, ins = '{' + b.dataset.k + '}';
    x.value = x.value.slice(0, s) + ins + x.value.slice(en); x.selectionStart = x.selectionEnd = s + ins.length; x.focus(); x.dispatchEvent(new Event('input', { bubbles: true }));
  }
});

/* ---------- Scheda della prenotazione ---------- */
function ctrSection(b) {
  const T = ctrTpls(), g = ctrOf(b.id);
  const f = (k, l, ph, type) => `<label class="f"><span>${l}</span><input type="${type || 'text'}" data-cg="${k}" value="${esc(g[k] || '')}" placeholder="${esc(ph || '')}" style="width:100%"></label>`;
  return `<section class="bk-sec" data-pane="ctr"><h4>Dati per il contratto</h4>
    <div class="mut" style="margin-bottom:8px">Nome, date e importi li prende dalla prenotazione. Qui inserisci i dati dal documento: restano solo su questo PC, non si sincronizzano con gli altri PC.</div>
    <div class="grid g3">${f('nascita_luogo', 'Nato a', 'Città (prov.)')}${f('nascita_data', 'Data di nascita', '', 'date')}${f('cf', 'Codice fiscale')}</div>
    <div class="grid g3">${f('residenza', 'Residente a', 'Città (prov.)')}${f('indirizzo', 'Indirizzo', 'Via/piazza e numero')}<span></span></div></section>`;
}
function ctrCard(b) {
  const T = ctrTpls();
  if (!T.length) return `<div class="sumcard" data-pane="ctr"><div class="mut" style="margin-bottom:6px">Contratto</div><div class="mut" style="font-size:12px">Per usarlo crea un contratto nella sezione <b>Contratti</b> del menu.</div></div>`;
  const cur = ctrPick(b);
  return `<div class="sumcard" data-pane="ctr"><div class="mut" style="margin-bottom:6px">Contratto${ctrPaid(b) ? ' · già pagato su piattaforma' : ' · prenotazione diretta'}</div>
    <select data-cg="tpl" style="width:100%;margin-bottom:8px">${T.map(x => `<option value="${esc(x.id)}" ${x.id === cur.id ? 'selected' : ''}>${esc(x.name || 'Senza nome')}</option>`).join('')}</select>
    <div id="ctrok" style="margin-bottom:8px;font-size:12px"></div>
    <div class="row"><button type="button" class="sm pri" data-cb="print" title="Stampa il contratto con i dati inseriti">Stampa contratto</button></div>
    <div id="ctrmsg" class="mut" style="font-size:12px;margin-top:6px"></div></div>`;
}
/* Pagina A4 pronta per la stampa: titolo centrato, paragrafi giustificati, firme che non si spezzano. */
function ctrHtml(txt, preview) {
  const lines = String(txt || '').replace(/\r/g, '').split('\n');
  let first = true;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].trim().match(/^((?:IL|LA)\s+[A-ZÀ-Ü]+)\s+((?:IL|LA)\s+[A-ZÀ-Ü]+)$/);
    if (m) { // firme: ogni ruolo sopra la sua riga
      let k = i + 1; while (k < lines.length && /^[X_\s]*$/.test(lines[k]) && k < i + 4) { if (/_{3,}/.test(lines[k])) { k++; break; } k++; }
      out.push('<div class="sg"><div><b>' + esc(m[1]) + '</b><u></u></div><div><b>' + esc(m[2]) + '</b><u></u></div></div>'); i = k - 1; continue;
    }
    out.push(lines[i]);
  }
  const body = out.map(l => {
    if (/^<div class="sg">/.test(l)) return l;
    const t = l.trim();
    if (!t) return '<div class="sp"></div>';
    if (/^[X_\s]{6,}$/.test(t) || /_{8,}\s{3,}_{8,}/.test(t)) return '<p class="sig">' + esc(l).replace(/ /g, '&nbsp;') + '</p>';
    if (first) { first = false; return '<h1>' + esc(t) + '</h1>'; }
    if (t.length < 45 && !/[.,;:]$/.test(t) && !/_{3,}/.test(t)) return '<h2>' + esc(t) + '</h2>';
    return '<p>' + esc(t) + '</p>';
  }).join('');
  const css = '@page{size:A4}*{box-sizing:border-box}body{font:11pt/1.45 "Times New Roman",Georgia,serif;color:#000;margin:0}' +
    'h1{font-size:15pt;text-align:center;margin:0 0 12pt}h2{font-size:11.5pt;text-align:center;margin:10pt 0 4pt;break-after:avoid}' +
    'p{margin:0 0 5pt;text-align:justify;orphans:3;widows:3}.sp{height:5pt}.sg{display:flex;gap:40pt;margin-top:14pt;break-inside:avoid}.sg>div{flex:1;text-align:center}.sg b{display:block;font-size:10.5pt}.sg u{display:block;height:46pt;border-bottom:1px solid #000;text-decoration:none}.sig{margin-top:26pt;white-space:nowrap;break-inside:avoid;text-align:left}' +
    (preview ? 'html{background:#d8dce3}body{max-width:210mm;margin:12px auto;padding:18mm 20mm;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25)}' : '');
  return '<html><head><meta charset="utf-8"><style>' + css + '</style></head><body>' + body + '</body></html>';
}
function ctrBind(dlg, b, read) {
  if (!dlg.querySelector('[data-cg]') && !dlg.querySelector('[data-cb]')) return;
  dlg.querySelectorAll('[data-cg]').forEach(i => { const h = () => { ctrOf(b.id)[i.dataset.cg] = i.value; save(); }; i.addEventListener('input', h); i.addEventListener('change', h); });
  const cur = () => Object.assign({}, b, read()), msg = t => { const m = dlg.querySelector('#ctrmsg'); if (m) m.textContent = t; };
  const LAB = { nome: 'nome', nascita_luogo: 'luogo di nascita', nascita_data: 'data di nascita', residenza: 'residenza', indirizzo: 'indirizzo', cf: 'codice fiscale', dal: 'data di arrivo', al: 'data di partenza', totale: 'totale' };
  const status = () => {
    const el = dlg.querySelector('#ctrok'); if (!el) return; const v = ctrVals(cur()), miss = Object.keys(LAB).filter(k => !v[k]);
    el.innerHTML = miss.length ? '<span style="color:#fbbf24">Mancano: ' + miss.map(k => LAB[k]).join(', ') + '.</span>' : '<span class="tbadge" style="background:rgba(16,185,129,.15);color:#34d399">✔ Tutti i dati ci sono: puoi stampare</span>';
  };
  dlg.addEventListener('input', status); dlg.addEventListener('change', status); status();
  const tplOf = () => { const sl = dlg.querySelector('select[data-cg="tpl"]'); return ctrTpls().find(x => x.id === (sl && sl.value)) || ctrPick(b); };
  dlg.querySelectorAll('[data-cb]').forEach(btn => btn.addEventListener('click', async () => {
    const k = btn.dataset.cb, o = cur(), t = tplOf(); if (!t) return;
    if (k === 'print') {
      const v = ctrVals(o), txt = ctrFill(t.text, v), left = ['nome', 'nascita_luogo', 'nascita_data', 'residenza', 'indirizzo', 'cf'].filter(x => !v[x]).length;
      if (left && !confirm('Mancano ancora ' + left + ' dati dell\'ospite: nel contratto resteranno righe vuote da compilare a penna. Stampo lo stesso?')) return;
      const h = ctrHtml(txt, false), hp = ctrHtml(txt, true);
      const pv = document.createElement('dialog'); pv.style.width = 'min(860px,95vw)';
      pv.innerHTML = '<div class="h">Anteprima del contratto</div><div class="b"><iframe class="pv" sandbox="" style="height:64vh" srcdoc="' + esc(hp) + '"></iframe></div><div class="ft"><button type="button" data-x="no">Chiudi</button><button type="button" class="pri" data-x="ok">Stampa</button></div>';
      document.body.appendChild(pv); pv.showModal();
      const go = await new Promise(res => { pv.addEventListener('click', ev => { const x = ev.target.closest('[data-x]'); if (x) res(x.dataset.x === 'ok'); }); pv.addEventListener('close', () => res(false)); });
      pv.close(); pv.remove(); if (!go) return;
      const r = await api.printHtml(h);
      if (r && r.ok) { (S.contractLog = S.contractLog || []).push({ id: 'cl' + uid(), at: new Date().toISOString(), bookingId: b.id, guest: b.guest || '', unitId: b.unitId, in: b.in, out: b.out, name: t.name || '' }); save(); if (UI.view === 'contratti') render(); }
      msg(r && r.ok ? 'Contratto inviato alla stampante.' : (r && r.reason && r.reason !== 'cancelled' && r.reason !== 'Print job canceled' ? 'Stampa non riuscita: ' + r.reason : 'Stampa annullata.'));
    }
  }));
}

/* Contratto per un ospite: si sceglie la prenotazione dall'elenco, si completano i dati e si stampa */
function ctrOpen(bid) {
  const dlg = document.getElementById('dlg');
  const L = S.bookings.filter(b => b.source !== 'block' && b.status !== 'cancelled').sort((a, b) => (b.in || '').localeCompare(a.in || ''));
  if (!L.length) return toast('Non ci sono prenotazioni per cui preparare un contratto.');
  const b = L.find(x => x.id === bid) || L[0], lbl = x => `${x.guest || 'Ospite'} · ${(unitOf(x.unitId) || {}).name || ''} · ${itDate(x.in)} → ${itDate(x.out)}`;
  dlg.innerHTML = `<form method="dialog"><div class="h">Contratto per un ospite</div><div class="b">
  <label class="f"><span>Prenotazione</span><select id="ctrbk" style="width:100%">${L.map(x => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${esc(lbl(x))}</option>`).join('')}</select></label>
  ${ctrSection(b)}${ctrCard(b)}</div><div class="ft"><button type="button" id="ctrclose">Chiudi</button></div></form>`;
  dlg.querySelector('#ctrbk').onchange = e => ctrOpen(e.target.value);
  dlg.querySelector('#ctrclose').onclick = () => dlg.close();
  ctrBind(dlg, b, () => ({}));
  if (!dlg.open) dlg.showModal();
}
