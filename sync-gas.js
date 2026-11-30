'use strict';
/* Codice del collegamento con Google (Apps Script). Il programma lo copia negli appunti con il codice segreto già inserito. */
const GAS_VERSION = 3;
const GAS_BASE = String.raw`/* Reception - collegamento con il foglio Google. Non modificare. Versione 3 */
/** @OnlyCurrentDoc */
var TOKEN = '__TOKEN__';
var VER = 3;
var NOME_FOGLIO = 'Dati';
var PEZZO = 40000;

function foglio_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Apri Apps Script dal foglio: Estensioni > Apps Script');
  var sh = ss.getSheetByName(NOME_FOGLIO);
  if (!sh) {
    sh = ss.insertSheet(NOME_FOGLIO);
    sh.getRange(1, 1, 1, 6).setValues([['tipo', 'id', 'modifica', 'cancellato', 'server', 'dati (non modificare questo foglio a mano)']]);
  }
  return sh;
}
function risposta_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  var k = e && e.parameter ? e.parameter.k : '';
  if (k && k === TOKEN) {
    return HtmlService.createHtmlOutput(PAGINA.split('__K__').join(TOKEN)).setTitle('Reception')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return risposta_({ ok: true, msg: 'Reception: collegamento attivo', ver: VER });
}
function api(t, qs) {
  if (t !== TOKEN) throw new Error('codice non valido');
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return JSON.stringify(gestisci_(JSON.parse(qs))); }
  catch (x) { return JSON.stringify({ ok: false, err: String(x) }); }
  finally { lock.releaseLock(); }
}
function leggi_(sh) {
  var v = sh.getDataRange().getValues(), righe = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i];
    if (!r[0]) continue;
    var d = '';
    for (var k = 5; k < r.length; k++) d += (r[k] === '' ? '' : String(r[k]));
    righe.push({ c: String(r[0]), id: String(r[1]), upd: Number(r[2]), del: Number(r[3]) ? 1 : 0, srv: Number(r[4]), d: d });
  }
  return righe;
}
function scrivi_(sh, righe) {
  var maxc = 6, dati = righe.map(function (r) {
    var riga = [r.c, r.id, r.upd, r.del, r.srv];
    for (var p = 0; p < r.d.length; p += PEZZO) riga.push(r.d.substr(p, PEZZO));
    if (riga.length < 6) riga.push('');
    if (riga.length > maxc) maxc = riga.length;
    return riga;
  });
  dati.forEach(function (r) { while (r.length < maxc) r.push(''); });
  sh.clear();
  sh.getRange(1, 1, 1, 6).setValues([['tipo', 'id', 'modifica', 'cancellato', 'server', 'dati (non modificare questo foglio a mano)']]);
  if (dati.length) {
    var area = sh.getRange(2, 1, dati.length, maxc);
    area.setNumberFormat('@');
    area.setValues(dati);
  }
}
function gestisci_(q) {
  var sh = foglio_(), righe = leggi_(sh);
  if (q.a === 'ping') return { ok: true, ver: VER, total: righe.length };
  var indice = {};
  righe.forEach(function (r, i) { indice[r.c + '|' + r.id] = i; });
  var ora = Date.now(), miei = {}, sporco = false;
  (q.recs || []).forEach(function (r) {
    var k = r.c + '|' + r.id, i = indice[k];
    if (i !== undefined && righe[i].upd >= r.upd) return;
    var n = { c: r.c, id: r.id, upd: Number(r.upd), del: r.del ? 1 : 0, srv: ora, d: r.del ? '' : String(r.d || '') };
    if (i !== undefined) righe[i] = n; else { indice[k] = righe.length; righe.push(n); }
    miei[k] = 1; sporco = true;
  });
  if (sporco) scrivi_(sh, righe);
  var da = Number(q.since) || 0;
  var fuori = righe.filter(function (r) { return r.srv >= da && !miei[r.c + '|' + r.id]; })
    .map(function (r) { return { c: r.c, id: r.id, upd: r.upd, del: r.del, d: r.d }; });
  if (q.light) {  // per il telefono: niente impostazioni e niente foto
    fuori = fuori.filter(function (r) { return r.c !== 'settings'; });
    fuori.forEach(function (r) { if (r.c === 'units' && r.d) { try { var o = JSON.parse(r.d); delete o.photos; r.d = JSON.stringify(o); } catch (x) {} } });
  }
  return { ok: true, ver: VER, srv: ora, recs: fuori, total: righe.length };
}
function doPost(e) {
  var q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return risposta_({ ok: false, err: 'richiesta non valida' }); }
  if (!q || q.t !== TOKEN) return risposta_({ ok: false, err: 'codice non valido' });
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return risposta_(gestisci_(q)); }
  catch (x) { return risposta_({ ok: false, err: String(x) }); }
  finally { lock.releaseLock(); }
}
`;
const _PAGINA = (typeof MOBILE_HTML !== 'undefined') ? MOBILE_HTML : require('./sync-mobile.js').MOBILE_HTML;
const GAS_FULL = GAS_BASE + '\nvar PAGINA = ' + JSON.stringify(_PAGINA) + ';\n';
if (typeof module !== 'undefined' && module.exports) module.exports = { GAS_CODE: GAS_FULL, GAS_VERSION };
else { window.GAS_CODE = GAS_FULL; window.GAS_VERSION = GAS_VERSION; }
