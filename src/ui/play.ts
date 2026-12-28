/**
 * The frame shared by the question games: progress bar and lives on top, the question on Noto's stage, then cards or a
 * piano at the bottom, and a panel that explains each answer. A game only describes its rounds (see games.ts).
 */
import './tiles.css';
import { h } from './dom';
import type { Inputs } from '../io/inputs';
import { PianoView } from './keyboard';
import { sfx } from './sfx';
import { confetti } from './confetti';
import { say } from './stave';

/** due: the keys to press right now, for the automatic player of tests/worlds.test.ts. */
export interface GameView { el: HTMLElement; stop: () => void; due?: () => number[] }
export interface GameCtx { inputs: Inputs; award: (xp: number) => void; back: () => void; onEnd?: (won: boolean) => void; /** Told after each question of a lesson: its place, and whether it was right the first time. */ onAnswer?: (i: number, ok: boolean) => void; level: number; bass?: boolean }
export type Mood = 'mascot-happy' | 'mascot-think' | 'mascot-wave' | 'mascot-phones' | 'mascot-crown' | 'mascot-piano' | 'mascot-sleepy' | 'cheer-g' | 'oops-g';
export interface Table {
  stage: HTMLElement; foot: HTMLElement;
  /** Closes the round: what was right, and the trick to find it next time. */
  done: (ok: boolean, title: string, tip?: string | Node) => void;
  /** One mistake inside a round: a life is lost and the round goes on. Returns false when no life is left. */
  miss: () => boolean;
  /** Goes on without a panel: used by the lessons. */
  next: () => void;
  later: (ms: number, f: () => void) => void;
  piano: (low: number, high: number, onKey: (midi: number, velocity: number) => void) => PianoView;
  noto: (mood: Mood, size?: number) => HTMLImageElement;
}
export interface Round { title: string; sub?: string; build: (t: Table) => void }
export const LIVES = 5;

export const noto = (mood: Mood, size = 110): HTMLImageElement => h('img', { src: `./noteo/${mood}.svg`, alt: '', class: 'pl-noto', style: { width: `${size}px` } }) as HTMLImageElement;
export const bubble = (html: string): HTMLElement => { const b = h('div', { class: 'pl-bubble' }); b.innerHTML = html; return b; };
export const listenButton = (play: () => void, label = say('Listen again', 'Réécouter', 'Escuchar otra vez')): HTMLElement => h('button', { class: 'pl-listen', onclick: play }, h('img', { src: './noteo/i-volume.svg', alt: '', width: 20, height: 20 }), label);
export const staveBox = (svg: string): HTMLElement => { const b = h('div', { class: 'pl-stave' }); b.innerHTML = svg; return b; };
/** The button at the bottom of a question. */
export const checkBar = (button: HTMLElement): HTMLElement => h('div', { class: 'pl-check' }, button);
/** Cards of answers: pick one, then "Check". The right one turns green, a wrong pick turns red. */
export function cards(options: { label: string | Node; ok: boolean }[], onPick: (ok: boolean, i: number) => void, look = ''): HTMLElement {
  const box = h('div', { class: `pl-cards ${look}`, role: 'radiogroup' });
  let sel = -1;
  const go = h('button', { class: 'pl-go', disabled: true, onclick: () => {
    if (sel < 0 || box.classList.contains('off')) return;
    box.classList.add('off'); go.disabled = true;
    [...box.children].forEach((c, k) => { c.classList.remove('sel'); if (options[k].ok) c.classList.add('ok'); else if (k === sel) c.classList.add('ko'); });
    onPick(options[sel].ok, sel);
  } }, say('Check', 'Vérifier', 'Comprobar'));
  options.forEach((o, i) => box.append(h('button', { class: 'pl-card', role: 'radio', 'aria-checked': 'false', onclick: () => {
    if (box.classList.contains('off')) return;
    sel = i; go.disabled = false;
    [...box.children].forEach((c, k) => { c.classList.toggle('sel', k === i); c.setAttribute('aria-checked', String(k === i)); });
  } }, typeof o.label === 'string' ? h('span', {}, o.label) : o.label)));
  return h('div', {}, box, checkBar(go));
}

