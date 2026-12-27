/**
 * The two guided paths: "piano" (first keys, warm-ups, revisions, games) and "piece" (import, passages,
 * whole piece), with the progress that is not stored elsewhere (passed, postponed, chosen built-in piece).
 */
import { splitPassages, type Passage } from './passages';
import type { Piece } from './types';

export interface JourneyState { passed: string[]; later: string[]; builtin?: string }

export type Step = { id: string; done: boolean } & (
  | { kind: 'warm' | 'import' }
  | { kind: 'game'; game: number }
  | { kind: 'keys'; count: number }
  | { kind: 'lesson'; lesson: number }
  | { kind: 'passage'; piece: Piece; passage: Passage }
  | { kind: 'whole'; piece: Piece }
);

const KEY = 'noteo.path.v1';
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function loadJourney(): JourneyState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { passed: list(s.passed), later: list(s.later), builtin: typeof s.builtin === 'string' ? s.builtin : undefined };
  } catch { return { passed: [], later: [] }; }
}
const save = (s: JourneyState) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } };

export function markPassed(id: string) {
  const s = loadJourney();
  save({ ...s, passed: [...s.passed.filter((x) => x !== id), id], later: s.later.filter((x) => x !== id) });
}
export function markLater(id: string) {
  const s = loadJourney();
  save({ ...s, later: [...s.later.filter((x) => x !== id), id] });
}
export const chooseBuiltin = (id: string) => save({ ...loadJourney(), builtin: id });
export const resetJourney = () => save({ passed: [], later: [] });

export function buildPianoPath(o: { lessons: boolean[]; warmups: number; hasPiece: boolean; state: JourneyState }): Step[] {
  const passed = new Set(o.state.passed);
  // first keys on the keyboard, one new note per step; anyone who has already played counts them as done
  const played = o.hasPiece || o.warmups > 0 || passed.has('warm:0') || o.lessons.some(Boolean);
  const steps: Step[] = [1, 2, 3, 4, 5].map((count): Step => ({ id: `keys:${count}`, kind: 'keys', count, done: played || passed.has(`keys:${count}`) }));
  steps.push({ id: 'warm:0', kind: 'warm', done: o.warmups > 0 || passed.has('warm:0') });
  o.lessons.forEach((done, i) => {
    steps.push({ id: `lesson:${i}`, kind: 'lesson', lesson: i, done });
    if (i === 3) steps.push({ id: 'warm:1', kind: 'warm', done: passed.has('warm:1') });
  });
  // each of the five games gets its own step, whatever the number of lessons
  for (let g = 0; g < 5; g++) steps.splice(7 + g * 3, 0, { id: `game:${g}`, kind: 'game', game: g, done: passed.has(`game:${g}`) });
  return steps;
}

export function buildPiecePath(o: { pieces: Piece[]; mastered: (id: string) => boolean; state: JourneyState }): Step[] {
  const passed = new Set(o.state.passed);
  const steps: Step[] = [];
  const addImport = (n: number) => steps.push({ id: `import:${n}`, kind: 'import', done: n < o.pieces.length });
  addImport(0);
  o.pieces.forEach((piece, k) => {
    const mastered = o.mastered(piece.id);
    splitPassages(piece, 4).forEach((passage) => {
      const id = `p:${piece.id}:${passage.firstMeasure}-${passage.lastMeasure}`;
      steps.push({ id, kind: 'passage', piece, passage, done: mastered || passed.has(id) });
    });
    steps.push({ id: `whole:${piece.id}`, kind: 'whole', piece, done: mastered });
    addImport(k + 1);
  });
  return steps;
}

/** The next step to play; postponed steps come back once everything else is done. */
export const currentStep = (steps: Step[], state: JourneyState): Step | undefined =>
  steps.find((s) => !s.done && !state.later.includes(s.id)) ?? steps.find((s) => !s.done);
