const { app, BrowserWindow, session, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

function findAudiveris() {
  const candidates = [process.env.AUDIVERIS_EXE, 'C:\\Program Files\\Audiveris\\Audiveris.exe', 'C:\\Program Files (x86)\\Audiveris\\Audiveris.exe', path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Audiveris', 'Audiveris.exe')].filter(Boolean);
  return candidates.find((x) => fs.existsSync(x)) || null;
}
function findMxl(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findMxl(f); if (r) return r; }
    else if (/\.(mxl|xml|musicxml)$/i.test(e.name) && !/\.omr$/i.test(e.name)) return f;
  }
  return null;
}
const jobs = new Map();
let nextJob = 0;
ipcMain.handle('noteo:omr-cancel', (_e, id) => {
  const job = jobs.get(id);
  if (!job) return false;
  job.cancelled = true;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(job.child.pid), '/T', '/F'], { windowsHide: true });
  else job.child.kill('SIGTERM');
  return true;
});
ipcMain.handle('noteo:omr', async (event, bytes) => {
  const exe = findAudiveris();
  const log = path.join(os.tmpdir(), 'noteo-omr.log');
  if (!exe) throw new Error('Audiveris is not installed. Expected: C:\\Program Files\\Audiveris\\Audiveris.exe (or set AUDIVERIS_EXE). Install: https://github.com/Audiveris/audiveris');
  const inputBytes = Buffer.from(bytes);
  if (inputBytes.length < 8 || inputBytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('This file is corrupt or is not a PDF.');
  if (/\/Encrypt\b/.test(inputBytes.subarray(0, Math.min(inputBytes.length, 1024 * 1024)).toString('latin1'))) throw new Error('This PDF is encrypted. Save an unencrypted copy before importing it.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noteo-omr-'));
  const input = path.join(dir, 'score.pdf'), out = path.join(dir, 'out');
  fs.writeFileSync(input, inputBytes);
  const id = ++nextJob;
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(exe, ['-batch', '-export', '-output', out, input], { windowsHide: true });
      const job = { child, cancelled: false };
      jobs.set(id, job);
      const stream = fs.createWriteStream(log);
      let tail = '', total = 0;
      const read = (chunk) => {
        const text = String(chunk); stream.write(text); tail = (tail + '\n' + text).slice(-12000);
        const count = /Book\s+\d+\s+\|\s+(\d+) sheets in/.exec(text);
        if (count) total = +count[1];
        const re = /#(\d+)[\]\s]/g;
        let match, page = 0;
        while ((match = re.exec(text))) page = Math.max(page, +match[1]);
        if (page && !event.sender.isDestroyed()) event.sender.send('noteo:omr-progress', { id, page, total, phase: 'recognition' });
      };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.on('error', (err) => { stream.end(); reject(new Error(`Could not start Audiveris: ${err.message} [log: ${log}]`)); });
      child.on('close', (code, signal) => {
        stream.end(); jobs.delete(id);
        if (job.cancelled) return reject(new Error('PDF recognition cancelled.'));
        if (code !== 0) return reject(new Error(`Audiveris stopped (code ${code ?? signal ?? '?'}): ${tail.split('\n').filter((l) => /ERROR|FATAL|Exception|Error/.test(l)).slice(-5).join(' | ') || tail.split('\n').filter(Boolean).slice(-4).join(' | ')} [log: ${log}]`));
        resolve();
      });
    });
    const f = fs.existsSync(out) ? findMxl(out) : null;
    if (!f) throw new Error(`Audiveris found no exportable score in this PDF. [log: ${log}]`);
    return { name: path.basename(f), data: fs.readFileSync(f), log };
  } finally {
    jobs.delete(id);
    fs.rmSync(dir, { recursive: true, force: true });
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
