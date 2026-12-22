/** Noto "coach" scenes: pianist, conductor, reader and listener. Arms are attached to the body, so props stay in
 *  the hands and move gently; Noto turns sad on a wrong answer. A comic speech bubble shows his comment. */
import { h } from './dom';
import { homeMascot } from './mascot';
import './coach-scenes.css';

export type CoachKind = 'piano' | 'conductor' | 'reader' | 'listener';
export interface CoachScene { el: HTMLElement; react: (ok: boolean) => void; say: (text: string, ok?: boolean) => void }

const FLOOR = '<rect x="0" y="182" width="320" height="8" rx="4" fill="#E6E2F2"/>';
const BACK: Record<CoachKind, string> = {
  piano: `<svg viewBox="0 0 320 190" aria-hidden="true">
  <polygon points="168,96 312,40 312,92 168,96" fill="#3A3458"/>
  <rect x="160" y="92" width="152" height="58" rx="8" fill="#2A2540"/>
  <rect x="124" y="98" width="50" height="9" rx="2" fill="#fff"/>
  <g fill="#1F1B2E"><rect x="130" y="98" width="4" height="5"/><rect x="141" y="98" width="4" height="5"/><rect x="157" y="98" width="4" height="5"/></g>
  <rect x="176" y="150" width="8" height="30" rx="3" fill="#1F1B2E"/><rect x="296" y="150" width="8" height="30" rx="3" fill="#1F1B2E"/>
  <rect x="34" y="150" width="84" height="12" rx="6" fill="#4C5BD4"/><rect x="46" y="160" width="6" height="22" fill="#3340A8"/><rect x="100" y="160" width="6" height="22" fill="#3340A8"/>${FLOOR}</svg>`,
  conductor: `<svg viewBox="0 0 320 190" aria-hidden="true"><rect x="70" y="150" width="180" height="26" rx="8" fill="#4C5BD4"/><rect x="70" y="170" width="180" height="8" rx="4" fill="#3340A8"/>${FLOOR}</svg>`,
  reader: `<svg viewBox="0 0 320 190" aria-hidden="true"><rect x="40" y="130" width="70" height="52" rx="6" fill="#8E44C9" opacity=".25"/><rect x="214" y="120" width="64" height="62" rx="6" fill="#4C5BD4" opacity=".22"/><rect x="224" y="132" width="44" height="6" rx="3" fill="#4C5BD4" opacity=".4"/><rect x="224" y="146" width="34" height="6" rx="3" fill="#4C5BD4" opacity=".4"/>${FLOOR}</svg>`,
  listener: `<svg viewBox="0 0 320 190" aria-hidden="true"><g fill="#4C5BD4" opacity=".28"><circle cx="64" cy="80" r="14"/><circle cx="262" cy="104" r="10"/><circle cx="238" cy="58" r="7"/></g><g fill="none" stroke="#4C5BD4" stroke-width="3" opacity=".35" stroke-linecap="round"><path d="M60 140 q10-14 20 0 t20 0 t20 0"/><path d="M222 150 q10-14 20 0 t20 0"/></g>${FLOOR}</svg>`,
};

