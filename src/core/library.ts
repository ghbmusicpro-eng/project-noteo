import type { Piece, Note } from './types';
import { difficulty } from './analysis';

type Seq = [number | number[], number][]; // [midi or chord, beats]; midi<0 = rest

function build(id: string, title: string, composer: string, rh: Seq, lh: Seq, o: { bpm: number; fifths: number; mode: 'major' | 'minor'; ts?: [number, number]; pickup?: number }): Piece {
  const ts = o.ts ?? [4, 4];
  const bar = (ts[0] * 4) / ts[1];
  const notes: Note[] = [];
  let nid = 0;
  const lay = (seq: Seq, staff: 1 | 2) => {
    let t = 0;
    for (const [m, d] of seq) {
      if (!(typeof m === 'number' && m < 0)) for (const p of Array.isArray(m) ? m : [m]) notes.push({ id: nid++, midi: p, start: t, dur: d, staff, voice: staff, measure: Math.floor(t / bar + 1e-9) });
      t += d;
    }
    return t;
  };
  const total = Math.max(lay(rh, 1), lay(lh, 2));
  const n = Math.ceil(total / bar - 1e-9);
  return {
    id, title, composer, source: 'builtin', bpm: o.bpm, keyFifths: o.fifths, mode: o.mode, timeSig: ts, license: 'Public domain',
    notes: notes.sort((a, b) => a.start - b.start || a.midi - b.midi),
    measures: Array.from({ length: n }, (_, i) => ({ index: i, number: String(i + 1), start: i * bar, length: bar, timeSig: ts })),
  };
}

const q = 1, h = 2, dq = 1.5, e = 0.5;

// Beethoven / Schiller — Ode to Joy (theme), C major
const odeRH: Seq = [
  [64, q], [64, q], [65, q], [67, q], [67, q], [65, q], [64, q], [62, q], [60, q], [60, q], [62, q], [64, q], [64, dq], [62, e], [62, h],
  [64, q], [64, q], [65, q], [67, q], [67, q], [65, q], [64, q], [62, q], [60, q], [60, q], [62, q], [64, q], [62, dq], [60, e], [60, h],
];
const odeLH: Seq = [[48, 4], [55, 4], [48, 4], [55, 4], [48, 4], [55, 4], [48, 4], [43, 2], [48, 2]];

// Traditional — Twinkle Twinkle Little Star, C major
const twRH: Seq = [
  [60, q], [60, q], [67, q], [67, q], [69, q], [69, q], [67, h], [65, q], [65, q], [64, q], [64, q], [62, q], [62, q], [60, h],
  [67, q], [67, q], [65, q], [65, q], [64, q], [64, q], [62, h], [67, q], [67, q], [65, q], [65, q], [64, q], [64, q], [62, h],
  [60, q], [60, q], [67, q], [67, q], [69, q], [69, q], [67, h], [65, q], [65, q], [64, q], [64, q], [62, q], [62, q], [60, h],
];
const twLH: Seq = [[48, 4], [53, 2], [48, 2], [48, 2], [43, 2], [48, 2], [43, 2], [48, 2], [43, 2], [48, 4], [53, 2], [48, 2]];

// Traditional French — Au clair de la lune, C major
const aclRH: Seq = [
  [60, q], [60, q], [60, q], [62, q], [64, h], [62, h], [60, q], [64, q], [62, q], [62, q], [60, 4],
  [60, q], [60, q], [60, q], [62, q], [64, h], [62, h], [60, q], [64, q], [62, q], [62, q], [60, 4],
  [62, q], [62, q], [62, q], [62, q], [69, h], [69, h], [62, q], [60, q], [59, q], [57, q], [55, 4],
  [60, q], [60, q], [60, q], [62, q], [64, h], [62, h], [60, q], [64, q], [62, q], [62, q], [60, 4],
];
const aclLH: Seq = [[48, 4], [43, 4], [48, 4], [48, 4], [48, 4], [43, 4], [48, 4], [48, 4], [43, 4], [38, 4], [43, 4], [43, 4], [48, 4], [43, 4], [48, 4], [48, 4]];

// Beethoven — Für Elise (opening theme, simplified left hand), A minor, 3/8
const s16 = 0.25;
const fe = (m: number, d = s16): [number, number] => [m, d];
const feTheme: Seq = [fe(76), fe(75), fe(76), fe(75), fe(76), fe(71), fe(74), fe(72)];
const feRH: Seq = [
  [-1, 1], fe(76), fe(75),
  fe(76), fe(75), fe(76), fe(71), fe(74), fe(72),
  [69, 0.5], [-1, s16], fe(60), fe(64), fe(69),
  [71, 0.5], [-1, s16], fe(64), fe(68), fe(71),
  [72, 0.5], [-1, s16], fe(64), fe(76), fe(75),
  fe(76), fe(75), fe(76), fe(71), fe(74), fe(72),
  [69, 0.5], [-1, s16], fe(60), fe(64), fe(69),
  [71, 0.5], [-1, s16], fe(64), fe(72), fe(71),
  [69, 1.5],
];
void feTheme;
const feLH: Seq = [
  [-1, 1.5],
  [-1, 1.5],
  [45, 0.5], [-1, 1],
  [40, 0.5], [-1, 1],
  [45, 0.5], [-1, 1],
  [-1, 1.5],
  [45, 0.5], [-1, 1],
  [40, 0.5], [-1, 1],
  [45, 1.5],
];

export const LIBRARY: Piece[] = [
  build('twinkle', 'Twinkle, Twinkle, Little Star', 'Traditional', twRH, twLH, { bpm: 90, fifths: 0, mode: 'major' }),
  build('au-clair', 'Au clair de la lune', 'Traditional (France)', aclRH, aclLH, { bpm: 84, fifths: 0, mode: 'major' }),
  build('ode-to-joy', 'Ode to Joy (theme)', 'Ludwig van Beethoven', odeRH, odeLH, { bpm: 100, fifths: 0, mode: 'major' }),
  build('fur-elise', 'Für Elise (opening theme)', 'Ludwig van Beethoven', feRH, feLH, { bpm: 130, fifths: 0, mode: 'minor', ts: [3, 8] }),
].map((p) => ({ ...p, notes: p.notes.map((n, i) => ({ ...n, id: i })) }));

export const libraryWithDifficulty = () => LIBRARY.map((p) => ({ piece: p, difficulty: difficulty(p) }));