/** What the end of a lesson says: points, precision and time. Shared by the questions and by the songs (tiles.ts). */
export interface Result { won: boolean; right: number; wrong: number; seconds: number; /** a "Noto's trick": nothing to mark */ trick?: boolean }
export const xpFor = (r: Result): number => (!r.won ? 0 : r.trick ? 10 : r.wrong ? 15 : 20);
export function summary(r: Result, o: { next: () => void; again: () => void; quit: () => void }): HTMLElement {
  const tile = (look: string, title: string, value: string) => h('div', { class: `pl-stat ${look}` }, h('small', {}, title), h('b', {}, value));
  const precision = Math.round((100 * r.right) / Math.max(1, r.right + r.wrong)), time = `${Math.floor(r.seconds / 60)}:${String(Math.floor(r.seconds % 60)).padStart(2, '0')}`;
  return h('div', { class: 'pl-end' }, noto(r.won ? 'mascot-crown' : 'oops-g', 150), h('h2', {}, !r.won ? say('No lives left', 'Plus de vies', 'Sin vidas') : r.trick ? say('Now you know the trick!', 'Tu connais le truc !', '¡Ya sabes el truco!') : r.wrong ? say('Lesson complete!', 'Leçon terminée !', '¡Lección completada!') : say('Perfect lesson!', 'Leçon parfaite !', '¡Lección perfecta!')),
    r.trick ? h('p', { class: 'pl-sub' }, `+${xpFor(r)} XP`) : r.won ? h('div', { class: 'pl-stats' }, tile('xp', 'XP', `+${xpFor(r)}`), tile('good', say('Precision', 'Précision', 'Precisión'), `${precision} %`), tile('time', say('Time', 'Temps', 'Tiempo'), time)) : h('p', { class: 'pl-sub' }, say('Try again, you are close.', 'Réessaie, tu y es presque.', 'Inténtalo otra vez, ya casi.')),
    h('button', { class: 'pl-go', onclick: r.won ? o.next : o.again }, r.won ? say('Continue', 'Continuer', 'Continuar') : say('Try again', 'Réessayer', 'Reintentar')),
    r.won ? '' : h('button', { class: 'pl-plain', onclick: o.quit }, say('Quit', 'Quitter', 'Salir')));
}

/** A cursor with one stop per mark, used for the age and the loudness. */
export function slider(marks: string[], at: number, label: string, onMove: (i: number) => void, look = ''): HTMLElement {
  const last = marks.length - 1, place = () => range.style.setProperty('--at', `${(+range.value / last) * 100}%`);
  const range = h('input', { type: 'range', min: '0', max: String(last), step: '1', value: String(at), 'aria-label': label, oninput: () => { place(); onMove(+range.value); } }) as HTMLInputElement;
  place();
  return h('div', { class: `pl-slide ${look}` }, range, h('div', { 'aria-hidden': 'true' }, ...marks.map((m) => h('span', {}, m))));
}

/**
 * A lesson: count questions with five lives. A question answered wrong comes back at the end, and the bar moves only on
 * right answers. counted: false for a "Noto's trick" lesson, which has no lives and cannot be lost.
 */