/** Both arms and props, in the mascot's own 120x145 space, drawn on top of the body so hands stay visible. */
function arms(kind: CoachKind): SVGGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', `coach-arms coach-arms-${kind}`);
  const hand = 'fill="#fff" stroke="#D9790A" stroke-width="2.5"';
  const arm = 'fill="none" stroke="#D9790A" stroke-width="6" stroke-linecap="round"';
  const tear = '<ellipse class="tear" cx="30" cy="97" rx="2.6" ry="4.2" fill="#6EC6FF"/>';
  if (kind === 'piano') {
    g.innerHTML = `<g class="arm-l"><path d="M60 92 Q90 84 112 90" ${arm}/><circle class="hand" cx="112" cy="90" r="7" ${hand}/></g>
      <g class="arm-r"><path d="M66 100 Q92 92 118 100" ${arm}/><circle class="hand" cx="118" cy="100" r="7" ${hand}/></g>${tear}`;
  } else if (kind === 'conductor') {
    g.innerHTML = `<g class="arm-l"><path d="M20 100 Q6 94 4 82" ${arm}/><circle class="hand" cx="4" cy="82" r="7" ${hand}/></g>
      <g class="arm-r"><path d="M70 98 Q90 96 102 82" ${arm}/><g class="hand-baton"><circle class="hand" cx="102" cy="82" r="8" ${hand}/>
        <g class="baton"><line x1="102" y1="82" x2="118" y2="58" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="118" cy="58" r="2.5" fill="#FFC800"/></g>
        <rect class="thumb" x="100" y="66" width="5" height="11" rx="2.5" fill="#fff" stroke="#D9790A" stroke-width="1.5"/></g></g>${tear}`;
  } else if (kind === 'reader') {
    g.innerHTML = `<g class="arm-l"><path d="M22 104 Q30 112 44 116" ${arm}/></g><g class="arm-r"><path d="M92 104 Q86 114 74 116" ${arm}/></g>
      <g class="book"><path d="M30 96 L58 102 L86 96 L86 122 L58 128 L30 122 Z" fill="#4C5BD4" stroke="#3340A8" stroke-width="2" stroke-linejoin="round"/>
      <path d="M58 102 L58 128" stroke="#fff" stroke-width="2"/><path d="M36 106 L54 110 M36 113 L54 117 M62 110 L80 106 M62 117 L80 113" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>
      <circle class="hand" cx="32" cy="118" r="6" ${hand}/><circle class="hand" cx="84" cy="118" r="6" ${hand}/>${tear}`;
  } else {
    g.innerHTML = `<g class="arm-l"><path d="M20 100 Q8 90 14 76" ${arm}/><circle class="hand" cx="14" cy="76" r="6" ${hand}/></g><g class="arm-r"><path d="M96 100 Q108 94 100 80" ${arm}/><circle class="hand" cx="100" cy="80" r="6" ${hand}/></g>
      <g class="phones"><path d="M16 64 Q58 8 98 52" fill="none" stroke="#4C5BD4" stroke-width="5" stroke-linecap="round"/><rect x="8" y="56" width="14" height="24" rx="7" fill="#4C5BD4" stroke="#3340A8" stroke-width="2"/><rect x="90" y="46" width="14" height="24" rx="7" fill="#4C5BD4" stroke="#3340A8" stroke-width="2"/></g>${tear}`;
  }
  return g;
}

export function miniNoto(kind: CoachKind): SVGSVGElement {
  const mascot = homeMascot();
  mascot.classList.add('mini-noto');
  mascot.querySelector('.nt-mascot-body')!.append(arms(kind));
  return mascot;
}

export function coachScene(kind: CoachKind): CoachScene {
  const mascot = homeMascot();
  mascot.classList.add('coach-noto');
  mascot.querySelector('.nt-mascot-body')!.append(arms(kind));
  const noto = h('div', { class: 'coach-layer coach-mascot' });
  noto.append(mascot);
  const back = h('div', { class: 'coach-layer' });
  back.innerHTML = BACK[kind];
  const bubble = h('div', { class: 'coach-bubble', 'aria-live': 'polite' });
  const el = h('div', { class: `coach coach-${kind}`, role: 'img', 'aria-label': 'Noto' }, back, noto, bubble);
  const say = (text: string, ok?: boolean) => {
    bubble.textContent = text;
    bubble.classList.remove('good', 'bad', 'show');
    void bubble.offsetWidth;
    if (ok !== undefined) bubble.classList.add(ok ? 'good' : 'bad');
    bubble.classList.add('show');
  };
  const react = (ok: boolean) => {
    el.classList.remove('ok', 'bad');
    void el.offsetWidth;
    el.classList.add(ok ? 'ok' : 'bad');
  };
  return { el, react, say };
}
