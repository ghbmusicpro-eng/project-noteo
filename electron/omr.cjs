/**
 * PDF -> MusicXML through Audiveris (separate program, AGPL, installed by the user).
 *
 * Audiveris refuses to export a book when ONE page fails (and still exits with code 0), so:
 *   1. transcribe the whole book (-transcribe -save -export), reporting progress per page;
 *   2. if no score came out, read the log for the pages that failed, and export every run of
 *      good pages on its own (-sheets a-b) from the saved .omr book, copying each result away
 *      (Audiveris writes them all to the same file name);
 *   3. return the parts in page order plus the list of skipped pages.
 * Each import gets its own folder and log; the folder is deleted on success and kept on failure.
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000; // whole job
const DEFAULT_IDLE_MS = 6 * 60 * 1000;     // no output from Audiveris for this long = stuck

function findAudiveris() {
  const candidates = [process.env.AUDIVERIS_EXE, 'C:\\Program Files\\Audiveris\\Audiveris.exe', 'C:\\Program Files (x86)\\Audiveris\\Audiveris.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Audiveris', 'Audiveris.exe'), '/Applications/Audiveris.app/Contents/MacOS/Audiveris', '/opt/audiveris/bin/Audiveris'].filter(Boolean);
  return candidates.find((x) => fs.existsSync(x)) || null;
}

/** All MusicXML files under dir, sorted (movement files score.mvt1.mxl, score.mvt2.mxl ... keep their order). */
function findScores(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...findScores(f));
    else if (/\.(mxl|musicxml|xml)$/i.test(e.name) && !/^(book|META-INF|container)\.xml$/i.test(e.name)) out.push(f);
  }
  const mvt = (f) => { const m = /\.mvt(\d+)\./i.exec(f); return m ? +m[1] : 0; };
  return out.sort((a, b) => mvt(a) - mvt(b) || a.localeCompare(b));
}

