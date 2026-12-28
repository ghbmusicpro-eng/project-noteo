/**
 * The path of the player's own pieces (import, passages, whole piece), with the progress that is not stored elsewhere
 * (passed, postponed, chosen built-in piece). The home screen is another path: see worlds.ts.
 */
import { splitPassages, type Passage } from './passages';
import type { Piece } from './types';

export interface JourneyState { passed: string[]; later: string[]; builtin?: string }

/** Every game of the path; each one has endless levels (see ui/games.ts). */
export const GAME_IDS = ['fall', 'tiles', 'scales', 'melody', 'rhythm', 'dictation', 'intervals', 'chords', 'inversions', 'progressions', 'measure', 'climb', 'feed', 'repeat', 'pairs', 'build', 'dynamics'] as const;
export type GameId = (typeof GAME_IDS)[number];

export type Step = { id: string; done: boolean } & (
  | { kind: 'import' }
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
