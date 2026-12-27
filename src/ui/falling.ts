import type { Piece, Note } from '../core/types';
import type { Inputs } from '../io/inputs';
import { h } from './dom';
import { makeWarp } from '../core/tempo';

/**
 * "Falling notes" practice: the piece scrolls towards a keyboard and WAITS at every note until the right key is played.
 * Wrong keys never advance the piece; the scroll speed follows how fast the player actually plays.
 */
const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (m: number) => BLACK.has(((m % 12) + 12) % 12);
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

interface Group { start: number; notes: { n: Note; hit: boolean }[] }

export interface FallingHandle { el: HTMLElement; stop: () => void; resume: () => void; follow: (beat: () => number | null) => void }

/** Progress survives switching views: it is keyed by piece id and kept in memory for the session. */
const SAVED = new Map<string, { gi: number; pos: number; hits: number; mistakes: number; hand: 'both' | 1 | 2; speed: number }>();

export function openFalling(piece: Piece, inputs: Inputs, labels: { back: string; start: string; both: string; right: string; left: string; again: string; done: string; wait: string }, opts: { embedded?: boolean; onClose?: () => void; hand?: 'both' | 1 | 2; onHand?: (h: 'both' | 1 | 2) => void } = {}): FallingHandle {
  const warp = makeWarp(piece.tempoMap);
  let hand: 'both' | 1 | 2 = 'both';
  let speed = 1; // multiplier of the written tempo
  let groups: Group[] = [];
  let gi = 0, pos = -2, running = false, mistakes = 0, hits = 0, total = 0, flashWrong = 0, finished = false;
  const down = new Set<number>();
  /** while "Listen to whole piece" plays, the view follows that beat instead of waiting for the player; progress is untouched */
  let demoGet: (() => number | null) | null = null;
  let demoPos: number | null = null;
  const wrongKeys = new Map<number, number>();

  const build = () => {
    const ns = piece.notes.filter((n) => hand === 'both' || n.staff === hand).sort((a, b) => a.start - b.start || a.midi - b.midi);
    groups = [];
    for (const n of ns) {
      const g = groups[groups.length - 1];
      if (g && Math.abs(g.start - n.start) < 1e-6) g.notes.push({ n, hit: false });
      else groups.push({ start: n.start, notes: [{ n, hit: false }] });
    }
    gi = 0; pos = -2; mistakes = 0; hits = 0; total = ns.length; finished = false; running = false; wrongKeys.clear();
  };
  const saved = SAVED.get(piece.id);
  if (saved) { hand = saved.hand; speed = saved.speed; }
  if (opts.hand !== undefined) hand = opts.hand;
  build();
  if (saved && saved.gi < groups.length) {
    gi = saved.gi; pos = saved.pos; hits = saved.hits; mistakes = saved.mistakes;
    groups.slice(0, gi).forEach((g) => g.notes.forEach((x) => { x.hit = true; }));
  }
  const remember = () => SAVED.set(piece.id, { gi, pos, hits, mistakes, hand, speed });
  const lo = opts.embedded ? 21 : Math.max(21, Math.min(...piece.notes.map((n) => n.midi)) - 2), hi = opts.embedded ? 108 : Math.min(108, Math.max(...piece.notes.map((n) => n.midi)) + 2);
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);

  const canvas = h('canvas', {}) as HTMLCanvasElement;
  const info = h('span', { class: 'dim' }, '');
  const startBtn = h('button', { class: 'primary', onclick: () => toggle() }, '▶ ' + labels.start);
  const speedLbl = h('span', {}, '100%');
  const speedIn = h('input', { type: 'range', min: '30', max: '150', value: String(Math.round(speed * 100)), oninput: () => { speed = +(speedIn as HTMLInputElement).value / 100; speedLbl.textContent = Math.round(speed * 100) + '%'; remember(); } });
  speedLbl.textContent = Math.round(speed * 100) + '%';
  const pill = (txt: string, val: 'both' | 1 | 2) => h('button', { class: 'pill' + (val === hand ? ' on' : ''), onclick: () => { hand = val; build(); remember(); opts.onHand?.(val); pills.forEach((p, i) => p.classList.toggle('on', [ 'both', 1, 2 ][i] === hand)); } }, txt);
  const pills = [pill(labels.both, 'both'), pill(labels.right, 1), pill(labels.left, 2)];
  const againBtn = h('button', { class: 'ghost', onclick: () => { build(); remember(); startBtn.textContent = '▶ ' + labels.start; } }, '↺ ' + labels.again);
  const shut = () => { remember(); cancelAnimationFrame(raf); offOn(); offOff(); document.removeEventListener('keydown', onKey); box.remove(); opts.onClose?.(); };
  const box = h('div', { class: opts.embedded ? 'fallingview embedded' : 'pdfreader fallingview' },
    h('div', { class: 'pdfbar' }, h('b', {}, '▼ ' + piece.title), info,
      h('span', { class: 'row' }, ...pills, h('label', {}, speedLbl, speedIn), againBtn, startBtn, opts.embedded ? '' : h('button', { class: 'ghost', onclick: shut }, '✕ ' + labels.back))),
    canvas);
  if (!opts.embedded) document.body.append(box);

  const toggle = () => { if (finished) { build(); } running = !running; startBtn.textContent = running ? '⏸' : '▶ ' + labels.start; if (!running) remember(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !opts.embedded) shut(); else if (e.key === ' ' && (!opts.embedded || box.isConnected)) { e.preventDefault(); toggle(); } };
  document.addEventListener('keydown', onKey);

  const offOn = inputs.on((m) => {
    down.add(m);
    if (finished) return;
    if (!running) { running = true; startBtn.textContent = '⏸'; }
    const g = groups[gi];
    if (!g) return;
    const need = g.notes.find((x) => !x.hit && x.n.midi === m);
    // a note may be played a little early (up to half a beat before it reaches the line)
    if (need && pos >= g.start - 0.6) {
      need.hit = true; hits++;
      if (g.notes.every((x) => x.hit)) { gi++; if (gi >= groups.length) { finished = true; running = false; startBtn.textContent = '↺'; } }
    } else { mistakes++; flashWrong = performance.now(); wrongKeys.set(m, performance.now()); }
  });
  const offOff = inputs.onOff((m) => { down.delete(m); });

  let raf = 0, last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const g = groups[gi];
    demoPos = demoGet ? demoGet() : null;
    if (running && !finished && demoPos == null) {
      // advance in tempo-warped time; stop at the next unplayed note until it is played
      const beatSec = 60 / piece.bpm / speed;
      const nextPos = warp.beatAt(warp.w(Math.max(0, pos)) + dt / beatSec);
      const np = pos < 0 ? Math.min(0, pos + dt / beatSec) : nextPos;
      pos = g && np > g.start ? g.start : np;
    }
    draw(g);
  };
  raf = requestAnimationFrame(frame);

  const draw = (g: Group | undefined) => {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const c = canvas.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const kbH = opts.embedded ? 0 : Math.min(150, H * 0.22), hitY = H - kbH - (opts.embedded ? 3 : 0);
    const kw = W / whites.length;
    const xOf = (m: number) => {
      if (!isBlack(m)) return whites.indexOf(m) * kw;
      return (whites.indexOf(m - 1) + 1) * kw - kw * 0.3;
    };
    const wOf = (m: number) => (isBlack(m) ? kw * 0.6 : kw);
    const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1d1424'); bg.addColorStop(1, '#33243d'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    if (opts.embedded) { c.fillStyle = 'rgba(255,255,255,.03)'; whites.forEach((m, i) => { if (i % 2) c.fillRect(i * kw, 0, kw, hitY); }); }
    // faint staff lines and treble clef on the left, so the lane reads like a score
    const laneTop = 46, laneBottom = Math.max(laneTop + 40, hitY - 14);
    const lineH = (laneBottom - laneTop) / 4;
    c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1;
    // main staff lines (treble clef)
    for (let i = 0; i < 5; i++) { const y = laneTop + lineH * i; c.beginPath(); c.moveTo(58, y); c.lineTo(W, y); c.stroke(); }
    // ledger lines above (high notes)
    for (let i = 1; i <= 4; i++) { const y = laneTop - lineH * i; c.beginPath(); c.moveTo(58, y); c.lineTo(W, y); c.stroke(); }
    // ledger lines below (low notes, treble)
    for (let i = 1; i <= 2; i++) { const y = laneBottom + lineH * i; c.beginPath(); c.moveTo(58, y); c.lineTo(W, y); c.stroke(); }
    // treble clef
    c.save(); c.globalAlpha = 0.45; c.fillStyle = '#f7e9c9'; c.font = `${Math.max(44, laneBottom - laneTop)}px 'Segoe UI Symbol', serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('\u{1D11E}', 6, (laneTop + laneBottom) / 2); c.restore();
    // bass clef (for reference, positioned where lower notes would be)
    c.save(); c.globalAlpha = 0.25; c.fillStyle = '#f7e9c9'; c.font = `${Math.max(32, lineH * 2)}px 'Segoe UI Symbol', serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('\u{1D122}', 10, laneBottom + lineH * 3); c.restore();
    // octave guide lines
    c.strokeStyle = 'rgba(255,255,255,.06)';
    for (const m of whites) if (m % 12 === 0) { c.beginPath(); c.moveTo(xOf(m), 0); c.lineTo(xOf(m), hitY); c.stroke(); }
    const pxPerBeat = hitY / 5.5;
    const p = demoPos ?? pos;
    const waiting = demoPos != null ? false : !!g && running === false ? false : !!g && pos >= g.start - 1e-6;
    const sounding = new Set<number>();
    if (demoPos != null) for (const n of piece.notes) if ((hand === 'both' || n.staff === hand) && n.start <= demoPos && n.start + n.dur > demoPos) sounding.add(n.midi);
    const firstIdx = demoPos != null ? Math.max(0, groups.findIndex((x) => x.start >= demoPos!) - 6) : Math.max(0, gi - 6);
    for (const grp of groups.slice(firstIdx)) {
      const y1 = hitY - (grp.start - p) * pxPerBeat;
      if (y1 < -400) break;
      for (const x of grp.notes) {
        const n = x.n, y0 = hitY - (n.start + n.dur - p) * pxPerBeat;
        if (y1 < 0 && y0 < 0) continue;
        if (y0 > H) continue;
        const nx = xOf(n.midi), nw = wOf(n.midi);
        const hot = grp === g && waiting && !x.hit;
        c.fillStyle = x.hit || (demoPos != null && n.start + n.dur <= demoPos) ? '#2fbf71' : n.staff === 1 ? '#ff6b57' : '#20b2aa';
        if (hot) c.fillStyle = (Math.floor(performance.now() / 250) % 2) ? '#ffd166' : c.fillStyle;
        const top = Math.max(-5, y0), hh = Math.max(18, Math.min(y1, hitY) - top - 2);
        c.save(); if (!x.hit) { c.shadowColor = c.fillStyle as string; c.shadowBlur = hot ? 26 : 10; } c.beginPath(); c.roundRect(nx + 1, top, nw - 2, hh, Math.min(12, nw / 2)); c.fill(); c.restore(); c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.roundRect(nx + 2, top + 1, Math.max(2, nw * 0.28), Math.max(2, hh - 2), 3); c.fill();
        if (hh > 24) { c.fillStyle = 'rgba(0,0,0,.6)'; c.font = `700 ${Math.min(16, Math.max(11, nw * 0.85))}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(NAMES[n.midi % 12], nx + nw / 2, Math.min(y1, hitY) - 10); c.textBaseline = 'alphabetic'; }
      }
    }
    // hit line and keyboard
    c.save(); c.shadowColor = '#ffd166'; c.shadowBlur = 12; c.fillStyle = '#ffd166'; c.fillRect(0, hitY - 2, W, 3); c.restore();
    const need = new Set(g ? g.notes.filter((x) => !x.hit).map((x) => x.n.midi) : []);
    if (kbH) for (const m of whites) { c.fillStyle = down.has(m) || sounding.has(m) ? '#2fbf71' : need.has(m) && waiting ? '#ffd166' : '#fffdf7'; c.fillRect(xOf(m) + 0.5, hitY, kw - 1, kbH); }
    if (kbH) for (let m = lo; m <= hi; m++) if (isBlack(m)) {
      c.fillStyle = down.has(m) || sounding.has(m) ? '#2fbf71' : need.has(m) && waiting ? '#d4a017' : '#1d1414';
      c.fillRect(xOf(m), hitY, wOf(m), kbH * 0.62);
    }
    if (kbH && g && waiting) for (const x of g.notes.filter((q) => !q.hit)) {
      const m = x.n.midi;
      c.fillStyle = '#1d1424'; c.font = `700 ${Math.min(13, wOf(m) * 0.7)}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(NAMES[m % 12], xOf(m) + wOf(m) / 2, hitY + (isBlack(m) ? kbH * 0.31 : kbH / 2));
      c.textBaseline = 'alphabetic';
    }
    for (const [m, t0] of wrongKeys) { const a = 1 - (performance.now() - t0) / 500; if (a <= 0) wrongKeys.delete(m); else { c.fillStyle = `rgba(229,72,77,${a})`; c.fillRect(xOf(m), hitY, wOf(m), isBlack(m) ? kbH * 0.62 : kbH); } }
    if (performance.now() - flashWrong < 250) { c.fillStyle = 'rgba(229,72,77,.12)'; c.fillRect(0, 0, W, hitY); }
    const acc = hits + mistakes ? Math.round((hits / (hits + mistakes)) * 100) : 100;
    info.textContent = demoPos != null ? '🔊' : finished ? `${labels.done} · ${acc}% · ${mistakes} ✗` : g && waiting && running ? `⏳ ${labels.wait}` : `${hits}/${total} · ${acc}%`;
  };
  return { el: box, stop: () => { running = false; startBtn.textContent = '▶ ' + labels.start; remember(); cancelAnimationFrame(raf); offOn(); offOff(); document.removeEventListener('keydown', onKey); }, resume: () => undefined, follow: (beat) => { demoGet = beat; } };
}
