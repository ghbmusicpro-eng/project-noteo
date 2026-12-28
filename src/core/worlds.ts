/** The path: ten worlds of twelve levels, then endless ones, following the same system as Duolingo. Each new idea starts with a "Noto's trick" lesson (see ui/tips.ts). */
import type { GameId } from './journey';

export type TipId = 'keys' | 'tones' | 'bass' | 'beats' | 'short' | 'sharps' | 'signature' | 'intervals' | 'quality' | 'triads' | 'dim' | 'aug' | 'inversions' | 'smooth' | 'degrees' | 'tension' | 'twofive' | 'score';
/** One question of a lesson: which game makes it up, and how hard. */
export interface Ask { game: GameId; level: number; bass?: boolean }
/** Like in Duolingo, a lesson mixes several kinds of questions; songs are played from start to end on the piano. */
export type Level =
  | { kind: 'tip'; tip: TipId } | { kind: 'lesson'; games: GameId[]; level: number; bass?: boolean }
  | { kind: 'song'; game: GameId; level: number } | { kind: 'exercise'; ex: string } | { kind: 'note' } | { kind: 'score' };
export interface World { title: [en: string, fr: string, es: string]; levels: Level[] }

const tip = (t: TipId): Level => ({ kind: 'tip', tip: t }), ex = (e: string): Level => ({ kind: 'exercise', ex: e }), song = (game: GameId, level: number): Level => ({ kind: 'song', game, level });
const les = (level: number, ...games: GameId[]): Level => ({ kind: 'lesson', games, level }), left = (level: number, ...games: GameId[]): Level => ({ kind: 'lesson', games, level, bass: true });
const note: Level = { kind: 'note' };

export const WORLDS: World[] = [
  { title: ['From C to G', 'De Do à Sol', 'De Do a Sol'], levels: [tip('keys'), song('fall', 1), les(0, 'feed', 'pairs'), ex('D2'), les(0, 'feed', 'repeat', 'pairs'), note, ex('D3'), les(0, 'repeat', 'feed', 'dictation'), ex('D9'), les(0, 'pairs', 'dictation', 'feed', 'repeat'), song('fall', 2), song('melody', 1)] },
  { title: ['The C scale', 'La gamme de Do', 'La escala de Do'], levels: [tip('tones'), les(1, 'climb', 'feed', 'pairs'), song('tiles', 1), les(1, 'climb', 'dictation', 'feed'), ex('I1'), les(1, 'repeat', 'climb', 'pairs'), song('fall', 3), les(1, 'dictation', 'climb', 'feed'), ex('I3'), les(2, 'feed', 'pairs', 'repeat'), song('tiles', 3), song('melody', 2)] },
  { title: ['The left hand', 'La main gauche', 'La mano izquierda'], levels: [tip('bass'), left(1, 'feed', 'pairs'), ex('D5'), left(1, 'pairs', 'feed'), ex('D6'), left(2, 'feed', 'pairs'), ex('I2'), left(2, 'feed', 'pairs'), ex('D7'), left(3, 'feed', 'pairs'), ex('D8'), ex('D12')] },
  { title: ['Rhythm', 'Le rythme', 'El ritmo'], levels: [tip('beats'), les(1, 'measure', 'dynamics'), song('rhythm', 1), les(2, 'measure', 'dynamics'), song('melody', 3), tip('short'), les(3, 'measure', 'dynamics'), song('rhythm', 3), les(4, 'measure', 'dynamics'), song('fall', 4), les(5, 'measure', 'dynamics'), song('rhythm', 6)] },
  { title: ['Sharps, flats and keys', 'Dièses, bémols et gammes', 'Sostenidos, bemoles y escalas'], levels: [tip('sharps'), les(5, 'feed', 'pairs'), ex('D11'), tip('signature'), les(2, 'climb', 'feed'), song('scales', 2), les(5, 'pairs', 'feed', 'dictation'), song('scales', 3), les(4, 'climb', 'dictation'), song('fall', 5), song('scales', 4), song('scales', 5)] },
  { title: ['Intervals', 'Les intervalles', 'Los intervalos'], levels: [tip('intervals'), les(1, 'intervals', 'dictation'), les(2, 'intervals', 'repeat'), song('melody', 4), les(3, 'intervals', 'dictation'), tip('quality'), les(4, 'intervals', 'repeat'), les(5, 'intervals', 'dictation'), song('scales', 6), les(6, 'intervals', 'climb'), les(7, 'intervals', 'dictation'), song('fall', 6)] },
  { title: ['Chords', 'Les accords', 'Los acordes'], levels: [tip('triads'), les(1, 'chords', 'build'), les(1, 'build', 'chords', 'dynamics'), song('melody', 5), tip('dim'), les(2, 'chords', 'build'), song('fall', 7), tip('aug'), les(3, 'chords', 'build'), les(4, 'build', 'chords', 'intervals'), song('melody', 6), les(5, 'chords', 'build')] },
  { title: ['Inversions', 'Les renversements', 'Las inversiones'], levels: [tip('inversions'), les(1, 'inversions', 'build'), les(2, 'inversions', 'chords'), song('melody', 7), les(3, 'inversions', 'build'), tip('smooth'), les(4, 'inversions', 'chords', 'dictation'), song('scales', 7), les(5, 'inversions', 'intervals', 'build'), song('fall', 8), song('rhythm', 8), les(6, 'inversions', 'chords', 'build')] },
  { title: ['Chord progressions', 'Les progressions d’accords', 'Las progresiones'], levels: [tip('degrees'), les(1, 'progressions', 'chords'), ex('I5'), les(2, 'progressions', 'build'), tip('tension'), les(3, 'progressions', 'inversions'), ex('I9'), tip('twofive'), les(4, 'progressions', 'chords'), song('melody', 8), ex('P1'), les(6, 'progressions', 'inversions', 'chords')] },
  { title: ['Your own score', 'Ta vraie partition', 'Tu propia partitura'], levels: [tip('score'), { kind: 'score' }, les(6, 'chords', 'measure', 'intervals'), song('melody', 9), les(7, 'inversions', 'dictation', 'progressions'), song('scales', 8), les(7, 'intervals', 'build', 'dynamics'), song('fall', 9), les(8, 'progressions', 'chords', 'feed'), song('rhythm', 9), les(8, 'inversions', 'intervals', 'dictation'), song('melody', 10)] },
];
export const PER_WORLD = 12, LAST = WORLDS.length * PER_WORLD;
const ENDLESS: GameId[][] = [['intervals', 'dictation', 'measure'], ['chords', 'build', 'feed'], ['inversions', 'repeat', 'dynamics'], ['progressions', 'climb', 'pairs']], SONGS: GameId[] = ['fall', 'melody', 'scales', 'rhythm'];
/** The level at this place of the path: a written one, or a made-up one after the last world, harder and harder. */
export function levelAt(n: number): Level {
  if (n < LAST) return WORLDS[Math.floor(n / PER_WORLD)].levels[n % PER_WORLD];
  const k = n - LAST, harder = 9 + Math.floor(k / 4);
  return k % 3 === 2 ? song(SONGS[Math.floor(k / 3) % SONGS.length], harder) : les(harder, ...ENDLESS[(k - Math.floor(k / 3)) % ENDLESS.length]);
}

