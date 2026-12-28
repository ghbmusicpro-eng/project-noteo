/** Every level of the path, played to the end by an automatic player that always answers right: each one can be won. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const played: { midi: number; vel: number }[] = [];
let options: { ok: boolean }[] = [];
vi.mock('../src/io/audio', async (real) => ({ ...(await real<object>()), playNote: (midi: number, _at: number, _dur: number, vel = 0.6) => { played.push({ midi, vel }); }, click: () => {}, stopSequence: () => {} }));
vi.mock('../src/ui/sfx', () => ({ sfx: () => {} }));
vi.mock('../src/ui/confetti', () => ({ confetti: () => {} }));
vi.mock('../src/ui/play', async (real) => {
  const m = await real<typeof import('../src/ui/play')>();
  return { ...m, cards: (...a: Parameters<typeof m.cards>) => { options = a[0]; return m.cards(...a); } };
});

import { WORLDS, LAST, PER_WORLD, askList, levelAt, finishLevel, loadProgress, eased, noteAnswer, startFrom } from '../src/core/worlds';
import { EXERCISES } from '../src/core/exercises';
import { openGame, openLesson } from '../src/ui/games';
import { GAME_IDS } from '../src/core/journey';
import { openTip } from '../src/ui/tips';
import { tilesGame } from '../src/ui/tiles';
import { levelTitle } from '../src/ui/pages';
import { setLang } from '../src/i18n/strings';
import { cards, playRounds, type GameView } from '../src/ui/play';

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (name: string) => (LETTERS[name[0]] + (name.includes('♯') ? 1 : 0) - (name.includes('♭') ? 1 : 0) + 12) % 12;
const BEATS: Record<string, number> = { 'Whole note': 4, 'Dotted half': 3, 'Half note': 2, 'Dotted quarter': 1.5, 'Quarter note': 1, 'Eighth note': 0.5, Sixteenth: 0.25 };
const KINDS: Record<string, number[]> = { major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], augmented: [0, 4, 8] };
const VEL = [0.12, 0.28, 0.42, 0.58, 0.78, 1], SETS: Record<number, number[]> = { 3: [1, 3, 5], 4: [0, 1, 3, 4], 6: [0, 1, 2, 3, 4, 5] };

function fakeInputs() {
  const on = new Set<(m: number, t: number, v: number) => void>(), off = new Set<(m: number) => void>();
  return {
    on: (f: (m: number, t: number, v: number) => void) => { on.add(f); return () => on.delete(f); }, onOff: (f: (m: number) => void) => { off.add(f); return () => off.delete(f); },
    emit: (m: number) => [...on].forEach((f) => f(m, 0, 0.7)), release: (m: number) => [...off].forEach((f) => f(m)),
  };
}
type Fake = ReturnType<typeof fakeInputs>;
const $ = (s: string) => document.querySelector<HTMLElement>(s), $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];

/** One action of the perfect player, looking at the screen like a person would. */
function act(inputs: Fake, seen: { from: number }) {
  const go = $('.pl-panel:not([hidden]) button'); if (go) { expect($('.pl-panel')!.className).toContain('good'); go.click(); seen.from = played.length; return; }
  if ($('.pl-loud')) {
    const last = played.slice(seen.from).pop(); if (!last) return;
    const range = $('.pl-slide input') as HTMLInputElement, set = SETS[+range.max + 1];
    range.value = String(set.reduce((b, k, i) => (Math.abs(VEL[k] - last.vel) < Math.abs(VEL[set[b]] - last.vel) ? i : b), 0)); range.dispatchEvent(new Event('input')); $('.pl-go')!.click(); return;
  }
  if ($('.pl-fill')) {
    const list = $$('.pl-foot .pl-card'), v = list.map((c) => BEATS[c.querySelector('small')!.textContent!]), target = parseFloat($('.pl-says')!.textContent!.split('=')[1]);
    for (let mask = 1; mask < 1 << v.length; mask++) if (Math.abs(v.reduce((a, x, i) => a + (mask & (1 << i) ? x : 0), 0) - target) < 1e-6) { list.forEach((c, i) => { if (mask & (1 << i)) c.click(); }); break; }
    $('.pl-go')!.click(); return;
  }
  if ($('.pl-cards.pairs')) {
    const right = $$('.pl-cards.pairs .pl-card[aria-label]:not(.ok)')[0]; if (!right) return;
    right.click(); const m = played[played.length - 1].midi;
    $$('.pl-cards.pairs .pl-card:not([aria-label]):not(.ok)').find((c) => pitch(c.textContent!) === m % 12)!.click(); return;
  }
  const list = $$('.pl-cards .pl-card'); if (list.length) { list[options.findIndex((o) => o.ok)].click(); $('.pl-check .pl-go')!.click(); return; }
  if ($('.pl-stairs')) { const root = pitch($('.pl-sub')!.textContent!.split(': ')[1]), i = $$('.pl-stairs i.ok').length; if (i < 8) press(inputs, 60 + ((root + [0, 2, 4, 5, 7, 9, 11, 12][i]) % 12)); return; }
  const wish = $('.pl-bubble em')?.textContent; if (wish) { const [name, kind] = wish.split(' '), chips = $$('.pl-chip'), i = chips.findIndex((c) => c.textContent === '?'); if (i >= 0) press(inputs, 60 + ((pitch(name) + KINDS[kind][i]) % 12)); return; }
  const expect0 = $('.tl-keys .key.expect'); if (expect0) { expect0.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); expect0.dispatchEvent(new MouseEvent('pointerup', { bubbles: true })); return; }
  if ($('.pl-foot .pl-go')) { $('.pl-foot .pl-go')!.click(); return; }
  if ($('.tl-keys') && $('.pl-listen')) { // dictation and repeat: play what was heard
    const shown = $$('.pl-chip.ok').length || ($('.pl-stave') ? $$('.pl-stave svg text').filter((x) => /^[A-G][♯♭]?$/.test(x.textContent!)).length : 0), total = $$('.pl-chip').length || $$('.pl-stave svg text').filter((x) => x.textContent === '?').length + shown;
    const heard = played.slice(seen.from); if (heard.length >= total && shown < total) press(inputs, heard[shown].midi);
  }
}
const press = (inputs: Fake, m: number) => { inputs.emit(m); inputs.release(m); };

