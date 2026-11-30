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

export function openFalling(piece: Piece, inputs: Inputs, labels: { back: string; start: string; both: string; right: string; left: string; again: string; done: string; wait: string }) {
  const warp = makeWarp(piece.tempoMap);
  let hand: 'both' | 1 | 2 = 'both';
  let speed = 1; // multiplier of the written tempo
  let groups: Group[] = [];
  let gi = 0, pos = -2, running = false, mistakes = 0, hits = 0, total = 0, flashWrong = 0, finished = false;
  const down = new Set<number>();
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
  build();
  const lo = Math.max(21, Math.min(...piece.notes.map((n) => n.midi)) - 2), hi = Math.min(108, Math.max(...piece.notes.map((n) => n.midi)) + 2);
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);

  const canvas = h('canvas', {}) as HTMLCanvasElement;
  const info = h('span', { class: 'dim' }, '');
  const startBtn = h('button', { class: 'primary', onclick: () => toggle() }, '▶ ' + labels.start);
  const speedLbl = h('span', {}, '100%');
  const speedIn = h('input', { type: 'range', min: '30', max: '150', value: '100', oninput: () => { speed = +(speedIn as HTMLInputElement).value / 100; speedLbl.textContent = Math.round(speed * 100) + '%'; } });
  const pill = (txt: string, val: 'both' | 1 | 2) => h('button', { class: 'pill' + (val === hand ? ' on' : ''), onclick: () => { hand = val; build(); pills.forEach((p, i) => p.classList.toggle('on', [ 'both', 1, 2 ][i] === hand)); } }, txt);
  const pills = [pill(labels.both, 'both'), pill(labels.right, 1), pill(labels.left, 2)];
  const againBtn = h('button', { class: 'ghost', onclick: () => { build(); startBtn.textContent = '▶ ' + labels.start; } }, '↺ ' + labels.again);
  const shut = () => { cancelAnimationFrame(raf); offOn(); offOff(); document.removeEventListener('keydown', onKey); box.remove(); };
  const box = h('div', { class: 'pdfreader fallingview' },
    h('div', { class: 'pdfbar' }, h('b', {}, '▼ ' + piece.title), info,
      h('span', { class: 'row' }, ...pills, h('label', {}, speedLbl, speedIn), againBtn, startBtn, h('button', { class: 'ghost', onclick: shut }, '✕ ' + labels.back))),
    canvas);
  document.body.append(box);

  const toggle = () => { if (finished) { build(); } running = !running; startBtn.textContent = running ? '⏸' : '▶ ' + labels.start; };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); else if (e.key === ' ') { e.preventDefault(); toggle(); } };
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
    if (running && !finished) {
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
    const kbH = Math.min(150, H * 0.22), hitY = H - kbH;
    const kw = W / whites.length;
    const xOf = (m: number) => {
      if (!isBlack(m)) return whites.indexOf(m) * kw;
      return (whites.indexOf(m - 1) + 1) * kw - kw * 0.3;
    };
    const wOf = (m: number) => (isBlack(m) ? kw * 0.6 : kw);
    c.fillStyle = '#2b2020'; c.fillRect(0, 0, W, H);
    // octave guide lines
    c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 1;
    for (const m of whites) if (m % 12 === 0) { c.beginPath(); c.moveTo(xOf(m), 0); c.lineTo(xOf(m), hitY); c.stroke(); }
    const pxPerBeat = hitY / 5.5;
    const waiting = !!g && running === false ? false : !!g && pos >= g.start - 1e-6;
    for (const grp of groups.slice(Math.max(0, gi - 6))) {
      const y1 = hitY - (grp.start - pos) * pxPerBeat;
      if (y1 < -400) break;
      for (const x of grp.notes) {
        const n = x.n, y0 = hitY - (n.start + n.dur - pos) * pxPerBeat;
        if (y1 < 0 && y0 < 0) continue;
        if (y0 > H) continue;
        const nx = xOf(n.midi), nw = wOf(n.midi);
        const hot = grp === g && waiting && !x.hit;
        c.fillStyle = x.hit ? '#2fbf71' : n.staff === 1 ? '#ff6b57' : '#20b2aa';
        if (hot) c.fillStyle = (Math.floor(performance.now() / 250) % 2) ? '#ffd166' : c.fillStyle;
        const top = Math.max(-5, y0), hh = Math.max(8, Math.min(y1, hitY) - top - 2);
        c.beginPath(); c.roundRect(nx + 1, top, nw - 2, hh, 5); c.fill();
        if (hh > 16) { c.fillStyle = 'rgba(0,0,0,.55)'; c.font = `700 ${Math.min(13, nw * 0.7)}px system-ui`; c.textAlign = 'center'; c.fillText(NAMES[n.midi % 12], nx + nw / 2, Math.min(y1, hitY) - 6); }
      }
    }
    // hit line and keyboard
    c.fillStyle = '#ffd166'; c.fillRect(0, hitY - 2, W, 2);
    const need = new Set(g ? g.notes.filter((x) => !x.hit).map((x) => x.n.midi) : []);
    for (const m of whites) { c.fillStyle = down.has(m) ? '#2fbf71' : need.has(m) && waiting ? '#ffd166' : '#fffdf7'; c.fillRect(xOf(m) + 0.5, hitY, kw - 1, kbH); }
    for (let m = lo; m <= hi; m++) if (isBlack(m)) {
      c.fillStyle = down.has(m) ? '#2fbf71' : need.has(m) && waiting ? '#d4a017' : '#1d1414';
      c.fillRect(xOf(m), hitY, wOf(m), kbH * 0.62);
    }
    for (const [m, t0] of wrongKeys) { const a = 1 - (performance.now() - t0) / 500; if (a <= 0) wrongKeys.delete(m); else { c.fillStyle = `rgba(229,72,77,${a})`; c.fillRect(xOf(m), hitY, wOf(m), isBlack(m) ? kbH * 0.62 : kbH); } }
    if (performance.now() - flashWrong < 250) { c.fillStyle = 'rgba(229,72,77,.12)'; c.fillRect(0, 0, W, hitY); }
    const acc = hits + mistakes ? Math.round((hits / (hits + mistakes)) * 100) : 100;
    info.textContent = finished ? `${labels.done} · ${acc}% · ${mistakes} ✗` : g && waiting && running ? `⏳ ${labels.wait}` : `${hits}/${total} · ${acc}%`;
  };
}
