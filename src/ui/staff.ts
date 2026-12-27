import { stemUp, stemTip, beamLine, beamBeatLength, displacedHeads } from '../core/engrave';
import type { Piece, Note } from '../core/types';
import { dueNoteIds } from '../core/due';
import type { NoteResult, NoteStatus } from '../core/evaluator';

// Conventional engraving glyphs come from Bravura (SMuFL), bundled under the SIL OFL.
const G = {
  gClef: 0xe050, fClef: 0xe062, sharp: 0xe262, flat: 0xe260, natural: 0xe261,
  black: 0xe0a4, half: 0xe0a3, whole: 0xe0a2, ped: 0xe650, pedUp: 0xe655,
  dynP: 0xe520, dynM: 0xe521, dynF: 0xe522, dynR: 0xe523, dynS: 0xe524, dynZ: 0xe525,
  fermA: 0xe4c0, fermB: 0xe4c1, accA: 0xe4a0, accB: 0xe4a1, stacA: 0xe4a2, stacB: 0xe4a3, stac2A: 0xe4a6, stac2B: 0xe4a7, tenA: 0xe4a4, tenB: 0xe4a5, marA: 0xe4ac, marB: 0xe4ad,
  trill: 0xe566, mord: 0xe56d, mordInv: 0xe56c, turn: 0xe567, turnInv: 0xe568,
  flag8Up: 0xe240, flag8Dn: 0xe241, flag16Up: 0xe242, flag16Dn: 0xe243, ts0: 0xe080,
} as const;
const glyph = (cp: number) => String.fromCodePoint(cp);
const DYN_GLYPH: Record<string, number> = { p: G.dynP, m: G.dynM, f: G.dynF, r: G.dynR, s: G.dynS, z: G.dynZ };
/** "mf" -> glyph string; returns null for anything that is not made of p m f r s z */
const dynString = (t: string) => (/^[pmfrsz]+$/.test(t) ? Array.from(t).map((ch) => glyph(DYN_GLYPH[ch])).join('') : null);

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const STEP_OF_PC_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const STEP_OF_PC_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F
// key-signature positions in half-spaces above the bottom line
const KS_SHARP_TREBLE = [8, 5, 9, 6, 3, 7, 4];
const KS_FLAT_TREBLE = [4, 7, 3, 6, 2, 5, 1];
const KS_SHARP_BASS = [6, 3, 7, 4, 1, 5, 2];
const KS_FLAT_BASS = [2, 5, 1, 4, 0, 3, -1];

export interface Glyph { x: number; y: number; w: number; note: Note }
export interface StaffOpts {
  width: number;
  /** staff-space size in px (bigger = larger score) */
  sp?: number;
  /** override of measures per row */
  measuresPerRow?: number;
  /** first row and number of rows to draw (a scrolling window over the piece) */
  rowStart?: number;
  rowCount?: number;
  /** virtual scrolling: draw only the band [viewTop, viewTop+viewH) of the full score */
  viewTop?: number;
  viewH?: number;
  highlight?: { startBeat: number; endBeat: number } | null;
  results?: Map<number, NoteStatus>;
  expectedNow?: Set<number>;
  showNames?: boolean;
  hand?: 1 | 2 | 'both';
  playhead?: number | null;
  showPedal?: boolean;
  /** children's mode: colour each note by its letter */
  colorNotes?: boolean;
  /** note-name style: letters (C D E) or solfège (Do Ré Mi) */
  solfege?: boolean;
}
export interface Layout {
  height: number;
  totalHeight: number;
  rowH: number;
  headerH: number;
  perRow: number;
  rowsTotal: number;
  rowStart: number;
  rowCount: number;
  measureRects: { index: number; x: number; y: number; w: number; h: number }[];
  glyphs: Glyph[];
}

const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const KID_COLORS = ['#ff6b57', '#ffb020', '#2fbf71', '#20b2aa', '#4d8dff', '#8b6bff', '#ff6fa8'];
export const STATUS_COLOR: Record<NoteStatus, string> = {
  perfect: '#2fbf71', good: '#7ccf8b', early: '#f5a524', late: '#f5a524', missed: '#e5484d', wrong: '#e5484d',
};

