'use strict';
/* Logica di sincronizzazione tra più dispositivi: orari di modifica, cancellazioni e unione dei dati. Nessun accesso alla rete. */
(function (root) {
  const COLL = ['units', 'bookings', 'quotes', 'expenses', 'bkAdj', 'receipts', 'messages'];
  const LOCAL_ONLY_SETTINGS = ['backupDir', 'sync', 'lan', 'contract']; // dipende dal singolo PC
  const TOMB_DAYS = 120;

  const strip = r => { const c = Object.assign({}, r); delete c.upd; return JSON.stringify(c); };
  const setStr = s => { const c = Object.assign({}, s); LOCAL_ONLY_SETTINGS.forEach(k => delete c[k]); return JSON.stringify(c); };

  /* Registra chi è cambiato dall'ultimo salvataggio. snap = {coll:{id:hash}, set:hash} (può essere null al primo avvio). */
  function stamp(S, snap, now) {
    now = now || Date.now();
    S.del = S.del || [];
    const next = { set: setStr(S.settings || {}) };
    COLL.forEach(c => {
      S[c] = S[c] || [];
      next[c] = {};
      S[c].forEach(r => {
        const h = strip(r); next[c][r.id] = h;
        if (!r.upd) r.upd = now;                                  // record nuovo o mai registrato
        else if (snap && snap[c] && snap[c][r.id] !== undefined && snap[c][r.id] !== h) r.upd = now; // modificato
        else if (snap && snap[c] && snap[c][r.id] === undefined) r.upd = now; // comparso dopo lo snapshot
      });
      if (snap && snap[c]) Object.keys(snap[c]).forEach(id => {
        if (next[c][id] === undefined && !S.del.some(d => d.c === c && d.id === id && d.upd >= 0)) S.del.push({ c, id, upd: now });
      });
    });
    // se un record cancellato riappare (es. ripristino), la cancellazione non vale più
    S.del = S.del.filter(d => !(S[d.c] || []).some(r => r.id === d.id && r.upd > d.upd));
    S.del = S.del.filter(d => now - d.upd < TOMB_DAYS * 864e5);
    if (!snap || snap.set !== next.set || !S.settingsUpd) S.settingsUpd = (snap && snap.set === next.set && S.settingsUpd) ? S.settingsUpd : now;
    return next;
  }

  /* Fotografia dello stato attuale senza modificare nulla (da usare dopo un'unione, per non ri-datare i record ricevuti). */
  function snapshot(S) {
    const sn = { set: setStr(S.settings || {}) };
    COLL.forEach(c => { sn[c] = {}; (S[c] || []).forEach(r => { sn[c][r.id] = strip(r); }); });
    return sn;
  }

  /* Unisce locale e remoto. Restituisce {state, changed}: changed = true se il risultato differisce dal locale. */
  function merge(local, remote) {
    const out = JSON.parse(JSON.stringify(local)); let changed = false;
    const del = new Map();
    [].concat(local.del || [], remote.del || []).forEach(d => { const k = d.c + '|' + d.id, o = del.get(k); if (!o || d.upd > o.upd) del.set(k, d); });
    COLL.forEach(c => {
      const mine = new Map((out[c] || []).map(r => [r.id, r]));
      (remote[c] || []).forEach(r => {
        const m = mine.get(r.id);
        if (!m) mine.set(r.id, r);
        else if ((r.upd || 0) > (m.upd || 0)) mine.set(r.id, r);
      });
      const res = [];
      const order = (out[c] || []).map(r => r.id).concat((remote[c] || []).map(r => r.id));
      const seen = new Set();
      order.forEach(id => {
        if (seen.has(id)) return; seen.add(id);
        const r = mine.get(id), d = del.get(c + '|' + id);
        if (!r) return;
        if (d && d.upd >= (r.upd || 0)) return;   // cancellato dopo l'ultima modifica
        res.push(r);
      });
      if (JSON.stringify(res) !== JSON.stringify(out[c] || [])) changed = true;
      out[c] = res;
    });
    out.del = Array.from(del.values()).filter(d => Date.now() - d.upd < TOMB_DAYS * 864e5);
    if (JSON.stringify(out.del) !== JSON.stringify(local.del || [])) changed = true;
    if ((remote.settingsUpd || 0) > (local.settingsUpd || 0) && remote.settings) {
      const keep = {}; LOCAL_ONLY_SETTINGS.forEach(k => { keep[k] = (local.settings || {})[k]; });
      out.settings = Object.assign({}, remote.settings, keep); out.settingsUpd = remote.settingsUpd; changed = true;
    }
    return { state: out, changed };
  }

  /* Identificativo fisso per le prenotazioni importate da Booking: lo stesso su ogni PC, così non si duplicano. */
  const icalId = (unitId, uidKey) => 'ic:' + unitId + ':' + uidKey;

  const api = { COLL, stamp, snapshot, merge, icalId, setStr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SyncCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
