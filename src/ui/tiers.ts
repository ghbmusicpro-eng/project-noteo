/**
 * Difficulty chosen by the player (beginner, intermediate, professional), the level of each game
 * (1 to 6) and the offer of something easier after several failures in a row.
 */
import { getLang } from '../i18n/strings';
import type { Exercise, Tier } from '../core/exercises';

export const TIERS: Tier[] = ['beginner', 'intermediate', 'pro'];
const KEY = 'noteo.tier.v1';
const START: Record<Tier, number> = { beginner: 1, intermediate: 3, pro: 5 };
const FAILS_BEFORE_OFFER = 5;
interface State { tier: Tier; fails: number; games: Record<string, { level: number; wins: number }> }

const TEXT = {
  en: { yours: 'Your difficulty', level: 'Level', tiers: { beginner: 'Beginner', intermediate: 'Intermediate', pro: 'Professional' }, desc: { beginner: 'I have never played the piano', intermediate: 'I know a few notes and play a little', pro: 'I already play and want to progress' }, groups: { D: 'Beginner', I: 'Intermediate', P: 'Professional', M: 'Master' }, offer: 'Five misses in a row. Do you want something easier?', lit: 'Play the lit keys.', read: 'Read the note names and play them. The keys light up after a mistake.', errors: 'Wrong notes', won: 'Well done!', lost: 'Almost! Try again.', retry: 'Try again' },
  fr: { yours: 'Ta difficulté', level: 'Niveau', tiers: { beginner: 'Débutant', intermediate: 'Intermédiaire', pro: 'Professionnel' }, desc: { beginner: 'Je n’ai jamais joué de piano', intermediate: 'Je connais quelques notes, je joue un peu', pro: 'Je joue déjà, je veux progresser' }, groups: { D: 'Débutant', I: 'Intermédiaire', P: 'Professionnel', M: 'Maître' }, offer: 'Cinq échecs de suite. Veux-tu passer à plus facile ?', lit: 'Joue les touches allumées.', read: 'Lis le nom des notes et joue-les. Les touches s’allument après une erreur.', errors: 'Fausses notes', won: 'Bravo !', lost: 'Presque ! Réessaie.', retry: 'Réessayer' },
  es: { yours: 'Tu dificultad', level: 'Nivel', tiers: { beginner: 'Principiante', intermediate: 'Intermedio', pro: 'Profesional' }, desc: { beginner: 'Nunca he tocado el piano', intermediate: 'Conozco algunas notas y toco un poco', pro: 'Ya toco y quiero progresar' }, groups: { D: 'Principiante', I: 'Intermedio', P: 'Profesional', M: 'Maestro' }, offer: 'Cinco fallos seguidos. ¿Quieres algo más fácil?', lit: 'Toca las teclas iluminadas.', read: 'Lee el nombre de las notas y tócalas. Las teclas se iluminan tras un error.', errors: 'Notas falsas', won: '¡Muy bien!', lost: '¡Casi! Inténtalo otra vez.', retry: 'Reintentar' },
};
const lang = () => ((getLang() as string) in TEXT ? (getLang() as keyof typeof TEXT) : 'en');
export const tierText = () => TEXT[lang()];
export const exerciseTitle = (e: Exercise) => e.title[{ en: 0, fr: 1, es: 2 }[lang()]];
export const tierOf = (choice: string): Tier => (choice === 'advanced' ? 'pro' : choice === 'new' ? 'beginner' : 'intermediate');

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { tier: TIERS.includes(s.tier) ? s.tier : 'beginner', fails: Number(s.fails) || 0, games: s.games && typeof s.games === 'object' ? s.games : {} };
  } catch { return { tier: 'beginner', fails: 0, games: {} }; }
}
const save = (s: State) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } };

export const getTier = (): Tier => load().tier;
export function setTier(tier: Tier) {
  if (load().tier !== tier) save({ tier, fails: 0, games: {} });
}
export const resetDifficulty = () => save({ tier: 'beginner', fails: 0, games: {} });
export function gameLevel(game: number | string): number {
  const s = load();
  const level = Math.max(1, Math.round(s.games[game]?.level || START[s.tier]));
  return typeof game === 'number' ? Math.min(6, level) : level; // the games of the path have endless levels
}

/** Records a success or a failure; two wins raise a game by one level. */
export function reportResult(won: boolean, game?: number | string) {
  const s = load();
  if (game !== undefined) {
    const g = s.games[game] ?? { level: START[s.tier], wins: 0 };
    g.wins = won ? g.wins + 1 : 0;
    if (typeof game === 'string' ? won : g.wins >= 2 && g.level < 6) { g.level++; g.wins = 0; }
    s.games[game] = g;
  }
  s.fails = won ? 0 : s.fails + 1;
  const lower: Tier | null = s.tier === 'pro' ? 'intermediate' : s.tier === 'intermediate' ? 'beginner' : null;
  const offer = s.fails >= FAILS_BEFORE_OFFER && (lower !== null || (game !== undefined && s.games[game].level > 1));
  if (s.fails >= FAILS_BEFORE_OFFER) s.fails = 0;
  save(s);
  if (!offer) return;
  // let the result show before asking
  setTimeout(() => {
    if (!confirm(tierText().offer)) return;
    if (lower) return setTier(lower);
    const now = load();
    if (game !== undefined && now.games[game]) { now.games[game].level--; save(now); }
  }, 900);
}
