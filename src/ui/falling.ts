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
const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const nameOf = (midi: number, solfege: boolean) => { const n = NAMES[((midi % 12) + 12) % 12]; return solfege ? n.replace(/^[A-G]/, (l) => SOLFEGE[l]) : n; };

// ---- real staff placement (same rules as core/engrave.ts + ui/staff.ts), reused here so the
// falling notes sit on a true treble-clef staff instead of floating blocks.
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const STEP_OF_PC_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const STEP_OF_PC_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F
/** Diatonic spelling of a pitch for the key (letter index, octave, accidental), same rule as staff.ts. */
function spell(midi: number, fifths: number): { step: number; octave: number; acc: -1 | 0 | 1 } {
  const pc = midi % 12;
  const keyAcc = new Map<number, number>();
  if (fifths > 0) for (let i = 0; i < fifths; i++) keyAcc.set(SHARP_ORDER[i % 7], 1);
  if (fifths < 0) for (let i = 0; i < -fifths; i++) keyAcc.set(FLAT_ORDER[i % 7], -1);
  const finish = (letter: number, a: number) => ({ step: letter, octave: Math.floor((midi - a - LETTER_PC[letter]) / 12) - 1, acc: a as -1 | 0 | 1 });
  for (const [letter, a] of keyAcc) if ((LETTER_PC[letter] + a + 12) % 12 === pc) return finish(letter, a);
  const natural = LETTER_PC.indexOf(pc);
  if (natural >= 0 && !keyAcc.has(natural)) return finish(natural, 0);
  const step = (fifths < 0 ? STEP_OF_PC_FLAT : STEP_OF_PC_SHARP)[pc];
  const d = (pc - LETTER_PC[step] + 12) % 12;
  return finish(step, d === 1 ? 1 : d === 11 ? -1 : 0);
}
const diatonic = (s: { step: number; octave: number }) => s.octave * 7 + s.step;
/** Position in staff half-spaces above the bottom line (0 = bottom line E4), treble clef. */
const posTreble = (d: number) => d - (4 * 7 + 2);

interface Group { start: number; notes: { n: Note; hit: boolean }[] }

export interface FallingHandle { el: HTMLElement; stop: () => void; resume: () => void; follow: (beat: () => number | null) => void }

/** Progress survives switching views: it is keyed by piece id and kept in memory for the session. */
const SAVED = new Map<string, { gi: number; pos: number; hits: number; mistakes: number; hand: 'both' | 1 | 2; speed: number }>();

