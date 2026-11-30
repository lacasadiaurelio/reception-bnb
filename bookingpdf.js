'use strict';
/* Lettura dei PDF contabili di Booking.com (fattura mensile e riepilogo pagamenti). Tutto in locale. */
const MESI = { gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12 };
const MESI_LUNGHI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const p2 = n => String(n).padStart(2, '0');

function num(s) {
  if (s == null) return null;
  let t = String(s).replace(/EUR|€|\s/g, '');
  if (!/\d/.test(t)) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}
function dataIt(s) { // "26 giu 2026" -> 2026-06-26
  const m = /(\d{1,2})\s+([a-zà-ù]{3})\w*\s+(\d{4})/i.exec(s || '');
  if (!m || !MESI[m[2].toLowerCase()]) return '';
  return `${m[3]}-${p2(MESI[m[2].toLowerCase()])}-${p2(m[1])}`;
}
function dataSlash(s) { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; }

async function leggiPagine(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, verbosity: 0 }).promise;
  const pagine = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    pagine.push(tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] })));
  }
  return pagine;
}
function righe(items) { // raggruppa per riga (y) e ordina per x
  const out = [];
  [...items].sort((a, b) => b.y - a.y || a.x - b.x).forEach(it => {
    const r = out.find(o => Math.abs(o.y - it.y) <= 2);
    if (r) r.it.push(it); else out.push({ y: it.y, it: [it] });
  });
  return out.map(r => r.it.sort((a, b) => a.x - b.x).map(i => i.s).join(' '));
}

function leggiFattura(testo) {
  const t = testo.join('\n');
  const numero = (/Numero fattura:\s*(\d+)/.exec(t) || [])[1];
  const data = dataSlash((/Data:\s*([\d/]+)/.exec(t) || [])[1]);
  const per = /Periodo:\s*(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})/.exec(t);
  const val = re => { const m = re.exec(t); return m ? num(m[1]) : null; };
  const totale = val(/Commissione totale\s+(?:EUR\s*)?([\d.,]+)/);
  if (!numero || !per || totale == null) return null;
  const pren = /Prenotazioni\s+(?:EUR\s*)?([\d.,]+)\s+(?:EUR\s*)?([\d.,]+)/.exec(t);
  return {
    kind: 'fattura', numero, data, da: dataSlash(per[1]), a: dataSlash(per[2]),
    transazione: val(/Costo di transazione\s+(?:EUR\s*)?([\d.,]+)/) || 0,
    vendute: pren ? num(pren[1]) : null, commissione: pren ? num(pren[2]) : null,
    iva: val(/IVA[^\n]*?\s(?:EUR\s*)?([\d.,]+)\s*$/m) || 0, totale
  };
}

function leggiPagamenti(pagine) {
  const tutte = pagine.flat();
  const titolo = righe(tutte).find(r => /Riepilogo pagamenti per/i.test(r)) || '';
  const mm = /per\s+([a-zà-ù]+)\s+(\d{4})/i.exec(titolo);
  const mi = mm ? MESI_LUNGHI.indexOf(mm[1].toLowerCase()) : -1;
  const mese = mi >= 0 ? `${mm[2]}-${p2(mi + 1)}` : '';
  const h = nome => (pagine[0].find(i => i.s === nome) || {}).x;
  const xNetto = h('Netto'), xImp = h('Importo'), xCom = h('Commissione');
  if (xNetto == null || xImp == null || xCom == null) return null;
  const xTx = (pagine[0].find(i => i.s === 'transazione') || {}).x, xVat = (pagine[0].find(i => i.s === 'services') || {}).x;
  if (xTx == null || xVat == null) return null;
  const bordi = [xImp - 8, xCom - 8, xTx - 8, xVat - 8, xNetto - 15]; // inizio colonne importo, commissione, transazione, vat, netto
  const out = []; let totale = null;
  pagine.forEach(items => {
    const anc = items.filter(i => i.s === 'EUR' && i.x > 480 && i.x < 520).sort((a, b) => b.y - a.y);
    anc.forEach((a, k) => {
      const su = k === 0 ? a.y + 14 : (anc[k - 1].y + a.y) / 2, giu = k === anc.length - 1 ? a.y - 14 : (anc[k + 1].y + a.y) / 2;
      const band = items.filter(i => i.y <= su && i.y > giu);
      const col = (x0, x1) => band.filter(i => i.x >= x0 && i.x < x1).sort((p, q) => q.y - p.y).map(i => i.s).join(' ');
      const tip = col(0, 80);
      if (/^Total/i.test(tip)) return;
      const am = i => num(col(bordi[i], i === 4 ? 9999 : bordi[i + 1]));
      const r = {
        tipologia: tip, num: col(80, 130), in: dataIt(col(185, 214)), out: dataIt(col(214, 242)), pay: dataIt(col(242, 282)),
        guest: col(282, 330), gross: am(0), comm: am(1), tx: am(2), vat: am(3), net: am(4)
      };
      if (r.net == null && r.gross == null) return;
      r.tipo = /^Prenotazione/i.test(tip) ? 'prenotazione' : /^Ritenuta/i.test(tip) ? 'ritenuta' : /^Correzione/i.test(tip) ? 'correzione' : /^Rettifica/i.test(tip) ? 'rettifica' : 'altro';
      out.push(r);
    });
    const lab = items.find(i => /^Importo totale/i.test(i.s));
    if (lab) { const v = items.filter(i => Math.abs(i.y - lab.y) <= 3 && i.x > lab.x + 50).map(i => num(i.s)).filter(v => v != null); if (v.length) totale = v[v.length - 1]; }
  });
  if (!out.length) return null;
  const somma = Math.round(out.reduce((s, r) => s + (r.net || 0), 0) * 100) / 100;
  return { kind: 'pagamenti', mese, righe: out, totale, somma, quadra: totale != null && Math.abs(totale - somma) < 0.01 };
}

async function parseBookingPdf(buffer) {
  const pagine = await leggiPagine(buffer);
  const testo = righe(pagine.flat());
  const joined = testo.join('\n');
  if (/FATTURA/.test(joined) && /Numero fattura/.test(joined)) return leggiFattura(testo) || { kind: 'sconosciuto' };
  if (/Riepilogo pagamenti/i.test(joined)) return leggiPagamenti(pagine) || { kind: 'sconosciuto' };
  return { kind: 'sconosciuto' };
}
module.exports = { parseBookingPdf };
