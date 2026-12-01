import { Midi } from '@tonejs/midi';
import { pedalRanges, SCHEMA_VERSION, type KeyChange, type Measure, type Mode, type Note, type Piece, type TimeChange } from './types';
import { detectKey, pcToFifths } from './analysis';
import { buildTimeMap } from './quantize';
import { inferDynamics } from './dynamics';

export interface ImportMeta {
  id?: string;
  title?: string;
  composer?: string;
  license?: string;
}

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function keyToFifths(key: string, scale: string): { fifths: number; mode: Mode } {
  const m = /^([A-G])([#b]?)/.exec(key);
  if (!m) return { fifths: 0, mode: 'major' };
  const pc = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const mode: Mode = scale === 'minor' ? 'minor' : 'major';
  // @tonejs/midi names the key after the signature's major tonic even for minor pieces
  return { fifths: pcToFifths(pc, 'major'), mode };
}

/** Looks like a quantized (score-exported) file if onsets sit on a 1/12-beat grid. */
function looksQuantized(starts: number[]): boolean {
  if (!starts.length) return true;
  let ok = 0;
  for (const s of starts) {
    const g = s * 12;
    if (Math.abs(g - Math.round(g)) < 0.06) ok++;
  }
  return ok / starts.length >= 0.9;
}

export function parseMidi(data: ArrayBuffer | Uint8Array, meta: ImportMeta = {}): Piece {
  const midi = new Midi(data as ArrayBuffer);
  const ppq = midi.header.ppq || 480;
  const tracks = midi.tracks.filter((t) => t.notes.length > 0 && !t.instrument.percussion && t.channel !== 9);
  if (!tracks.length) throw new Error('No playable notes found in this MIDI file.');

  const raw: { midi: number; start: number; dur: number; track: number; vel: number }[] = [];
  tracks.forEach((t, ti) => {
    for (const n of t.notes) raw.push({ midi: n.midi, start: n.ticks / ppq, dur: n.durationTicks / ppq, track: ti, vel: n.velocity });
  });

  const quantized = looksQuantized(raw.map((r) => r.start));
  // A performed (unquantized) file: find the real pulse, follow the tempo drift and put every note on the written grid.
  const tmap = quantized ? null : buildTimeMap(raw.map((r) => r.start));
  const grid = quantized ? 1 / 12 : 1 / 4;
  const snap = tmap ? (x: number) => Math.round(tmap.toBeat(x) / tmap.pulse) * tmap.pulse : (x: number) => Math.round(x / grid) * grid;
  const snapEnd = tmap ? (s: number, d: number) => Math.max(tmap.pulse, Math.round((tmap.toBeat(s + d) - snap(s)) / tmap.pulse) * tmap.pulse) : (_s: number, d: number) => Math.max(grid, snap(d));
  const tmapOrigin = tmap ? snap(tmap.origin) : 0;

  // hand assignment
  const trackMean = tracks.map((_, ti) => {
    const ns = raw.filter((r) => r.track === ti);
    return ns.reduce((s, r) => s + r.midi, 0) / ns.length;
  });
  const overallMean = raw.reduce((s, r) => s + r.midi, 0) / raw.length;
  const separatedTracks = tracks.length >= 2 && Math.max(...trackMean) - Math.min(...trackMean) > 8;
  // Staff per raw note, by index. (A Map keyed by object identity used to be read back with spread
  // copies, so every lookup missed and the split silently fell back to a middle-C line.)
  let dpStaff: (1 | 2)[] | null = null;
  if (!separatedTracks) {
    const prox = raw.map((r) => ({ midi: r.midi, start: snap(r.start) - tmapOrigin }));
    const res = splitHands(prox);
    dpStaff = prox.map((p) => res.get(p) ?? (p.midi >= 60 ? 1 : 2));
  }
  const staffOf = (r: { midi: number; track: number; ri: number }): 1 | 2 =>
    separatedTracks ? (trackMean[r.track] >= overallMean ? 1 : 2) : dpStaff![r.ri];

  // time signatures -> measures
  const sigs = (midi.header.timeSignatures.length ? midi.header.timeSignatures : [{ ticks: 0, timeSignature: [4, 4] }]).map(
    (s) => ({ start: s.ticks / ppq, ts: [s.timeSignature[0], s.timeSignature[1]] as [number, number] }),
  );
  const endBeat = Math.max(...raw.map((r) => (tmap ? snap(r.start) - tmapOrigin + snapEnd(r.start, r.dur) : r.start + r.dur)));
  const measures: Measure[] = [];
  let beat = 0, idx = 0, si = 0;
  while (beat < endBeat - 1e-6 || idx === 0) {
    while (si + 1 < sigs.length && sigs[si + 1].start <= beat + 1e-6) si++;
    const ts = sigs[si].ts;
    const length = (ts[0] * 4) / ts[1];
    measures.push({ index: idx, number: String(idx + 1), start: beat, length, timeSig: ts });
    beat += length; idx++;
    if (idx > 5000) break;
  }
  const measureOf = (b: number) => {
    let lo = 0, hi = measures.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (measures[mid].start <= b + 1e-6) lo = mid; else hi = mid - 1;
    }
    return lo;
  };

  const notes: Note[] = raw
    .map((r, ri) => ({ ...r, ri, start: snap(r.start) - tmapOrigin, dur: snapEnd(r.start, r.dur) }))
    .sort((a, b) => a.start - b.start || a.midi - b.midi)
    .map((r, i) => ({ id: i, midi: r.midi, start: r.start, dur: r.dur, staff: staffOf(r), voice: r.track, measure: measureOf(r.start), vel: r.vel }));

  const pedalEvents: { beat: number; type: 'down' | 'up' }[] = [];
  const pedalTrack = midi.tracks.find((t) => (t.controlChanges[64]?.length ?? 0) > 0);
  for (const cc of pedalTrack?.controlChanges[64] ?? []) pedalEvents.push({ beat: tmap ? Math.max(0, tmap.toBeat(cc.ticks / ppq) - tmapOrigin) : cc.ticks / ppq, type: cc.value >= 0.5 ? 'down' : 'up' });
  const lastM = measures[measures.length - 1];
  const tempo = (midi.header.tempos[0]?.bpm ?? 120) / (tmap ? tmap.quarter : 1);
  const k = midi.header.keySignatures[0];
  const key = k ? keyToFifths(k.key, k.scale) : detectKey(notes);
  // keep every change, mapped onto the written (quantized) beat grid
  const toWritten = (ticks: number) => (tmap ? Math.max(0, snap(ticks / ppq) - tmapOrigin) : snap(ticks / ppq));
  const keyChanges: KeyChange[] = midi.header.keySignatures.length
    ? midi.header.keySignatures.map((s) => { const kk = keyToFifths(s.key, s.scale); return { beat: toWritten(s.ticks), fifths: kk.fifths, mode: kk.mode, confidence: 0.95 }; })
    : [{ beat: 0, fifths: key.fifths, mode: key.mode, confidence: 0.6 }];
  const timeChanges: TimeChange[] = measures
    .filter((m, i) => i === 0 || m.timeSig[0] !== measures[i - 1].timeSig[0] || m.timeSig[1] !== measures[i - 1].timeSig[1])
    .map((m) => ({ beat: m.start, signature: m.timeSig }));
  const absoluteTempo = tmap ? undefined : midi.header.tempos.map((t) => ({ beat: toWritten(t.ticks), bpm: Math.round(t.bpm) }));

  return {
    id: meta.id ?? `midi-${(meta.title ?? midi.name ?? 'piece').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title: meta.title || midi.name || 'Untitled MIDI',
    composer: meta.composer ?? '',
    source: 'midi',
    notes,
    measures,
    bpm: Math.round(tempo),
    keyFifths: key.fifths,
    mode: key.mode,
    timeSig: sigs[0].ts,
    pedals: mergePedals(pedalRanges(pedalEvents, lastM.start + lastM.length)),
    marks: (() => { const d = inferDynamics(notes, measures); return d.length ? d : undefined; })(),
    license: meta.license,
    keyChanges,
    timeChanges,
    absoluteTempo: absoluteTempo && absoluteTempo.length > 1 ? absoluteTempo : undefined,
    schemaVersion: SCHEMA_VERSION,
  };
}


/**
 * Splits one stream of notes into two hands. Chords are cut at the best point; the cut is chosen by dynamic programming so that each
 * hand stays within a comfortable span (about an octave and a half) and keeps close to where it just was, instead of a fixed middle-C line.
 * Returns the staff (1 = right hand, 2 = left hand) for every input note object.
 */
function splitHands<T extends { midi: number; start: number }>(notes: T[]): Map<T, 1 | 2> {
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
  const groups: T[][] = [];
  for (const n of sorted) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g[0].start - n.start) < 1e-6) g.push(n); else groups.push([n]);
  }
  const out = new Map<T, 1 | 2>();
  if (!groups.length) return out;
  const centre = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const rangeOf = (xs: number[]) => (xs.length ? Math.max(...xs) - Math.min(...xs) : 0);
  // state k = number of lowest notes of the group that go to the left hand
  const cost = (g: T[], k: number, prev: { k: number; g: T[] } | null) => {
    const ms = g.map((n) => n.midi), lh = ms.slice(0, k), rh = ms.slice(k);
    let c = 0;
    c += Math.max(0, rangeOf(lh) - 14) * 3 + Math.max(0, rangeOf(rh) - 14) * 3;       // stretch
    if (lh.length && Math.max(...lh) >= 72) c += (Math.max(...lh) - 71) * 1.2;        // left hand far up
    if (rh.length && Math.min(...rh) <= 52) c += (53 - Math.min(...rh)) * 1.2;        // right hand far down
    if (lh.length && rh.length && Math.min(...rh) - Math.max(...lh) < 1) c += 6;      // hands touching/crossing
    c += Math.abs((lh.length ? centre(lh) : 48) - 48) * 0.05 + Math.abs((rh.length ? centre(rh) : 72) - 72) * 0.05;
    if (prev) {
      const pms = prev.g.map((n) => n.midi), plh = pms.slice(0, prev.k), prh = pms.slice(prev.k);
      if (lh.length && plh.length) c += Math.abs(centre(lh) - centre(plh)) * 0.35;
      if (rh.length && prh.length) c += Math.abs(centre(rh) - centre(prh)) * 0.35;
      if (!lh.length && plh.length) c += 0.5;
      if (!rh.length && prh.length) c += 0.5;
    }
    return c;
  };
  const best: number[][] = [], from: number[][] = [];
  groups.forEach((g, i) => {
    best[i] = []; from[i] = [];
    for (let k = 0; k <= g.length; k++) {
      if (i === 0) { best[i][k] = cost(g, k, null); from[i][k] = 0; continue; }
      let bc = Infinity, bj = 0;
      for (let j = 0; j <= groups[i - 1].length; j++) {
        const c = best[i - 1][j] + cost(g, k, { k: j, g: groups[i - 1] });
        if (c < bc) { bc = c; bj = j; }
      }
      best[i][k] = bc; from[i][k] = bj;
    }
  });
  let k = best[groups.length - 1].indexOf(Math.min(...best[groups.length - 1]));
  for (let i = groups.length - 1; i >= 0; i--) {
    groups[i].forEach((n, idx) => out.set(n, idx < k ? 2 : 1));
    k = from[i][k];
  }
  return out;
}


/** A performed sustain pedal flutters (half-pedalling, re-pedalling on every chord): merge gaps under a beat and drop blips. */
export function mergePedals(r: { start: number; end: number }[]): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (const x of r) {
    const last = out[out.length - 1];
    if (last && x.start - last.end < 1) last.end = x.end; else out.push({ ...x });
  }
  return out.filter((x) => x.end - x.start >= 1.5);
}
