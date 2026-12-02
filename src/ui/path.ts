/**
 * Learning path (mockup page 4): side nav (PC), a winding path of lessons under unit banners,
 * imported pieces as lessons of 2-4 bars, and a right column with stat pills, daily quests,
 * rank card and a mascot tip. Tablet: icon side nav, right column below. Phone: one column.
 */
import { h } from './dom';
import { getLang } from '../i18n/strings';
import { dailyXp } from './home';
import { levelInfo, levelStars } from './levels';
import { splitPassages, type Passage } from '../core/passages';
import type { Piece } from '../core/types';

const S = {
  en: { unit: 'Unit {n}', piece: 'Your piece', bars: 'bars {x}', start: 'Start', nav: ['Learn', 'Games', 'Pieces', 'Warm-up', 'Profile', 'Settings'], quests: 'Daily quests', q: ['Earn 10 XP', 'Earn 30 XP', 'Earn 50 XP'], rank: 'Your rank', tip: 'Tip: short daily sessions beat one long one. Five minutes is enough!', streak: '{n} days', hearts: 'Hearts' },
  fr: { unit: 'Unité {n}', piece: 'Ton morceau', bars: 'mesures {x}', start: 'Commencer', nav: ['Apprendre', 'Jeux', 'Morceaux', 'Échauffement', 'Profil', 'Réglages'], quests: 'Quêtes du jour', q: ['Gagne 10 XP', 'Gagne 30 XP', 'Gagne 50 XP'], rank: 'Ton rang', tip: 'Astuce : un peu chaque jour vaut mieux qu’une longue séance. Cinq minutes suffisent !', streak: '{n} jours', hearts: 'Cœurs' },
  es: { unit: 'Unidad {n}', piece: 'Tu pieza', bars: 'compases {x}', start: 'Empezar', nav: ['Aprender', 'Juegos', 'Piezas', 'Calentamiento', 'Perfil', 'Ajustes'], quests: 'Misiones del día', q: ['Gana 10 XP', 'Gana 30 XP', 'Gana 50 XP'], rank: 'Tu rango', tip: 'Consejo: un poco cada día vale más que una sesión larga. ¡Cinco minutos bastan!', streak: '{n} días', hearts: 'Corazones' },
};
const tr = () => S[(getLang() as keyof typeof S) in S ? (getLang() as keyof typeof S) : 'en'];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const ICON = ['i-learn', 'i-games', 'i-score', 'i-warm', 'i-user', 'i-sliders'];
const OFF = [0, 70, 110, 70, 0, -70, -110, -70];

export interface PathCtx {
  today: string; streak: number; xp: number; rankLabel: string; rankPct: number;
  pieces: Piece[]; mastered: (id: string) => boolean;
  onLevel: (i: number) => void; onPassage: (p: Piece, pass: Passage) => void;
  nav: (() => void)[]; // learn, games, pieces, warm-up, profile, settings
}

export function pathScreen(c: PathCtx): HTMLElement {
  const L = tr(), info = levelInfo(), stars = levelStars();
  const img = (n: string, cls = '') => h('img', { src: `./noteo/${n}.svg`, alt: '', class: cls });
  const node = (k: number, state: 'done' | 'current' | 'locked' | 'open', label: string, onclick: () => void, star = 0) => {
    const b = h('button', { class: `pt-node ${state}`, style: { transform: `translateX(${OFF[k % OFF.length]}px)` }, disabled: state === 'locked', 'aria-label': label, onclick },
      state === 'done' ? img('star-g') : state === 'locked' ? img('lock-g') : img('i-play'));
    const wrap = h('div', { class: 'pt-step' }, b, h('small', { class: 'pt-lbl', style: { transform: `translateX(${OFF[k % OFF.length]}px)` } }, label + (star ? ' ' + '★'.repeat(star) : '')));
    if (state === 'current') { wrap.prepend(h('div', { class: 'pt-start', style: { transform: `translateX(${OFF[k % OFF.length]}px)` } }, L.start)); wrap.append(img('mascot-wave', 'pt-noto')); }
    return wrap;
  };
  const path = h('div', { class: 'pt-path' });
  let k = 0, foundCurrent = false;
  [...new Set(info.map((x) => x.tier))].forEach((tier) => {
    path.append(h('div', { class: 'pt-unit' }, h('small', {}, fill(L.unit, { n: tier + 1 })), h('b', {}, info.find((x) => x.tier === tier)!.tierName)));
    info.forEach((lv, i) => {
      if (lv.tier !== tier) return;
      const s = stars[i] ?? 0, locked = i > 0 && !((stars[i - 1] ?? 0) > 0);
      const state = s > 0 ? 'done' : locked ? 'locked' : !foundCurrent ? 'current' : 'open';
      if (state === 'current') foundCurrent = true;
      path.append(node(k++, state, lv.title, () => c.onLevel(i), s));
    });
  });
  for (const p of c.pieces.slice(0, 3)) {
    const passes = splitPassages(p, 4), done = c.mastered(p.id);
    path.append(h('div', { class: 'pt-unit piece' }, h('small', {}, L.piece), h('b', {}, p.title)));
    passes.slice(0, 8).forEach((ps, j) => path.append(node(k++, done ? 'done' : j === 0 ? 'current' : 'open', fill(L.bars, { x: ps.label }), () => c.onPassage(p, ps))));
  }
  const xp = dailyXp()[c.today] ?? 0;
  const quest = (label: string, goal: number) => h('div', { class: 'pt-quest' }, h('div', { class: 'nt-cardhead' }, h('b', {}, label), h('small', {}, `${Math.min(xp, goal)}/${goal}`)), h('div', { class: 'nt-bar sun' }, h('i', { style: { width: `${Math.min(100, (xp / goal) * 100)}%` } })));
  return h('div', { class: 'pt' },
    h('nav', { class: 'pt-side', 'aria-label': 'Noteo' }, ...L.nav.map((n, i) => h('button', { class: 'pt-navbtn' + (i === 0 ? ' on' : ''), onclick: c.nav[i], 'aria-current': i === 0 ? 'page' : undefined }, img(ICON[i]), h('span', {}, n)))),
    h('main', { class: 'pt-main' }, path),
    h('aside', { class: 'pt-right' },
      h('div', { class: 'pt-pills' }, h('span', { class: 'nt-pill sun' }, img('flame-g'), fill(L.streak, { n: c.streak })), h('span', { class: 'nt-pill' }, img('gem-g'), `${c.xp} XP`), h('span', { class: 'nt-pill rose', 'aria-label': L.hearts }, img('heart-g'), '5')),
      h('section', { class: 'nt-card' }, h('p', { class: 'nt-kicker' }, L.quests), ...L.q.map((q, i) => quest(q, [10, 30, 50][i]))),
      h('section', { class: 'nt-card' }, h('p', { class: 'nt-kicker' }, L.rank), h('b', { class: 'nt-title' }, c.rankLabel), h('div', { class: 'nt-bar' }, h('i', { style: { width: `${Math.round(c.rankPct * 100)}%` } }))),
      h('section', { class: 'nt-card pt-tip' }, img('mascot-think'), h('p', {}, L.tip))));
}