export function openFalling(piece: Piece, inputs: Inputs, labels: { back: string; start: string; both: string; right: string; left: string; again: string; done: string; wait: string }, opts: { embedded?: boolean; onClose?: () => void; hand?: 'both' | 1 | 2; onHand?: (h: 'both' | 1 | 2) => void; solfege?: boolean } = {}): FallingHandle {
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
    const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#f7fafc'); bg.addColorStop(1, '#dce9f7'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    if (opts.embedded) { c.fillStyle = 'rgba(0,0,0,.02)'; whites.forEach((m, i) => { if (i % 2) c.fillRect(i * kw, 0, kw, hitY); }); }

    // ---- real treble-clef staff, drawn across the lane: 5 lines, sized to fit comfortably above the hit zone
    const fifths = piece.keyFifths ?? 0;
    const sp = Math.max(9, Math.min(16, hitY / 24)); // staff-space size in px, scaled to the view
    const staffBottom = hitY - sp * 2.4; // bottom line y
    const staffTop = staffBottom - sp * 4;
    const midY = staffBottom - sp * 2; // middle line, used so ledger stems/beams would reach it
    void midY;
    c.strokeStyle = '#2a2a33'; c.lineWidth = Math.max(1, sp / 11);
    for (let l = 0; l < 5; l++) { c.beginPath(); c.moveTo(0, staffBottom - l * sp); c.lineTo(W, staffBottom - l * sp); c.stroke(); }
    // treble (G) clef, repeated along the lane so it stays visible as the staff scrolls
    c.fillStyle = '#2a2a33'; c.font = `${sp * 4.4}px Bravura, serif`; c.textAlign = 'left';
    c.fillText('\u{1D11E}', sp * 0.6, staffBottom - sp * 0.9);
    const pxPerBeat = hitY / 5.5;
    const p = demoPos ?? pos;
    const waiting = demoPos != null ? false : !!g && running === false ? false : !!g && pos >= g.start - 1e-6;
    const sounding = new Set<number>();
    if (demoPos != null) for (const n of piece.notes) if ((hand === 'both' || n.staff === hand) && n.start <= demoPos && n.start + n.dur > demoPos) sounding.add(n.midi);
    const firstIdx = demoPos != null ? Math.max(0, groups.findIndex((x) => x.start >= demoPos!) - 6) : Math.max(0, gi - 6);
    const headW = sp * 1.15;
    for (const grp of groups.slice(firstIdx)) {
      const gx = hitY - (grp.start - p) * pxPerBeat; // reuse previous geometry (x-axis is vertical time, as before)
      if (gx < -400) break;
      for (const x of grp.notes) {
        const n = x.n, y0 = hitY - (n.start + n.dur - p) * pxPerBeat;
        if (gx < 0 && y0 < 0) continue;
        if (y0 > H) continue;
        const nx = xOf(n.midi), nw = wOf(n.midi);
        void nw;
        const hot = grp === g && waiting && !x.hit;
        let color = x.hit || (demoPos != null && n.start + n.dur <= demoPos) ? '#2fbf71' : n.staff === 1 ? '#FF9A1F' : '#4C5BD4';
        if (hot) color = (Math.floor(performance.now() / 250) % 2) ? '#ffd166' : color;
        // vertical position of the note on the staff; horizontal position (nx-ish) still tracks the keyboard
        // lane below, but the note itself is drawn at its real pitch height, same rule as the score view.
        const s = spell(n.midi, fifths), d = diatonic(s), pos2 = posTreble(d);
        const noteY = staffBottom - pos2 * (sp / 2);
        const noteX = nx + (wOf(n.midi)) / 2;
        const top = Math.max(-5, y0), hh = Math.max(8, Math.min(gx, hitY) - top - 2);
        // soft colour halo behind the note (hand cue), not covering the glyph itself
        c.save(); c.globalAlpha = x.hit ? 0.18 : 0.14; c.fillStyle = color; c.beginPath(); c.arc(noteX, noteY, sp * 1.3, 0, Math.PI * 2); c.fill(); c.restore();
        // ledger lines above/below the staff for this note, at its own x position
        c.strokeStyle = '#2a2a33'; c.lineWidth = Math.max(1, sp / 9);
        for (let ly = staffBottom + sp; ly <= noteY + 0.1; ly += sp) { c.beginPath(); c.moveTo(noteX - headW * 0.8, ly); c.lineTo(noteX + headW * 0.8, ly); c.stroke(); }
        for (let ly = staffTop - sp; ly >= noteY - 0.1; ly -= sp) { c.beginPath(); c.moveTo(noteX - headW * 0.8, ly); c.lineTo(noteX + headW * 0.8, ly); c.stroke(); }
        // real notehead glyph (whole/half/quarter) instead of a block, coloured by hit state / hand
        const glyphCp = n.dur >= 4 ? 0xe0a2 : n.dur >= 2 ? 0xe0a3 : 0xe0a4; // whole / half / black (Bravura/SMuFL)
        c.fillStyle = hot && !(Math.floor(performance.now() / 250) % 2) ? '#2a2a33' : color;
        c.font = `${sp * 4}px Bravura, serif`; c.textAlign = 'center';
        c.save(); if (!x.hit) { c.shadowColor = color; c.shadowBlur = hot ? 14 : 6; } c.fillText(String.fromCodePoint(glyphCp), noteX, noteY); c.restore();
        // augmentation dot for dotted values
        if ([0.75, 1.5, 3].some((v) => Math.abs(n.dur - v) < 1e-6)) { c.fillStyle = color; c.beginPath(); c.arc(noteX + headW * 0.9, noteY - (pos2 % 2 === 0 ? sp * 0.25 : 0), sp * 0.16, 0, Math.PI * 2); c.fill(); }
        // note name centred under the notehead, small and neutral, never under the stem/flag side
        if (hh > 10 || true) {
          const label = nameOf(n.midi, opts.solfege === true);
          c.font = `600 ${Math.max(11, sp * 0.95)}px system-ui, sans-serif`;
          c.textAlign = 'center'; c.lineJoin = 'round';
          c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.strokeText(label, noteX, noteY + sp * 2.35);
          c.fillStyle = '#4a4a55'; c.fillText(label, noteX, noteY + sp * 2.35);
        }
        c.textAlign = 'left';
      }
    }
    // hit line and keyboard
    c.save(); c.shadowColor = '#FF9A1F'; c.shadowBlur = 10; c.fillStyle = '#FF9A1F'; c.fillRect(0, hitY - 2, W, 3); c.restore();
    const need = new Set(g ? g.notes.filter((x) => !x.hit).map((x) => x.n.midi) : []);
    if (kbH) for (const m of whites) { c.fillStyle = down.has(m) || sounding.has(m) ? '#2fbf71' : need.has(m) && waiting ? '#ffd166' : '#fffdf7'; c.fillRect(xOf(m) + 0.5, hitY, kw - 1, kbH); }
    if (kbH) for (let m = lo; m <= hi; m++) if (isBlack(m)) {
      c.fillStyle = down.has(m) || sounding.has(m) ? '#2fbf71' : need.has(m) && waiting ? '#d4a017' : '#1d1414';
      c.fillRect(xOf(m), hitY, wOf(m), kbH * 0.62);
    }
    for (const [m, t0] of wrongKeys) { const a = 1 - (performance.now() - t0) / 500; if (a <= 0) wrongKeys.delete(m); else { c.fillStyle = `rgba(229,72,77,${a})`; c.fillRect(xOf(m), hitY, wOf(m), isBlack(m) ? kbH * 0.62 : kbH); } }
    if (performance.now() - flashWrong < 250) { c.fillStyle = 'rgba(229,72,77,.12)'; c.fillRect(0, 0, W, hitY); }
    const acc = hits + mistakes ? Math.round((hits / (hits + mistakes)) * 100) : 100;
    info.textContent = demoPos != null ? '🔊' : finished ? `${labels.done} · ${acc}% · ${mistakes} ✗` : g && waiting && running ? `⏳ ${labels.wait}` : `${hits}/${total} · ${acc}%`;
  };
  return { el: box, stop: () => { running = false; startBtn.textContent = '▶ ' + labels.start; remember(); cancelAnimationFrame(raf); offOn(); offOff(); document.removeEventListener('keydown', onKey); }, resume: () => undefined, follow: (beat) => { demoGet = beat; } };
}
