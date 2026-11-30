'use strict';
/* Abbinamento di due PC sulla stessa rete locale.
   - Il PC "ospite" mostra un PIN di 6 cifre e risponde alle ricerche sulla rete (UDP) per 2 minuti.
   - L'altro PC cerca, sceglie l'ospite e scrive il PIN.
   - Scambio di chiavi ECDH (nessuno che ascolta la rete vede il codice) + prova del PIN; il codice di
     collegamento viaggia cifrato (AES-256-GCM). Dopo 3 PIN sbagliati, o a fine abbinamento, tutto si chiude. */
const dgram = require('dgram');
const http = require('http');
const os = require('os');
const crypto = require('crypto');

const PORT = 41234, WINDOW_MS = 120000, MAX_TRIES = 3, MAGIC = 'RCP-PAIR?';
let host = null;

const b64 = b => Buffer.from(b).toString('base64');
const keyOf = (secret, pin) => crypto.createHash('sha256').update(Buffer.concat([Buffer.from('rcp-pair-v1'), secret, Buffer.from(String(pin))])).digest();
const mac = (key, label) => crypto.createHmac('sha256', key).update(label).digest('base64');
function lanIps() {
  const out = [];
  Object.values(os.networkInterfaces()).forEach(l => (l || []).forEach(a => { if (a.family === 'IPv4' && !a.internal) out.push(a); }));
  return out;
}
function ipOf(a) { return a.address; }
function bcastOf(a) { const ip = a.address.split('.').map(Number), m = a.netmask.split('.').map(Number); return ip.map((x, i) => (x | (~m[i] & 255))).join('.'); }

function stopHost(reason) {
  const h = host; if (!h) return; host = null;
  clearTimeout(h.timer);
  try { h.udp.close(); } catch (_) {}
  try { h.srv.close(); h.srv.closeAllConnections && h.srv.closeAllConnections(); } catch (_) {}
  if (h.onEnd) h.onEnd(reason || 'stop');
}

/* Ospite: avvia annuncio e server. onEnd(reason) con 'done' | 'expired' | 'tries' | 'stop'. */
function startHost(code, onEnd) {
  stopHost('stop');
  return new Promise((resolve, reject) => {
    const pin = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const sid = crypto.randomBytes(8).toString('hex');
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const h = host = { pin, sid, ecdh, tries: 0, onEnd, until: Date.now() + WINDOW_MS, keys: {} };
    h.srv = http.createServer((req, res) => {
      const done = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.method !== 'POST') return done(404, {});
      let body = ''; req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
      req.on('end', () => {
        if (host !== h) return done(410, { err: 'chiuso' });
        let j; try { j = JSON.parse(body); } catch (_) { return done(400, {}); }
        try {
          if (req.url === '/hello') { // scambio chiavi
            const secret = ecdh.computeSecret(Buffer.from(String(j.pub), 'base64'));
            const id = crypto.randomBytes(6).toString('hex'); h.keys[id] = secret;
            return done(200, { pub: b64(ecdh.getPublicKey()), id, sid });
          }
          if (req.url === '/get') { // prova del PIN
            const secret = h.keys[j.id]; if (!secret) return done(400, { err: 'sessione scaduta' });
            delete h.keys[j.id];
            const key = keyOf(secret, h.pin);
            const ok = typeof j.proof === 'string' && j.proof.length === mac(key, 'client').length && crypto.timingSafeEqual(Buffer.from(j.proof), Buffer.from(mac(key, 'client')));
            if (!ok) {
              h.tries++; done(403, { err: 'PIN errato', left: Math.max(0, MAX_TRIES - h.tries) });
              if (h.tries >= MAX_TRIES) setTimeout(() => stopHost('tries'), 100);
              return;
            }
            const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
            const enc = Buffer.concat([c.update(String(code), 'utf8'), c.final()]);
            done(200, { iv: b64(iv), ct: b64(enc), tag: b64(c.getAuthTag()) });
            setTimeout(() => stopHost('done'), 200);
            return;
          }
          done(404, {});
        } catch (e) { done(400, { err: 'richiesta non valida' }); }
      });
    });
    h.srv.on('error', e => { stopHost('stop'); reject(e); });
    h.srv.listen(0, '0.0.0.0', () => {
      const port = h.srv.address().port;
      const udp = h.udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udp.on('error', () => {}); // porta occupata: l'ospite resta raggiungibile con l'indirizzo manuale
      udp.on('message', (m, r) => {
        if (String(m) !== MAGIC || host !== h) return;
        const msg = Buffer.from(JSON.stringify({ app: 'rcp', n: os.hostname(), p: port, sid }));
        udp.send(msg, r.port, r.address);
      });
      udp.bind(PORT, () => {});
      h.timer = setTimeout(() => stopHost('expired'), WINDOW_MS);
      resolve({ pin, name: os.hostname(), port, ips: lanIps().map(ipOf), until: h.until });
    });
  });
}