/** Diatonic spelling of a pitch for the key (letter index, octave, accidental). */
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
const posTreble = (d: number) => d - (4 * 7 + 2); // bottom line E4
const posBass = (d: number) => d - (2 * 7 + 4); // bottom line G2
const NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const NAMES_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

/** distinct onsets of each measure, relative to the measure start (cached per piece) */
const onsetCache = new WeakMap<Piece, number[][]>();
function onsetsOf(piece: Piece): number[][] {
  let r = onsetCache.get(piece);
  if (r) return r;
  r = piece.measures.map(() => [] as number[]);
  const seen = r.map(() => new Set<string>());
  for (const n of piece.notes) {
    const mi = Math.min(piece.measures.length - 1, Math.max(0, n.measure));
    const rel = Math.max(0, n.start - piece.measures[mi].start);
    const key = rel.toFixed(4);
    if (!seen[mi].has(key)) { seen[mi].add(key); r[mi].push(rel); }
  }
  r.forEach((a) => a.sort((x, y) => x - y));
  onsetCache.set(piece, r);
  return r;
}
/** Measures per row: as many as fit, but fewer when a bar is crowded (at least ~1.7 staff spaces per distinct onset). */
export function perRowFor(width: number, sp: number, piece?: Piece): number {
  const usable = width - 8 * sp;
  let per = Math.max(1, Math.min(6, Math.floor(usable / (15 * sp))));
  if (piece) {
    const dens = Math.max(1, ...onsetsOf(piece).map((a) => a.length));
    per = Math.max(1, Math.min(per, Math.floor(usable / (dens * 2.8 * sp + sp * 2))));
  }
  return per;
}
export const rowCountOf = (piece: Piece, width: number, sp = 9.5, per?: number) => Math.ceil(piece.measures.length / (per ?? perRowFor(width, sp, piece)));