const LONG: Partial<Record<GameId, number>> = { pairs: 2, climb: 2, dictation: 2, repeat: 1.5 };
/** The questions of a lesson: its own kinds in turn, then two from earlier lessons, first the ones that went wrong lately. */
export function askList(n: number, rnd = Math.random): Ask[] {
  const l = levelAt(n), out: Ask[] = [];
  if (l.kind !== 'lesson') return out;
  for (let k = 0, size = 0; size < 8; k++) { const game = l.games[k % l.games.length]; out.push({ game, level: eased(n, l.level), bass: l.bass }); size += LONG[game] ?? 1; }
  const before = new Map<string, Ask>(), weak = loadProgress().weak;
  for (let i = 0; i < Math.min(n, LAST); i++) { const o = levelAt(i); if (o.kind === 'lesson') for (const game of o.games) if (l.bass !== o.bass || !l.games.includes(game)) before.set(game + (o.bass ?? ''), { game, level: o.level, bass: o.bass }); }
  [...before.values()].map((a) => ({ a, k: (weak[a.game] ?? 0) + rnd() })).sort((a, b) => b.k - a.k).slice(0, 2).forEach(({ a }, i) => out.splice(3 + i * 3, 0, a));
  return out;
}

const KEY = 'noteo.worlds.v1';
interface Progress { at: number; stars: Record<number, number>; fails: number; /** by game, how much it needs to come back */ weak: Partial<Record<GameId, number>> }
export function loadProgress(): Progress {
  const none: Progress = { at: 0, stars: {}, fails: 0, weak: {} }, map = <T,>(v: unknown): T => (v && typeof v === 'object' ? v : {}) as T;
  try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); return { at: Math.max(0, Math.floor(Number(p.at) || 0)), stars: map(p.stars), fails: Number(p.fails) || 0, weak: map(p.weak) }; } catch { return none; }
}
const save = (p: Progress) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* quota */ } };
/** First visit after the old path: the player starts as many levels in as steps already passed, never past world 2. */
export const startFrom = (passed: number) => { try { if (!localStorage.getItem(KEY) && passed > 0) save({ at: Math.min(PER_WORLD * 2, passed), stars: {}, fails: 0, weak: {} }); } catch { /* no storage */ } };
export const resetWorlds = () => save({ at: 0, stars: {}, fails: 0, weak: {} });
/** A question answered wrong comes back in the next lessons, until it is answered right again. */
export function noteAnswer(game: GameId, ok: boolean) { const p = loadProgress(); save({ ...p, weak: { ...p.weak, [game]: Math.max(0, Math.min(6, (p.weak[game] ?? 0) + (ok ? -1 : 2))) } }); }
/** Records the end of a level. Two failures in a row make the same level a little easier the next time (see `eased`). */
export function finishLevel(n: number, won: boolean) {
  const p = loadProgress();
  save(won ? { ...p, at: Math.max(p.at, n + 1), stars: { ...p.stars, [n]: (p.stars[n] ?? 0) + 1 }, fails: 0 } : { ...p, fails: p.fails + (n === p.at ? 1 : 0) });
}
/** The level really played: easier after failures, harder when a passed level is played again. */
export const eased = (n: number, level: number): number => { const p = loadProgress(); return Math.max(Math.min(1, level), level - (n === p.at ? Math.floor(p.fails / 2) : 0) + Math.min(3, p.stars[n] ?? 0)); };
