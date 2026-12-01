const { app, BrowserWindow, session, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const { convertPdf, kill } = require('./omr.cjs');

const jobs = new Map();
let nextJob = 0;
ipcMain.handle('noteo:omr-cancel', (_e, id) => {
  const job = jobs.get(id);
  if (!job) return false;
  job.cancelled = true;
  kill(job.child);
  return true;
});
/** PDF bytes -> { id, parts: [{ sheets, name, data }], skipped, total }. Progress events carry the same id. */
ipcMain.handle('noteo:omr', async (event, bytes) => {
  const id = ++nextJob;
  const job = { child: null, cancelled: false };
  jobs.set(id, job);
  const send = (data) => { if (!event.sender.isDestroyed()) event.sender.send('noteo:omr-progress', { id, ...data }); };
  send({ phase: 'start', page: 0, total: 0 });
  try {
    const r = await convertPdf(bytes, { job, progress: send });
    return { id, parts: r.parts, skipped: r.skipped, total: r.total };
  } finally {
    jobs.delete(id);
  }
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640, backgroundColor: '#3b1c5a', title: 'Noteo', icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const ses = session.defaultSession;
  const allowed = new Set(['midi', 'midiSysex', 'media', 'audioCapture']);
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  if (process.env.NOTEO_DEV_URL) win.loadURL(process.env.NOTEO_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => {
  for (const { child } of jobs.values()) child.kill();
  if (process.platform !== 'darwin') app.quit();
});
