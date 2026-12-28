/** The path of the player's own pieces: a big "Continue" button, then the passages of each imported score. */
import { h } from './dom';
import { getLang } from '../i18n/strings';
import type { Step } from '../core/journey';

const S = {
  en: { cont: 'Continue', start: 'Start', learn: 'Learn a piece', piece: 'Your piece', imp: 'Bring your piece', bars: 'bars {x}', whole: 'The whole piece' },
  fr: { cont: 'Continuer', start: 'Commencer', learn: 'Apprendre un morceau', piece: 'Ton morceau', imp: 'Apporte ton morceau', bars: 'mesures {x}', whole: 'Le morceau en entier' },
  es: { cont: 'Continuar', start: 'Empezar', learn: 'Aprender una pieza', piece: 'Tu pieza', imp: 'Trae tu pieza', bars: 'compases {x}', whole: 'La pieza entera' },
};
const tr = () => S[(getLang() as keyof typeof S) in S ? (getLang() as keyof typeof S) : 'en'];
const OFF = [0, 70, 110, 70, 0, -70, -110, -70];
const stepLabel = (s: Step): string => (s.kind === 'passage' ? tr().bars.replace('{x}', s.passage.label) : s.kind === 'import' ? tr().imp : tr().whole);

export interface PathCtx { steps: Step[]; current: Step | undefined; onStep: (s: Step) => void }
export function pathScreen(c: PathCtx): HTMLElement {
  const L = tr();
  const img = (n: string, cls = '') => h('img', { src: `./noteo/${n}.svg`, alt: '', class: cls });
  const node = (k: number, state: 'done' | 'current' | 'open', label: string, onclick: () => void) => {
    const shift = { transform: `translateX(${OFF[k % OFF.length]}px)` };
    const wrap = h('div', { class: 'pt-step' }, h('button', { class: `pt-node ${state}`, style: shift, 'aria-label': label, onclick }, img(state === 'done' ? 'star-g' : 'i-play')), h('small', { class: 'pt-lbl', style: shift }, label));
    if (state === 'current') { wrap.prepend(h('div', { class: 'pt-start', style: shift }, L.start)); wrap.append(img('mascot-wave', 'pt-noto')); }
    return wrap;
  };
  const path = h('div', { class: 'pt-path' }, h('div', { class: 'pt-unit' }, h('b', {}, L.learn)));
  let pieceId = '';
  c.steps.forEach((s, k) => {
    if (s.kind !== 'import' && s.piece.id !== pieceId) {
      pieceId = s.piece.id;
      path.append(h('div', { class: 'pt-unit piece' }, h('small', {}, L.piece), h('b', {}, s.piece.title)));
    }
    path.append(node(k, s.done ? 'done' : s === c.current ? 'current' : 'open', stepLabel(s), () => c.onStep(s)));
  });
  const next = c.current;
  const cont = next
    ? h('button', { class: 'nt-btn orange big', onclick: () => c.onStep(next) }, h('span', {}, L.cont), h('small', {}, (next.kind === 'import' ? '' : next.piece.title + ' · ') + stepLabel(next) + ' ›'))
    : null;
  return h('div', { class: 'pt' }, h('div', { class: 'pt-main' }, cont, path));
}
