/**
 * The two guided paths: "piano" (exercises by difficulty, lessons and games) and "piece" (import,
 * passages, whole piece), with the progress that is not stored elsewhere (passed, postponed, chosen
 * built-in piece).
 */
import { splitPassages, type Passage } from './passages';
import { EXERCISES, type Exercise, type Group, type Tier } from './exercises';
import type { Piece } from './types';

export interface JourneyState { passed: string[]; later: string[]; builtin?: string }

export type Step = { id: string; done: boolean } & (
  | { kind: 'warm' | 'import' }
  | { kind: 'game'; game: number }
  | { kind: 'keys'; count: number }
  | { kind: 'exercise'; ex: Exercise }
  | { kind: 'falling'; ex: Exercise }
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

const GROUPS: Record<Tier, Group[]> = { beginner: ['D', 'I', 'P', 'M'], intermediate: ['I', 'P', 'M'], pro: ['P', 'M'] };

export function buildPianoPath(o: { tier: Tier; lessons: boolean[]; warmups: number; hasPiece: boolean; state: JourneyState }): Step[] {
  const passed = new Set(o.state.passed);
  const steps: Step[] = [];
  const warm = (i: number, done: boolean): Step => ({ id: `warm:${i}`, kind: 'warm', done });
  const game = (g: number): Step => ({ id: `game:${g}`, kind: 'game', game: g, done: passed.has(`game:${g}`) });
  const lesson = (i: number): Step => ({ id: `lesson:${i}`, kind: 'lesson', lesson: i, done: !!o.lessons[i] });
  if (o.tier === 'beginner') {
    // first keys on the keyboard, one new note per step; anyone who has already played counts them as done
    const played = o.hasPiece || o.warmups > 0 || passed.has('warm:0') || o.lessons.some(Boolean);
    for (let count = 1; count <= 5; count++) steps.push({ id: `keys:${count}`, kind: 'keys', count, done: played || passed.has(`keys:${count}`) });
    steps.push(warm(0, o.warmups > 0 || passed.has('warm:0')));
  }
  const again = warm(1, passed.has('warm:1'));
  const extras: Step[] = o.tier === 'pro'
    ? [game(0), game(2), game(3), game(4), game(5), game(1), again]
    : [lesson(0), game(0), lesson(1), game(2), lesson(2), game(3), lesson(3), again, game(4), lesson(4), game(5), lesson(5), game(1), lesson(6), lesson(7)];
  EXERCISES.filter((e) => GROUPS[o.tier].includes(e.group)).forEach((ex, i) => {
    steps.push({ id: `ex:${ex.id}`, kind: 'exercise', ex, done: passed.has(`ex:${ex.id}`) });
    // every third exercise, add its "falling notes" version as the next step
    if (i % 3 === 2) steps.push({ id: `falling:${ex.id}`, kind: 'falling', ex, done: passed.has(`falling:${ex.id}`) });
    if (i % 2) steps.push(...extras.splice(0, 1));
  });
  return [...steps, ...extras];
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