export function renderStaff(canvas: HTMLCanvasElement, piece: Piece, o: StaffOpts): Layout {
  const dpr = window.devicePixelRatio || 1;
  const sp = o.sp ?? 9.5;
  const per = o.measuresPerRow ?? perRowFor(o.width, sp, piece);
  const rowsTotal = Math.ceil(piece.measures.length / per);
  const rowH = sp * 20;
  const headerH = sp * 3.6;
  const total = Math.ceil(headerH + rowsTotal * rowH + sp);
  const viewTop = o.viewTop ?? 0;
  const H = Math.min(total, Math.ceil(o.viewH ?? total));
  let rowStart = Math.max(0, Math.min(rowsTotal - 1, Math.floor((viewTop - headerH) / rowH)));
  let rowCount = Math.max(1, Math.min(rowsTotal - rowStart, Math.ceil((viewTop + H - headerH) / rowH) - rowStart + 1));
  if (o.rowStart != null) { rowStart = Math.max(0, Math.min(o.rowStart, rowsTotal - 1)); rowCount = Math.max(1, Math.min(o.rowCount ?? rowsTotal, rowsTotal - rowStart)); }
  canvas.width = Math.floor(o.width * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = o.width + 'px';
  canvas.style.height = H + 'px';
  const c = canvas.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, -viewTop * dpr);
  c.clearRect(0, viewTop, o.width, H);
  const css = getComputedStyle(canvas);
  const ink = css.getPropertyValue('--ink').trim() || '#1e1b2e';
  const dim = css.getPropertyValue('--dim').trim() || '#8a8798';
  const accent = css.getPropertyValue('--accent').trim() || '#6a55ff';
  const paper = css.getPropertyValue('--paper').trim() || '#f6f3ea';
  const fifths = piece.keyFifths;
  const names = fifths < 0 ? NAMES_FLAT : NAMES_SHARP;
  // only the notes due now, not every note sharing an expected pitch
  const due = dueNoteIds(piece, o.expectedNow, o.highlight, o.playhead, o.results);
  const layout: Layout = { height: H, totalHeight: total, rowH, headerH, perRow: per, rowsTotal, rowStart, rowCount, measureRects: [], glyphs: [] };
  const bravura = (px: number) => `${px}px Bravura`;
  const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y); c.textAlign = 'left';
  };

  // ---- title block
  text(piece.title, o.width / 2, sp * 1.75, `600 ${sp * 1.7}px Georgia, 'Times New Roman', serif`, ink, 'center');
  if (piece.composer) text(piece.composer, o.width - sp, sp * 3.0, `italic ${sp * 1.05}px Georgia, serif`, dim, 'right');
  text(`${piece.timeSig[0]}/${piece.timeSig[1]}  ♩ = ${piece.bpm}`, sp, sp * 3.0, `${sp * 1.0}px system-ui, sans-serif`, dim);

  // ---- determine clefs: treble or bass based on notes in this piece
  let hasTrebleNotes = false, hasBassBotes = false;
  for (const n of piece.notes) {
    const octave = Math.floor(n.midi / 12) - 1;
    if (n.staff === 1 && octave >= 4) hasTrebleNotes = true;
    if (n.staff === 2 && octave <= 4) hasBassBotes = true;
  }
  const showTreble = hasTrebleNotes || !hasBassBotes;
  const showBass = hasBassBotes;

  // ---- layout metrics shared by all rows
  const padX = sp * 0.8;
  const clefW = sp * 3.3;
  const ksW = Math.abs(fifths) * sp * 1.15 + (fifths ? sp * 0.6 : 0);
  const tsW = sp * 2.6;
  const leftOf = (row: number) => padX + clefW + ksW + (row === 0 ? tsW : sp * 0.6);

  for (let r = rowStart; r < rowStart + rowCount; r++) {
    const top = headerH + r * rowH + sp * 3.2; // treble top line y
    const trebleBottom = top + sp * 4;
    const bassTop = trebleBottom + sp * 4.6;
    const bassBottom = bassTop + sp * 4;
    const left = leftOf(r);
    const right = o.width - padX;
    const mw = (right - left) / per;

    // staff lines + system bar
    c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 11);
    for (let l = 0; l < 5; l++) {
      c.beginPath(); c.moveTo(padX, top + l * sp); c.lineTo(right, top + l * sp); c.stroke();
      c.beginPath(); c.moveTo(padX, bassTop + l * sp); c.lineTo(right, bassTop + l * sp); c.stroke();
    }
    c.beginPath(); c.moveTo(padX, top); c.lineTo(padX, bassBottom); c.stroke();
    // brace
    c.lineWidth = sp * 0.22;
    c.beginPath(); c.moveTo(padX - sp * 0.4, top); c.lineTo(padX - sp * 0.4, bassBottom); c.stroke();
    c.lineWidth = Math.max(1, sp / 11);

    // clefs: G clef sits on the 2nd line, F clef on the 4th line
    if (showTreble) text(glyph(G.gClef), padX + sp * 0.5, trebleBottom - sp, bravura(sp * 4), ink);
    if (showBass) text(glyph(G.fClef), padX + sp * 0.5, bassTop + sp, bravura(sp * 4), ink);

    // key signature
    if (fifths !== 0) {
      const sharp = fifths > 0;
      const cnt = Math.min(7, Math.abs(fifths));
      for (let i = 0; i < cnt; i++) {
        const x = padX + clefW + i * sp * 1.15;
        const pt = (sharp ? KS_SHARP_TREBLE : KS_FLAT_TREBLE)[i];
        const pb = (sharp ? KS_SHARP_BASS : KS_FLAT_BASS)[i];
        text(glyph(sharp ? G.sharp : G.flat), x, trebleBottom - pt * (sp / 2), bravura(sp * 4), ink);
        text(glyph(sharp ? G.sharp : G.flat), x, bassBottom - pb * (sp / 2), bravura(sp * 4), ink);
      }
    }
    // time signature on the first row
    if (r === 0) {
      const tx = padX + clefW + ksW + sp * 0.3;
      const digits = (n: number, base: number) => String(n).split('').forEach((d, i) => text(glyph(G.ts0 + +d), tx + i * sp * 1.7, base, bravura(sp * 4), ink));
      digits(piece.timeSig[0], top + sp * 2); digits(piece.timeSig[1], top + sp * 4);
      digits(piece.timeSig[0], bassTop + sp * 2); digits(piece.timeSig[1], bassTop + sp * 4);
    }

    const rowFirst = r * per, rowLast = Math.min(piece.measures.length - 1, rowFirst + per - 1);
    const rowStartBeat = piece.measures[rowFirst].start;
    const rowEndBeat = piece.measures[rowLast].start + piece.measures[rowLast].length;
    const xAtBeat = (beat: number) => {
      let mi = rowFirst;
      for (let k = rowFirst; k <= rowLast; k++) if (piece.measures[k].start <= beat + 1e-9) mi = k;
      const m = piece.measures[mi];
      const x0 = left + (mi - rowFirst) * mw;
      // half proportional to time, half to the order of onsets, so dense runs are not squeezed together
      const ons = onsetsOf(piece)[mi], rel = Math.min(m.length, Math.max(0, beat - m.start));
      let idx = 0; while (idx + 1 < ons.length && ons[idx + 1] <= rel + 1e-9) idx++;
      const nxt = idx + 1 < ons.length ? ons[idx + 1] : m.length;
      const rank = ons.length ? (idx + (nxt > ons[idx] ? Math.min(1, (rel - ons[idx]) / (nxt - ons[idx])) : 0)) / ons.length : 0;
      return x0 + sp * 0.8 + (0.5 * (rel / m.length) + 0.5 * rank) * (mw - sp * 1.8);
    };

    for (let k = 0; k < per; k++) {
      const mi = rowFirst + k;
      const m = piece.measures[mi];
      if (!m) break;
      const x0 = left + k * mw;
      layout.measureRects.push({ index: mi, x: x0, y: top - sp * 2.5 - viewTop, w: mw, h: bassBottom - top + sp * 5 });
      if (o.highlight && m.start < o.highlight.endBeat && m.start + m.length > o.highlight.startBeat) {
        const a = Math.max(m.start, o.highlight.startBeat), b = Math.min(m.start + m.length, o.highlight.endBeat);
        c.fillStyle = accent + '26';
        c.fillRect(x0 + ((a - m.start) / m.length) * mw, top - sp * 1.6, ((b - a) / m.length) * mw, bassBottom - top + sp * 3.2);
      }
      if (piece.suspect?.includes(mi)) { c.fillStyle = 'rgba(229,72,77,.10)'; c.fillRect(x0, top - sp * 1.6, mw, bassBottom - top + sp * 2.2); text(m.number + ' ⚠', x0 + sp * 0.2, top - sp * 0.7, `700 ${sp * 0.95}px system-ui, sans-serif`, '#e5484d'); }
      else text(m.number, x0 + sp * 0.2, top - sp * 0.7, `${sp * 0.95}px system-ui, sans-serif`, dim);
      c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 11);
      c.beginPath(); c.moveTo(x0 + mw, top); c.lineTo(x0 + mw, bassBottom); c.stroke();
      if (mi === piece.measures.length - 1) { c.lineWidth = sp * 0.3; c.beginPath(); c.moveTo(x0 + mw - sp * 0.3, top); c.lineTo(x0 + mw - sp * 0.3, bassBottom); c.stroke(); c.lineWidth = Math.max(1, sp / 11); }
    }

    // notes of this row (binary-searched by beat range)
    const engr: { n: Note; x: number; y: number; pos: number; color: string }[] = [];
    // chords with seconds: one head of each adjacent pair goes to the other side of the stem
    const dxOf = new Map<Note, number>();
    {
      const groups = new Map<string, Note[]>();
      for (const n of notesBetween(piece, rowStartBeat, rowEndBeat)) {
        if (o.hand && o.hand !== 'both' && n.staff !== o.hand) continue;
        const k = n.staff + ':' + n.start.toFixed(4);
        (groups.get(k) ?? groups.set(k, []).get(k)!).push(n);
      }
      groups.forEach((ns) => {
        if (ns.length < 2) return;
        const ps = ns.map((n) => { const d = diatonic(spell(n.midi, fifths)); return n.staff === 1 ? posTreble(d) : posBass(d); });
        const up = stemUp(ps);
        displacedHeads(ps, up).forEach((i) => dxOf.set(ns[i], (up ? 1 : -1) * sp * 1.12));
      });
    }
    for (const n of notesBetween(piece, rowStartBeat, rowEndBeat)) {
      if (o.hand && o.hand !== 'both' && n.staff !== o.hand) continue;
      const s = spell(n.midi, fifths);
      const d = diatonic(s);
      const treble = n.staff === 1;
      const pos = treble ? posTreble(d) : posBass(d);
      const base = treble ? trebleBottom : bassBottom;
      const y = base - pos * (sp / 2);
      const x0n = xAtBeat(n.start), dxn = dxOf.get(n) ?? 0, x = x0n + dxn;
      const st = o.results?.get(n.id);
      const color = st ? STATUS_COLOR[st] : due.has(n.id) ? accent : o.colorNotes ? KID_COLORS[s.step] : ink;
      const headW = sp * 1.18;
      // ledger lines
      c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 9);
      for (let ly = base + sp; ly <= y + 0.1; ly += sp) { c.beginPath(); c.moveTo(x - headW * 0.8, ly); c.lineTo(x + headW * 0.8, ly); c.stroke(); }
      for (let ly = base - 5 * sp; ly >= y - 0.1; ly -= sp) { c.beginPath(); c.moveTo(x - headW * 0.8, ly); c.lineTo(x + headW * 0.8, ly); c.stroke(); }
      // accidental (only when the key signature does not already say it)
      const kd = fifths > 0 ? SHARP_ORDER.slice(0, Math.min(7, fifths)) : fifths < 0 ? FLAT_ORDER.slice(0, Math.min(7, -fifths)) : [];
      const inKey = s.acc !== 0 && kd.includes(s.step) && (fifths > 0 ? s.acc === 1 : s.acc === -1);
      if (s.acc !== 0 && !inKey) text(glyph(s.acc === 1 ? G.sharp : G.flat), x - headW - sp * 0.75, y, bravura(sp * 4), color);
      else if (s.acc === 0 && kd.includes(s.step)) text(glyph(G.natural), x - headW - sp * 0.75, y, bravura(sp * 4), color);
      // head
      const head = n.dur >= 4 ? G.whole : n.dur >= 2 ? G.half : G.black;
      text(glyph(head), x - headW / 2, y, bravura(sp * 4), color);
      const up = pos < 4;
      engr.push({ n, x: x0n, y, pos, color });
      // augmentation dot
      if ([0.75, 1.5, 3].some((v) => Math.abs(n.dur - v) < 1e-6)) {
        c.fillStyle = color; c.beginPath(); c.arc(x + headW * 0.95, y - (pos % 2 === 0 ? sp * 0.25 : 0), sp * 0.16, 0, Math.PI * 2); c.fill();
      }
      // note name: large, with a halo, on the side opposite to the stem
      if (o.showNames) {
        let label = names[n.midi % 12];
        if (o.solfege) label = label.replace(/^[A-G]/, (l) => SOLFEGE[l]);
        const fy = up ? y + sp * 2.3 : y - sp * 1.5;
        c.font = `700 ${Math.max(13, sp * 1.15)}px system-ui, sans-serif`;
        c.textAlign = 'center'; c.lineJoin = 'round';
        c.strokeStyle = paper; c.lineWidth = 4; c.strokeText(label, x, fy);
        c.fillStyle = color; c.fillText(label, x, fy);
        c.textAlign = 'left';
      }
      layout.glyphs.push({ x, y, w: headW, note: n });
    }

    // sustain pedal marks under the bass staff
    if (o.showPedal !== false && piece.pedals?.length) {
      const py = bassBottom + sp * 4.0;
      for (const p of piece.pedals) {
        if (p.end <= rowStartBeat || p.start >= rowEndBeat) continue;
        const startsHere = p.start >= rowStartBeat - 1e-9;
        const endsHere = p.end <= rowEndBeat + 1e-9;
        const x1 = startsHere ? xAtBeat(p.start) : left;
        const x2 = endsHere ? xAtBeat(p.end) : right - sp * 0.5;
        c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 10);
        c.beginPath(); c.moveTo(x1 + (startsHere ? sp * 2.6 : 0), py); c.lineTo(x2, py);
        if (endsHere) c.lineTo(x2, py - sp * 0.7);
        c.stroke();
        if (startsHere) text(glyph(G.ped), x1, py + sp * 0.5, bravura(sp * 2.2), ink);
        else text('(Ped.)', x1, py - sp * 0.3, `italic ${sp * 0.95}px Georgia, serif`, dim);
        if (endsHere && !(piece.pedals ?? []).some((q) => Math.abs(q.start - p.end) < 1e-6) && x2 - x1 > sp * 4.5) text(glyph(G.pedUp), x2 - sp * 0.4, py + sp * 1.4, bravura(sp * 2), ink);
      }
    }

    // stems, flags and beams: notes are grouped into chords (shared stem) and eighth/sixteenth runs are joined by beams
    {
      const headW = sp * 1.18;
      const beatLen = beamBeatLength(piece.timeSig[0], piece.timeSig[1]);
      const lanes = new Map<string, typeof engr>();
      for (const e of engr) { const k = e.n.staff + ':' + ((e.n as { voice?: number }).voice ?? 1); (lanes.get(k) ?? lanes.set(k, []).get(k)!).push(e); }
      const voicesOf = (staff: number) => new Set(Array.from(lanes.keys()).filter((k) => k.startsWith(staff + ':')).map((k) => k.split(':')[1])).size;
      lanes.forEach((arr, key) => {
        const [stf, vc] = key.split(':').map(Number);
        const multi = voicesOf(stf) > 1;
        // chords = same start in the lane
        const chords: { items: typeof engr; start: number; dur: number; up: boolean; x: number; top: number; bot: number }[] = [];
        arr.sort((p1, p2) => p1.n.start - p2.n.start);
        for (const e of arr) {
          const last = chords[chords.length - 1];
          if (last && Math.abs(last.start - e.n.start) < 1e-6) last.items.push(e);
          else chords.push({ items: [e], start: e.n.start, dur: e.n.dur, up: true, x: e.x, top: 0, bot: 0 });
        }
        for (const ch of chords) {
          const ys = ch.items.map((e) => e.y);
          ch.top = Math.min(...ys); ch.bot = Math.max(...ys);
          ch.up = multi ? vc === 1 : stemUp(ch.items.map((e) => e.pos));
          ch.dur = Math.min(...ch.items.map((e) => e.n.dur));
        }
        const stemX = (ch: (typeof chords)[number]) => (ch.up ? ch.x + headW / 2 - sp * 0.06 : ch.x - headW / 2 + sp * 0.06);
        const colorOf = (ch: (typeof chords)[number]) => ch.items[0].color;
        const beamable = (ch: (typeof chords)[number]) => ch.dur <= 0.5 + 1e-6;
        const done = new Set<(typeof chords)[number]>();
        for (let i = 0; i < chords.length; i++) {
          const first = chords[i];
          if (done.has(first)) continue;
          // collect a beam group: consecutive, touching, same beat group
          const grp = [first];
          if (beamable(first)) {
            while (i + grp.length < chords.length) {
              const prev = grp[grp.length - 1], nx = chords[i + grp.length];
              if (!beamable(nx) || Math.abs(nx.start - (prev.start + prev.dur)) > 1e-6) break;
              if (Math.floor((nx.start + 1e-6) / beatLen) !== Math.floor((first.start + 1e-6) / beatLen)) break;
              grp.push(nx);
            }
          }
          grp.forEach((g) => done.add(g));
          if (grp.length === 1) {
            const ch = first, sx = stemX(ch);
            const midY = (stf === 1 ? trebleBottom : bassBottom) - 2 * sp;
            const from = ch.up ? ch.bot : ch.top, tip = stemTip(ch.up ? ch.top : ch.bot, ch.up, sp, midY);
            if (ch.dur < 4) {
              c.strokeStyle = colorOf(ch); c.lineWidth = Math.max(1, sp / 8);
              c.beginPath(); c.moveTo(sx, from); c.lineTo(sx, tip); c.stroke();
              const flags = ch.dur <= 0.25 + 1e-6 ? 2 : ch.dur <= 0.5 + 1e-6 ? 1 : 0;
              if (flags === 1) text(glyph(ch.up ? G.flag8Up : G.flag8Dn), sx - sp * 0.06, tip, bravura(sp * 4), colorOf(ch));
              if (flags === 2) text(glyph(ch.up ? G.flag16Up : G.flag16Dn), sx - sp * 0.06, tip, bravura(sp * 4), colorOf(ch));
            }
            continue;
          }
          // beamed group: one direction for all stems (majority), beam slanted between the outer stems
          const allPos = grp.flatMap((g) => g.items.map((e) => e.pos));
          const up = multi ? vc === 1 : stemUp(allPos);
          const dir = up ? -1 : 1;
          const xs = grp.map((g) => (up ? g.x + headW / 2 - sp * 0.06 : g.x - headW / 2 + sp * 0.06));
          const ext = grp.map((g) => (up ? g.top : g.bot));
          const midY = (stf === 1 ? trebleBottom : bassBottom) - 2 * sp;
          const bl = beamLine(xs, ext, up, sp, midY);
          const slope = bl.slope, b0 = bl.b0;
          const lineY = (x: number) => b0 + slope * (x - xs[0]);
          const bw = sp * 0.5, col = colorOf(grp[0]);
          c.strokeStyle = col; c.lineWidth = Math.max(1, sp / 8);
          grp.forEach((g, k) => {
            const from = up ? g.bot : g.top;
            c.beginPath(); c.moveTo(xs[k], from); c.lineTo(xs[k], lineY(xs[k])); c.stroke();
          });
          const bar = (xa: number, xb: number, off: number) => {
            c.fillStyle = col; c.beginPath();
            const ya = lineY(xa) - dir * off, yb = lineY(xb) - dir * off;
            c.moveTo(xa, ya); c.lineTo(xb, yb); c.lineTo(xb, yb - dir * -bw); c.lineTo(xa, ya - dir * -bw); c.closePath(); c.fill();
          };
          bar(xs[0] - sp * 0.04, xs[xs.length - 1] + sp * 0.04, 0);
          // second beam for sixteenths: between neighbouring sixteenths, a short stub for a lone one
          const six = grp.map((g) => g.dur <= 0.25 + 1e-6);
          for (let k = 0; k < grp.length; k++) {
            if (!six[k]) continue;
            if (k + 1 < grp.length && six[k + 1]) bar(xs[k], xs[k + 1], bw * 1.6);
            else if (!(k > 0 && six[k - 1])) { const dx = k + 1 < grp.length ? sp * 1.1 : -sp * 1.1; bar(Math.min(xs[k], xs[k] + dx), Math.max(xs[k], xs[k] + dx), bw * 1.6); }
          }
        }
      });
    }

    // printed directions: dynamics and hairpins between the staves, words above the treble staff
    for (const mk of piece.marks ?? []) {
      if (mk.kind === 'wedge') {
        const e = mk.end ?? mk.beat;
        if (e <= rowStartBeat || mk.beat >= rowEndBeat) continue;
        const x1 = mk.beat >= rowStartBeat - 1e-9 ? xAtBeat(mk.beat) : left;
        const x2 = e <= rowEndBeat + 1e-9 ? xAtBeat(e) : right - sp * 0.5;
        const ym = trebleBottom + sp * 2.3, hh = sp * 0.55;
        c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 10);
        c.beginPath();
        if (mk.cres) { c.moveTo(x2, ym - hh); c.lineTo(x1, ym); c.lineTo(x2, ym + hh); }
        else { c.moveTo(x1, ym - hh); c.lineTo(x2, ym); c.lineTo(x1, ym + hh); }
        c.stroke();
        continue;
      }
      if (mk.beat < rowStartBeat - 1e-9 || mk.beat >= rowEndBeat - 1e-9) continue;
      const x = xAtBeat(mk.beat);
      if (mk.kind === 'dyn') {
        const ds = dynString(mk.text ?? '');
        if (ds) text(ds, x, trebleBottom + sp * 3.2, bravura(sp * 2.2), ink);
        else text(mk.text ?? '', x, trebleBottom + sp * 3.0, `italic 600 ${sp * 1.1}px Georgia, serif`, ink);
      } else {
        text(mk.text ?? '', x, top - sp * 1.9, `italic ${sp * 1.05}px Georgia, serif`, ink);
      }
    }
    // articulations and ornaments: above the treble staff, below the bass staff (one set per chord)
    {
      const seen = new Set<string>();
      for (const n of notesBetween(piece, rowStartBeat, rowEndBeat)) {
        if (!n.art?.length && !n.trill && !n.mord && !n.turn) continue;
        const key = n.staff + ':' + n.start.toFixed(3);
        if (seen.has(key)) continue;
        seen.add(key);
        const x = xAtBeat(n.start) + sp * 0.6;
        const up = n.staff === 1;
        const base = up ? top - sp * 0.6 : bassBottom + sp * 2.2;
        const g1 = (a: number, b: number) => glyph(up ? a : b);
        let y = base;
        const put = (cp: number) => { text(glyph(cp), x, y, bravura(sp * 2), ink, 'center'); y += up ? -sp * 1.1 : sp * 1.1; };
        for (const a of n.art ?? []) {
          if (a === 'accent') put(up ? G.accA : G.accB);
          else if (a === 'stac') put(up ? G.stacA : G.stacB);
          else if (a === 'stacc2') put(up ? G.stac2A : G.stac2B);
          else if (a === 'tenuto') put(up ? G.tenA : G.tenB);
          else if (a === 'marcato') put(up ? G.marA : G.marB);
          else if (a === 'fermata') put(up ? G.fermA : G.fermB);
        }
        void g1;
        if (n.trill) {
          put(G.trill);
          if (n.dur >= 2) {
            const x2 = Math.min(right - sp * 0.4, xAtBeat(n.start + n.dur));
            c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 12);
            c.beginPath();
            const wy = y + (up ? sp * 1.9 : -sp * 1.9);
            c.moveTo(x + sp * 0.9, wy);
            for (let wx = x + sp * 0.9, k = 0; wx < x2; wx += sp * 0.35, k++) c.lineTo(wx + sp * 0.35, wy + (k % 2 ? sp * 0.18 : -sp * 0.18));
            c.stroke();
          }
        }
        if (n.mord) put(n.mord === 1 ? G.mordInv : G.mord);
        if (n.turn) put(n.inv ? G.turnInv : G.turn);
      }
    }

    // playhead
    if (o.playhead != null && o.playhead >= rowStartBeat && o.playhead < rowEndBeat) {
      const px = xAtBeat(o.playhead);
      c.strokeStyle = accent; c.lineWidth = 2;
      c.beginPath(); c.moveTo(px, top - sp * 1.2); c.lineTo(px, bassBottom + sp * 1.2); c.stroke();
    }
  }
  return layout;
}

/** Notes whose start lies in [a, b), using binary search (notes are sorted by start). */
function notesBetween(piece: Piece, a: number, b: number): Note[] {
  const ns = piece.notes;
  let lo = 0, hi = ns.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ns[mid].start < a - 1e-9) lo = mid + 1; else hi = mid; }
  const out: Note[] = [];
  for (let i = lo; i < ns.length && ns[i].start < b - 1e-9; i++) out.push(ns[i]);
  return out;
}

export function resultsMap(results: NoteResult[]): Map<number, NoteStatus> {
  const m = new Map<number, NoteStatus>();
  for (const r of results) m.set(r.note.id, r.status);
  return m;
}