async function win(n: number): Promise<{ won: boolean | null; time: number }> {
  let won: boolean | null = null, time = 0;
  const l = levelAt(n), inputs = fakeInputs(), seen = { from: played.length }, ctx = { inputs: inputs as never, award: () => {}, back: () => {}, onEnd: (w: boolean) => { won = w; }, level: 1 };
  const view: GameView = l.kind === 'tip' ? openTip(l.tip, ctx) : l.kind === 'lesson' ? openLesson(askList(n), ctx) : l.kind === 'song' ? openGame(l.game, { ...ctx, level: l.level }) : tilesGame({ steps: EXERCISES.find((e) => l.kind === 'exercise' && e.id === l.ex)!.notes, inputs: inputs as never, onBack: () => {}, onEnd: ctx.onEnd });
  document.body.replaceChildren(view.el);
  await Promise.resolve(); // the first question is drawn in a microtask
  vi.advanceTimersByTime(20);
  if (view.due) $('.tl-over button')!.click();
  while (won === null && time < 300000) {
    const step = view.due ? 16 : 120;
    vi.advanceTimersByTime(step); time += step;
    if (view.due) for (const m of new Set(view.due())) press(inputs, m); else act(inputs, seen);
  }
  view.stop();
  return { won, time };
}

beforeEach(() => {
  localStorage.clear(); setLang('en');
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
  vi.stubGlobal('ResizeObserver', class { constructor(private f: () => void) {} observe() { setTimeout(this.f, 0); } disconnect() {} });
  const pen = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => pen as never);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(560);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the path of worlds', () => {
  it('has ten worlds of twelve levels, each with a name in the three languages', () => {
    expect(WORLDS.map((w) => w.levels.length)).toEqual(Array(10).fill(PER_WORLD));
    for (const lang of ['en', 'fr', 'es'] as const) { setLang(lang); for (let n = 0; n < LAST + 24; n++) expect(levelTitle(levelAt(n)).length, `${lang} ${n + 1}`).toBeGreaterThan(1); }
  });
  WORLDS.forEach((w, k) => it(`every level of world ${k + 1} can be won: ${w.title[0]}`, async () => {
    for (const [i, l] of w.levels.entries()) if (l.kind !== 'note' && l.kind !== 'score') expect((await win(k * PER_WORLD + i)).won, `level ${k * PER_WORLD + i + 1} ${JSON.stringify(l)}`).toBe(true);
  }, 60000));
  it('endless levels can be won too', async () => { for (let n = LAST; n < LAST + 24; n++) expect((await win(n)).won, `level ${n + 1} ${JSON.stringify(levelAt(n))}`).toBe(true); }, 60000);
});

