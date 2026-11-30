const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage, Menu } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');

let win;
app.setName('Reception');
const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), 'dati.json');
// Dati di versioni precedenti: vengono importati solo se l'utente lo chiede.
const legacyFiles = () => ['LCA Gestionale', 'lca-gestionale'].map(d => path.join(app.getPath('appData'), d, 'lca-dati.json')).filter(f => fs.existsSync(f));

function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 650,
    title: 'Reception', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
  // Link esterni (WhatsApp, Booking, video) sempre nel browser di sistema.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

ipcMain.handle('load', () => {
  try { return fs.existsSync(dataFile()) ? JSON.parse(fs.readFileSync(dataFile(), 'utf8')) : null; }
  catch (e) {
    // File danneggiato: lo conservo e riparto da zero senza perdere nulla.
    try { fs.copyFileSync(dataFile(), dataFile() + '.danneggiato-' + Date.now()); } catch (_) {}
    return null;
  }
});

ipcMain.handle('save', (e, state, backupDir) => {
  try {
    fs.mkdirSync(dataDir(), { recursive: true });
    writeAtomic(dataFile(), JSON.stringify(state));
    let backup = null;
    if (backupDir && fs.existsSync(backupDir)) {
      const d = new Date(); const pad = n => String(n).padStart(2, '0');
      const name = `reception-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
      writeAtomic(path.join(backupDir, name), JSON.stringify(state));
      backup = name;
      const old = fs.readdirSync(backupDir).filter(f => /^(?:lca|reception)-backup-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(0, -60);
      old.forEach(f => { try { fs.unlinkSync(path.join(backupDir, f)); } catch (_) {} });
    }
    return { ok: true, backup };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});

ipcMain.handle('fetchFeed', async (e, url) => {
  try {
    if (!/^https:\/\//i.test(url)) return { ok: false, error: 'indirizzo non https' };
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Reception/1.3' } });
    clearTimeout(t);
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
    return { ok: true, text: await r.text() };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});

const BK_RE = /^(?:lca|reception)-backup-\d{4}-\d{2}-\d{2}\.json$/;
/* cartella dei backup di base: Documenti del PC */
ipcMain.handle('defaultBackup', () => { try { const d = path.join(app.getPath('documents'), 'Reception - Backup'); fs.mkdirSync(d, { recursive: true }); return d; } catch (_) { return ''; } });
/* sposta le copie già fatte nella nuova cartella (copia e poi toglie le vecchie) */
ipcMain.handle('moveBackups', (e, from, to) => {
  try {
    if (!from || !to || path.resolve(from) === path.resolve(to) || !fs.existsSync(from)) return 0;
    fs.mkdirSync(to, { recursive: true }); let n = 0;
    fs.readdirSync(from).filter(f => BK_RE.test(f)).forEach(f => { const dst = path.join(to, f); if (!fs.existsSync(dst)) fs.copyFileSync(path.join(from, f), dst); if (fs.existsSync(dst)) { fs.unlinkSync(path.join(from, f)); n++; } });
    return n;
  } catch (_) { return -1; }
});
ipcMain.handle('chooseFolder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('chooseImage', async (e, maxW) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Immagini', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
  if (r.canceled) return null;
  let img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) return null;
  const s = img.getSize();
  if (s.width > (maxW || 900)) img = img.resize({ width: maxW || 900, quality: 'good' });
  return 'data:image/jpeg;base64,' + img.toJPEG(82).toString('base64');
});

/* sincronizzazione tra PC sulla stessa rete: il programma risponde agli altri PC e inoltra la richiesta alla finestra, che ha i dati */
const lansync = require('./lansync.js');
const lsPend = new Map(); let lsId = 0;
ipcMain.handle('lanSyncStart', (e, cfg) => lansync.start(cfg, (op, body, me, from) => new Promise((res, rej) => {
  if (!win || win.isDestroyed()) return rej(new Error('programma non pronto'));
  const id = ++lsId, t = setTimeout(() => { lsPend.delete(id); rej(new Error('timeout')); }, 60000);
  lsPend.set(id, { res, t }); win.webContents.send('lanSyncIn', id, op, body, me, from);
})));
ipcMain.handle('lanSyncOut', (e, id, r) => { const p = lsPend.get(id); if (p) { clearTimeout(p.t); lsPend.delete(id); p.res(r); } return true; });
ipcMain.handle('lanSyncStop', () => { lansync.stop(); return true; });
ipcMain.handle('lanSyncScan', () => lansync.scan());
ipcMain.handle('lanSyncReq', async (e, ip, port, op, body, me) => { try { return { ok: true, res: await lansync.request(String(ip), Number(port), String(op), body, me) }; } catch (err) { return { ok: false, error: String(err && err.message || err) }; } });
const lan = require('./lanpair.js');
ipcMain.handle('lanHost', async (e, code) => {
  try { return await lan.startHost(String(code), reason => { try { e.sender.send('lan', reason); } catch (_) {} }); }
  catch (err) { return { error: 'Non riesco ad aprire l\'abbinamento sulla rete: ' + (err && err.message || err) }; }
});
ipcMain.handle('lanStop', () => { lan.stopHost('stop'); return true; });
ipcMain.handle('lanScan', () => lan.scan());
ipcMain.handle('lanPair', (e, ip, port, pin) => lan.pair(ip, Number(port), String(pin)));
ipcMain.handle('refocus', e => { try { const w = BrowserWindow.fromWebContents(e.sender); if (w) { w.blur(); w.focus(); e.sender.focus(); } } catch (_) {} return true; });
ipcMain.handle('copyText', (e, t) => { require('electron').clipboard.writeText(String(t)); return true; });
ipcMain.handle('openExternal', (e, url) => { if (/^(https?:\/\/|mailto:)/i.test(url)) shell.openExternal(url); });

ipcMain.handle('savePdf', async (e, html, suggested) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: suggested || 'preventivo.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 } });
  w.destroy();
  fs.writeFileSync(r.filePath, pdf);
  shell.showItemInFolder(r.filePath);
  return r.filePath;
});

ipcMain.handle('importDoc', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [
    { name: 'Documenti (Word, PDF, testo…)', extensions: ['docx', 'doc', 'odt', 'rtf', 'pdf', 'txt', 'md', 'html', 'htm'] },
    { name: 'Tutti i file', extensions: ['*'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try { return { name: path.basename(r.filePaths[0]), text: await require('./docx.js').readTextFile(r.filePaths[0]) }; }
  catch (err) { return { error: String(err && err.message || err) }; }
});

ipcMain.handle('printHtml', async (e, html) => {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    return await new Promise(res => w.webContents.print({ silent: false, printBackground: true, pageSize: 'A4', margins: { marginType: 'custom', top: 0.7, bottom: 0.7, left: 0.8, right: 0.8 } }, (ok, reason) => res({ ok, reason })));
  } finally { w.destroy(); }
});

ipcMain.handle('exportFile', async (e, text, suggested) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: suggested });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, text, 'utf8');
  return r.filePath;
});

ipcMain.handle('importFile', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Backup', extensions: ['json'] }] });
  if (r.canceled) return null;
  try { return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch (_) { return null; }
});

/* ---------- import fatture e riepiloghi Booking (PDF) ---------- */
ipcMain.handle('importBookingPdf', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Scegli fatture e riepiloghi pagamenti di Booking', properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF Booking', extensions: ['pdf'] }] });
  if (r.canceled) return null;
  const { parseBookingPdf } = require('./bookingpdf.js');
  const out = [];
  for (const f of r.filePaths.slice(0, 24)) {
    const name = path.basename(f);
    try { out.push(Object.assign({ name }, await parseBookingPdf(fs.readFileSync(f)))); }
    catch (e) { out.push({ name, kind: 'errore', msg: String((e && e.message) || e).slice(0, 160) }); }
  }
  return out;
});

/* ---------- aggiornamenti (GitHub Releases) ---------- */
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
const sendUpd = p => { if (win && !win.isDestroyed()) win.webContents.send('upd', p); };
autoUpdater.on('update-available', i => sendUpd({ s: 'available', v: i.version, notes: typeof i.releaseNotes === 'string' ? i.releaseNotes.replace(/<\/(h\d|p|ul)>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<\/li>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\n{2,}/g, '\n').trim().slice(0, 600) : '' }));
autoUpdater.on('update-not-available', () => sendUpd({ s: 'none' }));
autoUpdater.on('download-progress', p => sendUpd({ s: 'progress', pct: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', i => sendUpd({ s: 'ready', v: i.version }));
autoUpdater.on('error', e => sendUpd({ s: 'error', m: String((e && e.message) || e).slice(0, 200) }));
ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('updCheck', () => {
  if (!app.isPackaged) { sendUpd({ s: 'dev' }); return; }
  sendUpd({ s: 'checking' });
  autoUpdater.checkForUpdates().catch(() => {});
});
ipcMain.handle('updDownload', () => { autoUpdater.downloadUpdate().catch(() => {}); });
ipcMain.handle('updInstall', () => {
  try { if (fs.existsSync(dataFile())) fs.copyFileSync(dataFile(), dataFile() + '.prima-aggiornamento'); } catch (_) {}
  setImmediate(() => autoUpdater.quitAndInstall(true, true));
});

ipcMain.handle('legacyFound', () => !fs.existsSync(dataFile()) && legacyFiles().length > 0);
ipcMain.handle('legacyImport', () => { try { return JSON.parse(fs.readFileSync(legacyFiles()[0], 'utf8')); } catch (_) { return null; } });
