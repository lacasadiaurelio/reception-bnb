'use strict';
/* Sincronizzazione tra computer sulla stessa rete locale (nessun server esterno).
   - Tutti i PC dello stesso gruppo condividono una chiave segreta, ricevuta con l'abbinamento a PIN.
   - Ogni scambio è cifrato (AES-256-GCM) e riconosciuto con la chiave: senza, il PC non risponde.
   - I PC si ritrovano da soli sulla rete (UDP) e si scambiano solo i record cambiati. */
const dgram = require('dgram');
const http = require('http');
const os = require('os');
const crypto = require('crypto');

const DPORT = 41236, HPORT = 41237, SKEW = 10 * 60 * 1000, MAXBODY = 200 * 1024 * 1024;
let st = null;

const encKey = key => crypto.createHash('sha256').update('rcs-enc:' + key).digest();
const discTag = key => crypto.createHmac('sha256', key).update('disc').digest('hex').slice(0, 16);
function seal(enc, obj) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', enc, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { iv: iv.toString('base64'), ct: ct.toString('base64'), tag: c.getAuthTag().toString('base64') };
}
function unseal(enc, m) {
  const d = crypto.createDecipheriv('aes-256-gcm', enc, Buffer.from(m.iv, 'base64')); d.setAuthTag(Buffer.from(m.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(m.ct, 'base64')), d.final()]).toString('utf8'));
}
function lanIps() {
  const out = [];
  Object.values(os.networkInterfaces()).forEach(l => (l || []).forEach(a => { if (a.family === 'IPv4' && !a.internal) out.push(a); }));
  return out;
}
const bcastOf = a => { const ip = a.address.split('.').map(Number), m = a.netmask.split('.').map(Number); return ip.map((x, i) => (x | (~m[i] & 255))).join('.'); };

function stop() {
  const s = st; if (!s) return; st = null;
  try { s.udp.close(); } catch (_) {}
  try { s.srv.close(); s.srv.closeAllConnections && s.srv.closeAllConnections(); } catch (_) {}
}

/* Avvia il PC come "ascoltatore" del gruppo. handler(op, body, me, fromIp) → risposta (promessa). */
function start(cfg, handler) {
  stop();
  return new Promise(resolve => {
    if (!cfg || !/^[0-9a-f]{16,}$/.test(cfg.key || '') || !cfg.gid || !cfg.dev) return resolve({ error: 'Configurazione non valida' });
    const s = st = { gid: cfg.gid, dev: cfg.dev, enc: encKey(cfg.key), tag: discTag(cfg.key), name: os.hostname(), port: 0 };
    s.srv = http.createServer((req, res) => {
      const end = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(o == null ? '' : JSON.stringify(o)); };
      if (req.method !== 'POST' || req.url !== '/s') return end(404);
      const chunks = []; let n = 0;
      req.on('data', d => { n += d.length; if (n > MAXBODY) { req.destroy(); return; } chunks.push(d); });
      req.on('end', async () => {
        if (st !== s) return end(410);
        let m, q; try { m = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { return end(400); }
        if (!m || m.g !== s.gid) return end(403);
        try { q = unseal(s.enc, m); } catch (_) { return end(403); }
        if (!q || Math.abs(Date.now() - Number(q.ts)) > SKEW) return end(403, { err: 'orologio' });
        try {
          const r = await handler(q.op, q.body, q.me || {}, String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''));
          end(200, seal(s.enc, { ts: Date.now(), res: r }));
        } catch (e) { end(500, { err: String(e && e.message || e) }); }
      });
    });
    s.srv.on('error', () => {});
    const listen = port => s.srv.listen(port, '0.0.0.0');
    let tried = false;
    s.srv.on('error', e => { if (!tried && e.code === 'EADDRINUSE') { tried = true; listen(0); } });
    s.srv.on('listening', () => {
      s.port = s.srv.address().port;
      const udp = s.udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udp.on('error', () => {});
      udp.on('message', (m, r) => {
        if (String(m) !== 'RCS?' + s.tag || st !== s) return;
        udp.send(Buffer.from(JSON.stringify({ app: 'rcs', dev: s.dev, name: s.name, p: s.port })), r.port, r.address);
      });
      udp.bind(DPORT, () => {});
      resolve({ port: s.port, name: s.name, ips: lanIps().map(a => a.address) });
    });
    listen(HPORT);
  });
}

/* Cerca gli altri PC del gruppo sulla rete (circa 1,5 secondi). */
function scan() {
  return new Promise(resolve => {
    const s = st; if (!s) return resolve([]);
    const found = {}; let u;
    try { u = dgram.createSocket({ type: 'udp4', reuseAddr: true }); } catch (_) { return resolve([]); }
    u.on('error', () => { try { u.close(); } catch (_) {} });
    u.on('message', (m, r) => {
      try { const j = JSON.parse(String(m)); if (j && j.app === 'rcs' && j.dev && j.dev !== s.dev && j.p) found[j.dev] = { dev: j.dev, name: String(j.name || r.address), ip: r.address, port: j.p }; } catch (_) {}
    });
    u.bind(0, () => {
      try { u.setBroadcast(true); } catch (_) {}
      const msg = Buffer.from('RCS?' + s.tag), targets = ['255.255.255.255'].concat(lanIps().map(bcastOf));
      const send = () => targets.forEach(t => { try { u.send(msg, DPORT, t); } catch (_) {} });
      send(); setTimeout(send, 600);
    });
    setTimeout(() => { try { u.close(); } catch (_) {} resolve(Object.values(found)); }, 1500);
  });
}

/* Chiede qualcosa a un altro PC del gruppo. */
function request(ip, port, op, body, me) {
  return new Promise((resolve, reject) => {
    const s = st; if (!s) return reject(new Error('sincronizzazione spenta'));
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(String(ip)) || !(port > 0 && port < 65536)) return reject(new Error('indirizzo non valido'));
    const data = JSON.stringify(Object.assign({ g: s.gid }, seal(s.enc, { ts: Date.now(), op, body, me })));
    const r = http.request({ host: ip, port, path: '/s', method: 'POST', timeout: 60000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
      const chunks = []; res.on('data', d => chunks.push(d));
      res.on('end', () => {
        const txt = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode === 403) return reject(new Error('l\'altro PC non riconosce questo gruppo o ha l\'orologio sbagliato'));
        if (res.statusCode !== 200) return reject(new Error('risposta ' + res.statusCode));
        try { resolve(unseal(s.enc, JSON.parse(txt)).res); } catch (_) { reject(new Error('risposta non valida')); }
      });
    });
    r.on('timeout', () => r.destroy(new Error('nessuna risposta')));
    r.on('error', e => reject(new Error(e.code === 'ECONNREFUSED' ? 'PC spento o programma chiuso' : (e.message || 'errore di rete'))));
    r.end(data);
  });
}

module.exports = { start, stop, scan, request };