describe('a lesson', () => {
  it('brings back a wrong question at the end, then shows points, precision and time', async () => {
    const asked: number[] = [], marks: [number, boolean][] = []; let won: boolean | null = null, xp = 0;
    const view = playRounds({ inputs: fakeInputs() as never, award: (x) => { xp += x; }, back: () => {}, onEnd: (w) => { won = w; }, onAnswer: (i, ok) => marks.push([i, ok]), level: 1 }, 3,
      (i) => ({ title: `Q${i}`, build: (t) => { asked.push(i); t.foot.append(cards([{ label: 'yes', ok: true }, { label: 'no', ok: false }], (ok) => t.done(ok, 'yes'))); } }));
    document.body.replaceChildren(view.el); await Promise.resolve();
    const answer = (k: number) => { const go = $('.pl-check .pl-go') as HTMLButtonElement; expect(go.disabled).toBe(true); $$('.pl-card')[k].click(); go.click(); $('.pl-panel button')!.click(); };
    answer(1); answer(0); expect(parseFloat($('.pl-bar i')!.style.width)).toBeCloseTo(33.3, 0); answer(0);
    expect(won).toBe(null); $('.pl-check .pl-go')!.click(); // "let's fix your mistakes"
    answer(0);
    expect([asked, won, xp, marks]).toEqual([[0, 1, 2, 0], true, 15, [[0, false], [1, true], [2, true], [0, true]]]);
    expect($$('.pl-stat b').map((b) => b.textContent)).toEqual(['+15', '75 %', '0:00']);
  });
  it('mixes its own kinds of questions with two from earlier lessons, first the ones that went wrong', () => {
    for (let n = 0; n < LAST + 24; n++) { const l = levelAt(n), list = askList(n); if (l.kind !== 'lesson') { expect(list).toEqual([]); continue; }
      expect(list.length).toBeGreaterThanOrEqual(5); expect(list.length).toBeLessThanOrEqual(11); expect(list.every((a) => GAME_IDS.includes(a.game) && a.level >= 0)).toBe(true); expect(l.games.every((g) => list.some((a) => a.game === g))).toBe(true); }
    for (let i = 0; i < 3; i++) noteAnswer('measure', false);
    for (let i = 0; i < 10; i++) expect(askList(61).some((a) => a.game === 'measure')).toBe(true);
  });
});

describe('progress on the path', () => {
  it('moves forward, gets easier after two failures and harder when a level is played again', () => {
    expect(loadProgress().at).toBe(0);
    finishLevel(0, true); expect(loadProgress().at).toBe(1);
    expect(eased(1, 4)).toBe(4); finishLevel(1, false); finishLevel(1, false); expect(eased(1, 4)).toBe(3);
    finishLevel(0, false); expect(loadProgress().fails).toBe(2); // a passed level played again never slows the player down
    finishLevel(1, true); expect(eased(1, 4)).toBe(5); expect(loadProgress()).toMatchObject({ at: 2, fails: 0 });
  });
  it('starts further for someone who had already passed steps of the old path, once', () => {
    startFrom(7); expect(loadProgress().at).toBe(7); startFrom(20); expect(loadProgress().at).toBe(7);
  });
});
