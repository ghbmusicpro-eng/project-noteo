/**
 * The guided path: the ordered steps (warm-up, revisions, import, piece passages, game) and the
 * progress that is not stored elsewhere (passed steps, postponed steps, chosen built-in piece).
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

export function buildJourney(o: { lessons: boolean[]; pieces: Piece[]; mastered: (id: string) => boolean; warmups: number; state: JourneyState }): Step[] {
  const steps: Step[] = [];
  const passed = new Set(o.state.passed);
  let lesson = 0;
  const addLesson = () => {
    if (lesson >= o.lessons.length) return;
    const i = lesson++;
    steps.push({ id: `lesson:${i}`, kind: 'lesson', lesson: i, done: o.lessons[i] });
    if (i === 3) steps.push({ id: 'warm:1', kind: 'warm', done: passed.has('warm:1') });

  };
  const addImport = (n: number) => steps.push({ id: `import:${n}`, kind: 'import', done: n < o.pieces.length });

  steps.push({ id: 'warm:0', kind: 'warm', done: o.warmups > 0 || passed.has('warm:0') });
  addLesson();
  addLesson();
  addImport(0);
  o.pieces.forEach((piece, k) => {
    const mastered = o.mastered(piece.id);
    splitPassages(piece, 4).forEach((passage, j) => {
      const id = `p:${piece.id}:${passage.firstMeasure}-${passage.lastMeasure}`;
      steps.push({ id, kind: 'passage', piece, passage, done: mastered || passed.has(id) });
      if (j % 2 === 1) addLesson();
    });
    steps.push({ id: `whole:${piece.id}`, kind: 'whole', piece, done: mastered });
    addImport(k + 1);
  });
  // remaining revisions; without any piece, the import step comes back every two revisions
  for (let n = 1; lesson < o.lessons.length; n++) {
    addLesson();
    addLesson();
    if (!o.pieces.length) addImport(n);
  }
  // each of the five games gets its own step, whatever the number of lessons
  for (let g = 0; g < 5; g++) steps.splice(5 + g * 4, 0, { id: `game:${g}`, kind: 'game', game: g, done: passed.has(`game:${g}`) });
  // first keys on the keyboard, one new note per step; anyone who has already played counts them as done
  const played = o.warmups > 0 || passed.has('warm:0') || o.pieces.length > 0 || o.lessons.some(Boolean);
  steps.unshift(...[1, 2, 3, 4, 5].map((count): Step => ({ id: `keys:${count}`, kind: 'keys', count, done: played || passed.has(`keys:${count}`) })));
  return steps;
}

/** The next step to play; postponed steps come back once everything else is done. */
export const currentStep = (steps: Step[], state: JourneyState): Step | undefined =>
  steps.find((s) => !s.done && !state.later.includes(s.id)) ?? steps.find((s) => !s.done);