/* Cerca gli ospiti in ascolto sulla rete (circa 2 secondi). */
function scan() {
  return new Promise(resolve => {
    const found = {}; let s;
    try { s = dgram.createSocket({ type: 'udp4', reuseAddr: true }); } catch (_) { return resolve([]); }
    s.on('error', () => { try { s.close(); } catch (_) {} resolve(Object.values(found)); });
    s.on('message', (m, r) => {
      try { const j = JSON.parse(String(m)); if (j && j.app === 'rcp' && j.p) found[r.address + ':' + j.p] = { name: String(j.n || r.address), ip: r.address, port: j.p }; } catch (_) {}
    });
    s.bind(0, () => {
      try { s.setBroadcast(true); } catch (_) {}
      const msg = Buffer.from(MAGIC), targets = ['255.255.255.255'].concat(lanIps().map(bcastOf));
      const send = () => targets.forEach(t => { try { s.send(msg, PORT, t); } catch (_) {} });
      send(); setTimeout(send, 700);
    });
    setTimeout(() => { try { s.close(); } catch (_) {} resolve(Object.values(found)); }, 2000);
  });
}

function post(ip, port, path, obj) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(obj);
    const r = http.request({ host: ip, port, path, method: 'POST', timeout: 6000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
      let b = ''; res.on('data', d => { b += d; });
      res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch (_) {} resolve({ status: res.statusCode, j }); });
    });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject);
    r.end(data);
  });
}

/* Cliente: riceve il codice di collegamento dall'ospite scelto. */
async function pair(ip, port, pin) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(String(ip)) || !(port > 0 && port < 65536)) return { ok: false, error: 'Indirizzo non valido.' };
  if (!/^\d{6}$/.test(String(pin))) return { ok: false, error: 'Il PIN è di 6 cifre.' };
  try {
    const e = crypto.createECDH('prime256v1'); e.generateKeys();
    const h = await post(ip, port, '/hello', { pub: b64(e.getPublicKey()) });
    if (h.status !== 200 || !h.j.pub) return { ok: false, error: 'L\'altro computer non ha più la finestra di abbinamento aperta.' };
    const key = keyOf(e.computeSecret(Buffer.from(h.j.pub, 'base64')), pin);
    const g = await post(ip, port, '/get', { id: h.j.id, proof: mac(key, 'client') });
    if (g.status === 403) return { ok: false, error: 'PIN errato.' + (g.j.left === 0 ? ' L\'abbinamento è stato chiuso: ripartire dall\'altro PC.' : ' Tentativi rimasti: ' + g.j.left + '.') };
    if (g.status !== 200) return { ok: false, error: 'Abbinamento non riuscito.' };
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(g.j.iv, 'base64')); d.setAuthTag(Buffer.from(g.j.tag, 'base64'));
    const code = Buffer.concat([d.update(Buffer.from(g.j.ct, 'base64')), d.final()]).toString('utf8');
    return { ok: true, code };
  } catch (e) { return { ok: false, error: 'Non riesco a raggiungere l\'altro computer. Controlla che sia sulla stessa rete e che il firewall di Windows consenta Reception.' }; }
}

module.exports = { startHost, stopHost, scan, pair };
