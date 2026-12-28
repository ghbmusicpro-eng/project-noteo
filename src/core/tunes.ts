/** Tunes for the games: melodies in the public domain, with one or two chords per bar. Durations are in beats, bars have four. */
import type { ChordKind } from '../ui/stave';

export interface Tune { title: [en: string, fr: string, es: string]; fifths: number; notes: [midi: number, beats: number][]; chords: [root: number, kind: ChordKind, beats: number][] }
const C = 60, D = 62, E = 64, F = 65, G = 67, A = 69, Bb = 70, C5 = 72, D5 = 74;
const maj = (root: number, beats = 4): [number, ChordKind, number] => [root, 'maj', beats];
const moon: [number, number][] = [[C, 1], [C, 1], [C, 1], [D, 1], [E, 2], [D, 2], [C, 1], [E, 1], [D, 1], [D, 1], [C, 4]];
const moonChords = [maj(0), maj(0, 2), maj(7, 2), maj(0, 2), maj(7, 2), maj(0)];
const star: [number, number][] = [[C, 1], [C, 1], [G, 1], [G, 1], [A, 1], [A, 1], [G, 2], [F, 1], [F, 1], [E, 1], [E, 1], [D, 1], [D, 1], [C, 2]];
const starChords = [maj(0), maj(5, 2), maj(0, 2), maj(5, 2), maj(0, 2), maj(7, 2), maj(0, 2)];
const joy = (end: [number, number][]): [number, number][] => [[E, 1], [E, 1], [F, 1], [G, 1], [G, 1], [F, 1], [E, 1], [D, 1], [C, 1], [C, 1], [D, 1], [E, 1], ...end];

/** From the easiest to the hardest. */
export const TUNES: Tune[] = [
  { title: ['Au clair de la lune', 'Au clair de la lune', 'Au clair de la lune'], fifths: 0, notes: [...moon, ...moon], chords: [...moonChords, ...moonChords] },
  { title: ['Ode to Joy', 'Ode à la joie', 'Himno a la alegría'], fifths: 0, notes: [...joy([[E, 1.5], [D, 0.5], [D, 2]]), ...joy([[D, 1.5], [C, 0.5], [C, 2]])], chords: [maj(0), maj(7), maj(0), maj(0, 2), maj(7, 2), maj(0), maj(7), maj(0), maj(7, 2), maj(0, 2)] },
  { title: ['Twinkle, twinkle', 'Ah ! vous dirai-je, maman', 'Estrellita'], fifths: 0, notes: [...star, [G, 1], [G, 1], [F, 1], [F, 1], [E, 1], [E, 1], [D, 2], [G, 1], [G, 1], [F, 1], [F, 1], [E, 1], [E, 1], [D, 2], ...star], chords: [...starChords, maj(0, 2), maj(5, 2), maj(0, 2), maj(7, 2), maj(0, 2), maj(5, 2), maj(0, 2), maj(7, 2), ...starChords] },
  { title: ['Jingle Bells', 'Vive le vent', 'Navidad, Navidad'], fifths: 0, notes: [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2]], chords: [maj(0), maj(0), maj(0), maj(0), maj(5), maj(0), maj(2), maj(7)] },
  { title: ['Frère Jacques', 'Frère Jacques', 'Martinillo'], fifths: -1, notes: [[F, 1], [G, 1], [A, 1], [F, 1], [F, 1], [G, 1], [A, 1], [F, 1], [A, 1], [Bb, 1], [C5, 2], [A, 1], [Bb, 1], [C5, 2], [C5, 0.5], [D5, 0.5], [C5, 0.5], [Bb, 0.5], [A, 1], [F, 1], [C5, 0.5], [D5, 0.5], [C5, 0.5], [Bb, 0.5], [A, 1], [F, 1], [F, 1], [C, 1], [F, 2], [F, 1], [C, 1], [F, 2]], chords: Array.from({ length: 8 }, () => maj(5)) },
];
/** Rhythms of one bar, by difficulty: whole and half notes first, dotted notes last. */
export const RHYTHMS: number[][][] = [
  [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2]],
  [[0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 1, 1], [1, 1, 0.5, 0.5, 1], [2, 0.5, 0.5, 1]],
  [[0.5, 0.5, 0.5, 0.5, 1, 1], [1, 0.5, 0.5, 0.5, 0.5, 1], [0.5, 0.5, 1, 0.5, 0.5, 1]],
  [[1.5, 0.5, 1, 1], [1, 1, 1.5, 0.5], [1.5, 0.5, 2], [1.5, 0.5, 0.5, 0.5, 1]],
];