export function playRounds(ctx: GameCtx, count: number, make: (i: number) => Round, counted = true): GameView {
  let asked = 0, solved = 0, lives = LIVES, right = 0, wrong = 0, combo = 0, start = performance.now(), told = false, stopRound = () => {};
  let missed: { round: Round; i: number }[] = [];
  const bar = h('i', {}), hearts = h('span', { class: 'tl-hearts', role: 'img' }), streak = h('div', { class: 'pl-combo', 'aria-live': 'polite' });
  const stage = h('div', { class: 'tl-mid pl-stage' }), foot = h('div', { class: 'pl-foot' }), panel = h('div', { class: 'pl-panel', role: 'status', hidden: true });
  const leave = () => { stop(); ctx.back(); };
  const el = h('div', { class: 'tl pl' }, h('div', { class: 'tl-top' }, h('button', { onclick: leave, 'aria-label': say('Quit', 'Quitter', 'Salir') }, h('img', { src: './noteo/i-x.svg', alt: '', width: 24, height: 24 })), h('div', { class: 'pl-bar' }, bar), counted ? hearts : ''), streak, stage, foot, panel);
  const paint = () => {
    bar.style.width = `${(solved / count) * 100}%`;
    hearts.replaceChildren(...Array.from({ length: LIVES }, (_, k) => h('span', { class: k < lives ? 'on' : '' }, '♥')));
    hearts.setAttribute('aria-label', `${say('Lives', 'Vies', 'Vidas')} ${lives} / ${LIVES}`);
  };
  const clear = () => { stopRound(); panel.hidden = true; foot.replaceChildren(); foot.className = 'pl-foot'; };
  function next() {
    clear(); paint();
    if (solved >= count) return end(true);
    if (asked < count) { const i = asked++; return ask(make(i), i); }
    if (!told) { // like a teacher: first a word, then the questions that went wrong
      told = true;
      stage.replaceChildren(h('div', { class: 'pl-end' }, noto('mascot-think', 140), h('h2', {}, say('Let’s fix your mistakes', 'On corrige tes erreurs', 'Corrijamos tus errores')), h('p', { class: 'pl-sub' }, say('One more try, and it will stick.', 'Encore un essai, et ça va rentrer.', 'Un intento más y lo tendrás.'))));
      foot.append(checkBar(h('button', { class: 'pl-go', onclick: next }, say('Continue', 'Continuer', 'Continuar'))));
      return;
    }
    const again = missed.shift()!; ask(again.round, again.i);
  }
  function ask(r: Round, i: number) {
    const timers: number[] = [], offs: (() => void)[] = [];
    let open = true, slips = 0;
    stopRound = () => { open = false; timers.forEach(clearTimeout); offs.forEach((f) => f()); };
    stage.replaceChildren(h('h2', {}, r.title), r.sub ? h('p', { class: 'pl-sub' }, r.sub) : '');
    const fail = () => { sfx('wrong'); lives--; wrong++; combo = 0; paint(); };
    const table: Table = {
      stage, foot, noto, next: () => { if (open) { right++; solved++; next(); } },
      later: (ms, f) => { timers.push(window.setTimeout(() => { if (open && el.isConnected) f(); }, ms)); },
      miss: () => { fail(); slips++; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); if (lives <= 0) { ctx.onAnswer?.(i, false); stopRound(); window.setTimeout(() => end(false), 700); return false; } return true; },
      done: (ok, title, tip) => {
        if (!open) return;
        open = false; offs.forEach((f) => f()); timers.forEach(clearTimeout);
        ctx.onAnswer?.(i, ok && !slips);
        if (ok) { sfx('right'); right++; solved++; combo = slips ? 0 : combo + 1; paint(); if (counted && combo && combo % 5 === 0) cheer(combo); } else { fail(); missed.push({ round: r, i }); }
        panel.className = `pl-panel ${ok ? 'good' : 'bad'}`;
        panel.replaceChildren(h('b', {}, ok ? `✓ ${title}` : say('Right answer: ', 'Bonne réponse : ', 'Respuesta correcta: ') + title), tip ? (typeof tip === 'string' ? h('p', {}, tip) : tip) : '',
          h('button', { onclick: () => { if (lives <= 0) return end(false); next(); } }, say('Continue', 'Continuer', 'Continuar')));
        panel.hidden = false;
        (panel.lastElementChild as HTMLElement).focus({ preventScroll: true });
      },
      piano: (low, high, onKey) => {
        const holder = h('div', {});
        foot.className = 'tl-keys'; foot.replaceChildren(holder);
        const view = new PianoView(holder, low, high, (m) => ctx.inputs.emit(m), high - low + 1, (m) => ctx.inputs.release(m));
        offs.push(ctx.inputs.on((m, _t, v) => { view.press(m); if (open) onKey(m, v); }), ctx.inputs.onOff((m) => view.release(m)));
        return view;
      },
    };
    r.build(table);
  }
  function cheer(n: number) { streak.textContent = say(`${n} in a row!`, `${n} d’affilée !`, `¡${n} seguidas!`); streak.classList.remove('on'); void streak.offsetWidth; streak.classList.add('on'); }
  function end(won: boolean) {
    clear();
    const r: Result = { won, right, wrong, seconds: (performance.now() - start) / 1000, trick: !counted };
    if (won) { sfx('level-passed'); confetti(); ctx.award(xpFor(r)); }
    ctx.onEnd?.(won);
    stage.replaceChildren(summary(r, { next: leave, quit: leave, again: () => { asked = solved = right = wrong = combo = 0; lives = LIVES; missed = []; told = false; start = performance.now(); next(); } }));
  }
  function stop() { stopRound(); }
  paint();
  queueMicrotask(next);
  return { el, stop };
}