/** Facts read from Audiveris' log text. */
function parseLog(text) {
  const total = +(/(\d+) sheets in /.exec(text)?.[1] ?? 0);
  const failed = new Set();
  for (const m of text.matchAll(/#(\d+)\][^\n]*(Error processing stub|Exception in sheet|could not process)/gi)) failed.add(+m[1]);
  const exportBlocked = /Could not export since transcription did not complete/i.test(text);
  return { total, failed: [...failed].sort((a, b) => a - b), exportBlocked };
}

/** Runs of consecutive good pages: total 22, failed [19] -> [[1,18],[20,22]]. */
function goodRuns(total, failed) {
  const bad = new Set(failed);
  const runs = [];
  let start = 0;
  for (let p = 1; p <= total + 1; p++) {
    const ok = p <= total && !bad.has(p);
    if (ok && !start) start = p;
    if (!ok && start) { runs.push([start, p - 1]); start = 0; }
  }
  return runs;
}

/** Highest page number mentioned in a log chunk ("[score#7]"). */
const pageIn = (text) => {
  let page = 0;
  for (const m of text.matchAll(/#(\d+)\]/g)) page = Math.max(page, +m[1]);
  return page;
};

function checkPdf(bytes) {
  if (bytes.length < 8 || bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('This file is corrupt or is not a PDF.');
  if (/\/Encrypt\b/.test(bytes.subarray(0, Math.min(bytes.length, 1024 * 1024)).toString('latin1'))) throw new Error('This PDF is encrypted. Save an unencrypted copy before importing it.');
}

/**
 * One Audiveris run. Resolves with the log text of the run (whatever the exit code: Audiveris exits 0
 * on failed exports, so callers judge success by the files produced).
 */
function runAudiveris(exe, args, job, onText, timeouts) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { windowsHide: true });
    job.child = child;
    let text = '';
    let idle;
    const kick = () => { clearTimeout(idle); idle = setTimeout(() => { job.reason = 'stalled'; kill(child); }, timeouts.idle); };
    const read = (chunk) => { const s = String(chunk); text += s; job.log.write(s); kick(); onText(s); };
    kick();
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('error', (err) => { clearTimeout(idle); reject(new Error(`Could not start Audiveris: ${err.message}`)); });
    child.on('close', () => { clearTimeout(idle); job.child = null; resolve(text); });
  });
}

function kill(child) {
  if (!child) return;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
  else child.kill('SIGTERM');
}

/**
 * Converts a PDF. progress({ phase, page, total, skipped }) is called as pages are read.
 * Returns { parts: [{ sheets:[from,to], name, data }], skipped: number[], total, logPath }.
 */
async function convertPdf(bytes, { exe = findAudiveris(), job = {}, progress = () => {}, timeoutMs = DEFAULT_TIMEOUT_MS, idleMs = DEFAULT_IDLE_MS } = {}) {
  if (!exe) throw new Error('Audiveris is not installed. Expected: C:\\Program Files\\Audiveris\\Audiveris.exe (or set AUDIVERIS_EXE). Install: https://github.com/Audiveris/audiveris/releases');
  const input = Buffer.from(bytes);
  checkPdf(input);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noteo-omr-'));
  const logPath = path.join(dir, 'audiveris.log');
  job.log = fs.createWriteStream(logPath);
  job.cancelled = false;
  const pdf = path.join(dir, 'score.pdf'), out = path.join(dir, 'out');
  fs.writeFileSync(pdf, input);
  const timeouts = { idle: idleMs };
  const overall = setTimeout(() => { job.reason = 'timeout'; kill(job.child); }, timeoutMs);
  let ok = false;
  try {
    let total = 0;
    const firstLog = await runAudiveris(exe, ['-batch', '-transcribe', '-save', '-export', '-output', out, '--', pdf], job, (s) => {
      total ||= parseLog(s).total;
      const page = pageIn(s);
      if (page) progress({ phase: 'recognition', page, total });
    }, timeouts);
    if (job.cancelled) throw new Error('PDF recognition cancelled.');
    if (job.reason === 'timeout') throw new Error(`Audiveris took longer than ${Math.round(timeoutMs / 60000)} min and was stopped.`);
    if (job.reason === 'stalled') throw new Error('Audiveris stopped responding and was stopped.');
    const facts = parseLog(firstLog);
    total = facts.total || total;
    let parts = findScores(out).map((f) => ({ sheets: [1, total], file: f }));
    let skipped = [];
    if (!parts.length && facts.failed.length && facts.failed.length < total) {
      // one or more pages failed: export the good runs one by one from the saved book
      skipped = facts.failed;
      const book = findBook(out);
      if (!book) throw new Error('Audiveris did not save its book; cannot recover the readable pages.');
      const runs = goodRuns(total, skipped);
      for (let i = 0; i < runs.length; i++) {
        const [a, b] = runs[i];
        progress({ phase: 'export', page: i + 1, total: runs.length, skipped });
        for (const f of findScores(path.dirname(book))) fs.rmSync(f, { force: true });
        await runAudiveris(exe, ['-batch', '-export', '-sheets', a === b ? String(a) : `${a}-${b}`, '--', book], job, () => {}, timeouts);
        if (job.cancelled) throw new Error('PDF recognition cancelled.');
        const produced = findScores(path.dirname(book));
        produced.forEach((f, k) => {
          const keep = path.join(dir, `part-${String(i).padStart(3, '0')}-${k}${path.extname(f)}`);
          fs.renameSync(f, keep);
          parts.push({ sheets: [a, b], file: keep });
        });
      }
    }
    if (!parts.length) {
      const why = facts.failed.length ? `pages ${facts.failed.join(', ')} could not be read` : 'no score was recognised';
      throw new Error(`Audiveris found no exportable score in this PDF (${why}).`);
    }
    ok = true;
    return { parts: parts.map((p) => ({ sheets: p.sheets, name: path.basename(p.file), data: fs.readFileSync(p.file) })), skipped, total, logPath };
  } catch (e) {
    e.message += ` [log: ${logPath}]`;
    throw e;
  } finally {
    clearTimeout(overall);
    // the log must be closed before its folder can be removed (Windows keeps open files locked)
    await new Promise((resolve) => job.log.end(resolve));
    // keep the folder (book, pages, log) when something went wrong, for diagnosis. Cleaning up is
    // best effort: a file still locked (Java may linger a moment) must never cancel a good import.
    if (ok) removeLater(dir);
  }
}

/** Removes a folder, retrying while Windows still holds a lock; never throws. */
function removeLater(dir, attempt = 0) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch {
    if (attempt < 5) setTimeout(() => removeLater(dir, attempt + 1), 2000);
  }
}

function findBook(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findBook(f); if (r) return r; }
    else if (/\.omr$/i.test(e.name)) return f;
  }
  return null;
}

module.exports = { convertPdf, findAudiveris, parseLog, goodRuns, findScores, checkPdf, kill };
