/**
 * Home and learning path in one screen: a big "Continue" button, then the steps in order,
 * with the daily goal and the day streak. Tablet: right column below. Phone: one column.
 */
import { h } from './dom';
import { getLang } from '../i18n/strings';
import { dailyXp } from './home';
import { levelInfo, levelStars } from './levels';
import { gameTitle } from './games';
import { noteName } from '../core/analysis';
import type { Step } from '../core/journey';

const S = {
  en: { cont: 'Continue', start: 'Start', path: 'Path', profile: 'Profile', first: 'First steps', piece: 'Your piece', review: 'Review · {x}', warm: 'Play the scale', game: 'Game · {x}', imp: 'Bring your piece', bars: 'bars {x}', whole: 'The whole piece', goal: 'Daily goal', streak: '{n} days' },
  fr: { cont: 'Continuer', start: 'Commencer', path: 'Chemin', profile: 'Profil', first: 'Premiers pas', piece: 'Ton morceau', review: 'Révision · {x}', warm: 'Joue la gamme', game: 'Jeu · {x}', imp: 'Apporte ton morceau', bars: 'mesures {x}', whole: 'Le morceau en entier', goal: 'Objectif du jour', streak: '{n} jours' },
  es: { cont: 'Continuar', start: 'Empezar', path: 'Camino', profile: 'Perfil', first: 'Primeros pasos', piece: 'Tu pieza', review: 'Repaso · {x}', warm: 'Toca la escala', game: 'Juego · {x}', imp: 'Trae tu pieza', bars: 'compases {x}', whole: 'La pieza entera', goal: 'Objetivo del día', streak: '{n} días' },
};
const tr = () => S[(getLang() as keyof typeof S) in S ? (getLang() as keyof typeof S) : 'en'];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const OFF = [0, 70, 110, 70, 0, -70, -110, -70];

function stepLabel(s: Step): string {
  const L = tr();
  if (s.kind === 'lesson') return fill(L.review, { x: levelInfo()[s.lesson].title });
  if (s.kind === 'passage') return fill(L.bars, { x: s.passage.label });
  if (s.kind === 'game') return fill(L.game, { x: gameTitle(s.game) });
  if (s.kind === 'keys') return [60, 62, 64, 65, 67].slice(0, s.count).map((m) => noteName(m % 12, 0)).join(' ');
  return { warm: L.warm, import: L.imp, whole: L.whole }[s.kind];
}

export interface PathCtx {
  today: string; streak: number; goal: number;
  steps: Step[]; current: Step | undefined;
  onStep: (s: Step) => void; onPath: () => void; onProfile: () => void;
}

export function pathScreen(c: PathCtx): HTMLElement {
  const L = tr(), stars = levelStars();
  const img = (n: string, cls = '') => h('img', { src: `./noteo/${n}.svg`, alt: '', class: cls });
  const node = (k: number, state: 'done' | 'current' | 'locked' | 'open', label: string, onclick: () => void) => {
    const shift = { transform: `translateX(${OFF[k % OFF.length]}px)` };
    const b = h('button', { class: `pt-node ${state}`, style: shift, disabled: state === 'locked', 'aria-label': label, onclick },
      state === 'done' ? img('star-g') : state === 'locked' ? img('lock-g') : img('i-play'));
    const wrap = h('div', { class: 'pt-step' }, b, h('small', { class: 'pt-lbl', style: shift }, label));
    if (state === 'current') { wrap.prepend(h('div', { class: 'pt-start', style: shift }, L.start)); wrap.append(img('mascot-wave', 'pt-noto')); }
    return wrap;
  };
  const path = h('div', { class: 'pt-path' }, h('div', { class: 'pt-unit' }, h('b', {}, L.first)));
  let pieceId = '';
  c.steps.forEach((s, k) => {
    if ((s.kind === 'passage' || s.kind === 'whole') && s.piece.id !== pieceId) {
      pieceId = s.piece.id;
      path.append(h('div', { class: 'pt-unit piece' }, h('small', {}, L.piece), h('b', {}, s.piece.title)));
    }
    const locked = s.kind === 'lesson' && s.lesson > 0 && !((stars[s.lesson - 1] ?? 0) > 0);
    const state = s.done ? 'done' : s === c.current ? 'current' : locked ? 'locked' : 'open';
    path.append(node(k, state, stepLabel(s), () => c.onStep(s)));
  });
  const next = c.current;
  const cont = next
    ? h('button', { class: 'nt-btn orange big', onclick: () => c.onStep(next) }, h('span', {}, L.cont),
        h('small', {}, (next.kind === 'passage' || next.kind === 'whole' ? next.piece.title + ' · ' : '') + stepLabel(next) + ' ›'))
    : null;
  const navBtn = (icon: string, label: string, on: boolean, fn: () => void) =>
    h('button', { class: 'pt-navbtn' + (on ? ' on' : ''), onclick: fn, 'aria-current': on ? 'page' : undefined }, img(icon), h('span', {}, label));
  const xp = dailyXp()[c.today] ?? 0;
  return h('div', { class: 'pt' },
    h('nav', { class: 'pt-side', 'aria-label': 'Noteo' }, navBtn('i-learn', L.path, true, c.onPath), navBtn('i-user', L.profile, false, c.onProfile)),
    h('main', { class: 'pt-main' }, cont, path),
    h('aside', { class: 'pt-right' },
      h('div', { class: 'pt-pills' }, h('span', { class: 'nt-pill sun' }, img('flame-g'), fill(L.streak, { n: c.streak }))),
      h('section', { class: 'nt-card' }, h('p', { class: 'nt-kicker' }, L.goal),
        h('div', { class: 'pt-quest' }, h('div', { class: 'nt-cardhead' }, h('b', {}, `${xp} / ${c.goal} XP`)), h('div', { class: 'nt-bar sun' }, h('i', { style: { width: `${Math.min(100, (xp / c.goal) * 100)}%` } }))))));
}
