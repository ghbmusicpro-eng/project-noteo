/**
 * Progression: XP is earned from what you play (weighted by piece difficulty and quality),
 * and the top ranks also require mastering pieces of a given difficulty. All numbers are tunable.
 */
export type RankId = 'rookie' | 'apprentice' | 'intermediate' | 'advanced' | 'pro' | 'virtuoso' | 'maestro';

export interface Gate {
  /** number of mastered pieces of at least `minDifficulty` */
  pieces: number;
  minDifficulty: number;
  /** optional second requirement */
  extra?: { pieces: number; minDifficulty: number };
}

export interface RankDef {
  id: RankId;
  index: number;
  minXp: number;
  gate?: Gate;
}

export const RANKS: RankDef[] = [
  { id: 'rookie', index: 0, minXp: 0 },
  { id: 'apprentice', index: 1, minXp: 400 },
  { id: 'intermediate', index: 2, minXp: 1800, gate: { pieces: 1, minDifficulty: 3 } },
  { id: 'advanced', index: 3, minXp: 6000, gate: { pieces: 3, minDifficulty: 5 } },
  { id: 'pro', index: 4, minXp: 16000, gate: { pieces: 5, minDifficulty: 6, extra: { pieces: 1, minDifficulty: 7 } } },
  { id: 'virtuoso', index: 5, minXp: 38000, gate: { pieces: 8, minDifficulty: 7, extra: { pieces: 2, minDifficulty: 8 } } },
  { id: 'maestro', index: 6, minXp: 90000, gate: { pieces: 12, minDifficulty: 8, extra: { pieces: 3, minDifficulty: 9 } } },
];

export interface MasteredPiece { title: string; difficulty: number; date: string; accuracy: number }

export interface Profile {
  name: string;
  lang: 'en' | 'fr' | 'es';
  placement: RankId;
  xp: number;
  streak: number;
  bestStreak: number;
  lastDay: string;
  mastered: Record<string, MasteredPiece>;
  warmups: number;
  passages: number;
  activities?: Record<string, { attempts: number; correct: number; xp: number; level: number; lastDay: string }>;
  /** chosen avatar id (see ui/avatars.ts); empty until picked at the welcome screen */
  avatar?: string;
  /** age band picked at the welcome screen: '0-12', '13-15', '16-17' or '18+'. Kept on the device only. */
  age?: string;
}

export function newProfile(): Profile {
  return { name: 'Player', lang: 'en', placement: 'rookie', xp: 0, streak: 0, bestStreak: 0, lastDay: '', mastered: {}, warmups: 0, passages: 0 };
}

const rankIndex = (id: RankId) => RANKS.findIndex((r) => r.id === id);

export function gateProgress(g: Gate, p: Profile): { ok: boolean; have: number; need: number; extraHave?: number; extraNeed?: number } {
  const list = Object.values(p.mastered);
  const have = list.filter((m) => m.difficulty >= g.minDifficulty).length;
  const out: { ok: boolean; have: number; need: number; extraHave?: number; extraNeed?: number } = { ok: have >= g.pieces, have, need: g.pieces };
  if (g.extra) {
    const eh = list.filter((m) => m.difficulty >= g.extra!.minDifficulty).length;
    out.extraHave = eh; out.extraNeed = g.extra.pieces;
    out.ok = out.ok && eh >= g.extra.pieces;
  }
  return out;
}

/** Current rank: highest one whose XP and gate (unless covered by placement) are satisfied. */
export function computeRank(p: Profile): RankDef {
  const placementIdx = rankIndex(p.placement);
  let best = RANKS[0];
  for (const r of RANKS) {
    if (p.xp < r.minXp && r.index > placementIdx) break;
    const gateOk = !r.gate || r.index <= placementIdx || gateProgress(r.gate, p).ok;
    if (!gateOk) break;
    if (p.xp >= r.minXp || r.index <= placementIdx) best = r;
  }
  return best;
}

export interface RankProgress {
  rank: RankDef;
  next: RankDef | null;
  /** 0..1 within the current rank */
  fraction: number;
  /** sub-tier I, II or III */
  tier: 1 | 2 | 3;
  xpToNext: number;
  blockedByGate: boolean;
}

