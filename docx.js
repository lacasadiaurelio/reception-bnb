'use strict';
/* Legge il testo di un file Word (.docx) senza librerie esterne: un .docx è un archivio zip con word/document.xml. */
const fs = require('fs');
const zlib = require('zlib');

function readZipEntry(buf, wanted) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Il file non è un documento Word valido.');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (name === wanted) {
      const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28), start = off + 30 + lnl + lel, data = buf.subarray(start, start + csize);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    p += 46 + nl + el + cl;
  }
  throw new Error('Nel file Word non trovo il testo.');
}

function xmlToText(xml) {
  const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, c) => String.fromCharCode(+c)).replace(/&#x([0-9a-f]+);/gi, (m, c) => String.fromCharCode(parseInt(c, 16))).replace(/&amp;/g, '&');
  xml = xml.replace(/<w:instrText[^>]*>[\s\S]*?<\/w:instrText>/g, '').replace(/<w:delText[^>]*>[\s\S]*?<\/w:delText>/g, '');
  xml = xml.replace(/<w:tab\s*\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n');
  return dec(xml.replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const decEnt = s => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&#(\d+);/g, (m, c) => String.fromCharCode(+c)).replace(/&#x([0-9a-f]+);/gi, (m, c) => String.fromCharCode(parseInt(c, 16))).replace(/&amp;/g, '&');
const tidy = t => t.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function odtText(buf) {
  let x = readZipEntry(buf, 'content.xml').toString('utf8');
  x = x.replace(/<text:tab\s*\/>/g, '\t').replace(/<text:line-break\s*\/>/g, '\n').replace(/<text:s(\s+text:c="(\d+)")?\s*\/>/g, (m, a, n) => ' '.repeat(+n || 1)).replace(/<\/text:(p|h)>/g, '\n');
  return tidy(decEnt(x.replace(/<[^>]+>/g, '')));
}
function rtfText(src) {
  const cp = [0x20AC, 0x81, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8D, 0x017D, 0x8F, 0x90, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x9D, 0x017E, 0x0178];
  let t = src.replace(/\{\\\*[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '');
  for (let i = 0; i < 4; i++) t = t.replace(/\{\\(fonttbl|colortbl|stylesheet|info|pict|header|footer)[^{}]*(\{[^{}]*(\{[^{}]*\}[^{}]*)*\}[^{}]*)*\}/g, '');
  t = t.replace(/\\'([0-9a-f]{2})/gi, (m, h) => { const n = parseInt(h, 16); return String.fromCharCode(n >= 0x80 && n < 0xA0 ? cp[n - 0x80] : n); })
    .replace(/\\u(-?\d+)\??./g, (m, n) => String.fromCharCode(+n < 0 ? +n + 65536 : +n))
    .replace(/\\(par|line)\b ?/g, '\n').replace(/\\tab\b ?/g, '\t').replace(/\\~/g, ' ').replace(/\\_/g, '-').replace(/\\([{}\\])/g, '$1')
    .replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
  return tidy(t);
}
function htmlText(s) {
  return tidy(decEnt(s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, '')));
}
function plain(buf) {
  let s = buf.toString('utf8'); if (s.includes('\uFFFD')) s = buf.toString('latin1');
  return tidy(s.replace(/^\uFEFF/, ''));
}
async function pdfText(buf) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, verbosity: 0 }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const items = (await (await doc.getPage(p)).getTextContent()).items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5] }));
    items.sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
    let line = '', ly = null;
    items.forEach(i => { if (ly !== null && Math.abs(i.y - ly) > 3) { out.push(line.trim()); line = ''; } line += (line ? ' ' : '') + i.s.trim(); ly = i.y; });
    if (line) out.push(line.trim()); out.push('');
  }
  return tidy(out.join('\n'));
}

/* Legge il testo di un file qualsiasi tra i più comuni per un contratto. */
async function readTextFile(file) {
  const ext = require('path').extname(file).toLowerCase(), buf = fs.readFileSync(file);
  let t = '';
  if (ext === '.docx' || ext === '.dotx') t = xmlToText(readZipEntry(buf, 'word/document.xml').toString('utf8'));
  else if (ext === '.odt' || ext === '.ott') t = odtText(buf);
  else if (ext === '.rtf') t = rtfText(buf.toString('latin1'));
  else if (ext === '.html' || ext === '.htm') t = htmlText(buf.toString('utf8'));
  else if (ext === '.pdf') t = await pdfText(buf);
  else if (ext === '.doc') throw new Error('Il vecchio formato .doc non si può leggere: aprilo in Word e salvalo come .docx (oppure come PDF), poi caricalo.');
  else t = plain(buf);
  if (!t) throw new Error(ext === '.pdf' ? 'Nel PDF non c\'è testo (forse è una scansione): serve un PDF con testo selezionabile.' : 'Il file non contiene testo.');
  return t;
}
module.exports = { readTextFile, xmlToText };