export function rankProgress(p: Profile): RankProgress {
  const rank = computeRank(p);
  const next = RANKS[rank.index + 1] ?? null;
  if (!next) return { rank, next: null, fraction: 1, tier: 3, xpToNext: 0, blockedByGate: false };
  const floor = Math.max(rank.minXp, 0);
  const span = next.minXp - floor;
  const raw = (p.xp - floor) / span;
  const gateOk = !next.gate || gateProgress(next.gate, p).ok;
  const fraction = Math.max(0, Math.min(gateOk ? 1 : 0.995, raw));
  const tier = (fraction < 1 / 3 ? 1 : fraction < 2 / 3 ? 2 : 3) as 1 | 2 | 3;
  return { rank, next, fraction, tier, xpToNext: Math.max(0, next.minXp - p.xp), blockedByGate: !gateOk && p.xp >= next.minXp };
}

// ---------------------------------------------------------------- XP rules
export function streakMultiplier(streak: number): number {
  return 1 + Math.min(0.25, streak * 0.02);
}

export interface AttemptXpInput {
  difficulty: number;
  passed: boolean;
  overall: number; // 0..1
  bars: number;
  tempoPct: number; // 0.5..1.2
  streak: number;
}

export function xpForAttempt(a: AttemptXpInput): number {
  const base = 8 + 5 * a.difficulty;
  const size = 0.7 + 0.15 * Math.min(4, Math.max(0.5, a.bars));
  const quality = 0.5 + 0.5 * Math.max(0, Math.min(1, a.overall));
  const tempo = Math.max(0.4, Math.min(1.15, a.tempoPct));
  const gain = base * size * quality * tempo * (a.passed ? 1 : 0.2);
  return Math.round(gain * streakMultiplier(a.streak));
}

export function xpForMastery(difficulty: number, accuracy: number): number {
  return Math.round(60 * Math.pow(Math.max(1, difficulty), 1.4) * (0.8 + 0.4 * Math.max(0, Math.min(1, accuracy))));
}

export function xpForWarmup(clean: boolean): number { return clean ? 15 : 8; }

/** The streak to show: it is lost once a whole day went by without playing. */
export function liveStreak(p: Profile, today: string): number {
  const y = new Date(today + 'T00:00:00Z');
  y.setUTCDate(y.getUTCDate() - 1);
  return p.lastDay === today || p.lastDay === y.toISOString().slice(0, 10) ? p.streak : 0;
}

export function touchStreak(p: Profile, today: string): Profile {
  if (p.lastDay === today) return p;
  const y = new Date(today + 'T00:00:00Z');
  y.setUTCDate(y.getUTCDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const streak = p.lastDay === yesterday ? p.streak + 1 : 1;
  return { ...p, streak, bestStreak: Math.max(p.bestStreak, streak), lastDay: today };
}

export function addXp(p: Profile, amount: number): { profile: Profile; rankUp: RankDef | null } {
  const before = computeRank(p);
  const next = { ...p, xp: p.xp + Math.max(0, Math.round(amount)) };
  const after = computeRank(next);
  return { profile: next, rankUp: after.index > before.index ? after : null };
}

export function masterPiece(p: Profile, id: string, info: MasteredPiece): { profile: Profile; xp: number; first: boolean } {
  const prev = p.mastered[id];
  const first = !prev;
  const keep = prev && prev.accuracy >= info.accuracy ? prev : info;
  return {
    profile: { ...p, mastered: { ...p.mastered, [id]: keep } },
    xp: first ? xpForMastery(info.difficulty, info.accuracy) : Math.round(xpForMastery(info.difficulty, info.accuracy) * 0.1),
    first,
  };
}

/** Self-declared starting point. Pro and above must be earned. */
export function placementProfile(level: 'new' | 'some' | 'intermediate' | 'advanced', base: Profile = newProfile()): Profile {
  const map = { new: ['rookie', 0], some: ['apprentice', 400], intermediate: ['intermediate', 1800], advanced: ['advanced', 6000] } as const;
  const [placement, xp] = map[level];
  return { ...base, placement, xp: Math.max(base.xp, xp) };
}

/** Assistance and strictness suggested for a rank (the player can override). */
export interface Assist {
  presetId: RankId;
  showNoteNames: boolean;
  waitMode: boolean;
  metronome: boolean;
  fallingNotes: boolean;
  defaultChunk: 'auto' | 1 | 2;
  passesRequired: number;
}

export function assistFor(rank: RankId): Assist {
  const i = rankIndex(rank);
  return {
    presetId: rank,
    showNoteNames: i <= 1,
    waitMode: i === 0,
    metronome: i >= 1,
    fallingNotes: i <= 2,
    defaultChunk: i <= 1 ? 1 : 'auto',
    passesRequired: i <= 1 ? 1 : i <= 3 ? 2 : 3,
  };
}
