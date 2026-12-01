/**
 * Levels prototype: a small map of 4 levels on 2 tiers, each a short mini-game (5 questions).
 * Stars per level (3 = no mistake), XP per correct answer (double on a streak of 3+), the next
 * level unlocks once a level is passed. Progress is kept in localStorage.
 */
import { h } from './dom';
import { playNote, click, audio } from '../io/audio';

const KEY = 'noteo.levels.v1';
const load = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const save = (s: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } };

interface Q { prompt: string; visual?: () => HTMLElement; sound?: () => void; options: string[]; answer: string; why: string }
interface Level { title: string; type: string; tier: number; boss?: boolean; make: () => Q[] }

const NAMES = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const MIDI = [60, 62, 64, 65, 67, 69, 71];
const rnd = (n: number) => Math.floor(Math.random() * n);
const pick4 = (answer: string, pool: string[]) => {
  const o = [answer, ...pool.filter((x) => x !== answer).sort(() => Math.random() - 0.5).slice(0, 3)];
  return o.sort(() => Math.random() - 0.5);
};

/** One note on a treble staff (step 0 = E4 bottom line). */
function staffNote(step: number): HTMLElement {
  const y = 112 - step * 8, up = step < 4;
  const ledger = step <= -2 ? `<line x1="244" y1="128" x2="296" y2="128" stroke="#1e1b2e" stroke-width="1.6"/>` : '';
  const box = h('div', { class: 'lv-staff' });
  box.innerHTML = `<svg viewBox="0 0 520 160" role="img" aria-label="Une note sur la portée"><g stroke="#1e1b2e" stroke-width="1.6">${[48, 64, 80, 96, 112].map((v) => `<line x1="20" y1="${v}" x2="500" y2="${v}"/>`).join('')}</g><text x="30" y="112" font-family="Bravura,serif" font-size="64" fill="#1e1b2e">&#xE050;</text>${ledger}<ellipse cx="270" cy="${y}" rx="12" ry="8.6" fill="#1e1b2e" transform="rotate(-20 270 ${y})"/><line x1="${up ? 281 : 259}" y1="${y}" x2="${up ? 281 : 259}" y2="${up ? y - 54 : y + 54}" stroke="#1e1b2e" stroke-width="2.2"/></svg>`;
  return box;
}

const RHYTHMS: Record<string, number[]> = { '♩ ♩ ♩ ♩': [0, 1, 2, 3], '♩ ♫ ♩': [0, 1, 1.5, 2], '♫ ♫ ♩': [0, 0.5, 1, 1.5, 2], '𝅗𝅥 ♩ ♩': [0, 2, 3] };
const playRhythm = (beats: number[]) => { audio(); const spb = 0.5; beats.forEach((b) => playNote(67, 0.15 + b * spb, 0.3, 0.7)); };

export const LEVELS: Level[] = [
  { title: 'Trouve la note', type: 'Lecture', tier: 0, make: () => Array.from({ length: 5 }, () => {
    const step = rnd(9) - 2; const name = NAMES[((step + 2) % 7 + 7) % 7];
    return { prompt: 'Quelle est cette note ?', visual: () => staffNote(step), options: pick4(name, NAMES), answer: name, why: `C’était un ${name}.` };
  }) },
  { title: 'Écoute et choisis', type: 'Oreille', tier: 0, make: () => Array.from({ length: 5 }, () => {
    const i = [0, 2, 4][rnd(3)];
    return { prompt: 'Écoute : quelle note entends-tu ?', sound: () => { audio(); playNote(60, 0.05, 0.6, 0.6); playNote(MIDI[i], 0.8, 0.9, 0.7); }, options: ['Do', 'Mi', 'Sol'], answer: NAMES[i], why: `Après le Do de départ, c’était un ${NAMES[i]}.` };
  }) },
  { title: 'Le bon rythme', type: 'Rythme', tier: 1, make: () => Array.from({ length: 5 }, () => {
    const keys = Object.keys(RHYTHMS); const k = keys[rnd(keys.length)];
    return { prompt: 'Écoute : quel rythme entends-tu ?', sound: () => playRhythm(RHYTHMS[k]), options: keys, answer: k, why: `C’était ${k}.` };
  }) },
  { title: 'Épreuve : piano ou forte', type: 'Nuances', tier: 1, boss: true, make: () => Array.from({ length: 5 }, () => {
    const loud = Math.random() < 0.5;
    return { prompt: 'Cette phrase est jouée…', sound: () => { audio(); [60, 64, 67, 72].forEach((m, j) => playNote(m, 0.1 + j * 0.35, 0.4, loud ? 0.95 : 0.3)); }, options: ['p (doux)', 'f (fort)'], answer: loud ? 'f (fort)' : 'p (doux)', why: loud ? 'C’était forte : joué avec force.' : 'C’était piano : joué doucement.' };
  }) },
];

const TIERS = ['Palier 1 · Lire et écouter', 'Palier 2 · Rythme et nuances'];

export function levelsScreen(award: (xp: number) => void, rerender: () => void): HTMLElement {
  const stars = load();
  const map = h('div', { class: 'lv-map' });
  LEVELS.forEach((lv, i) => {
    if (i === 0 || LEVELS[i - 1].tier !== lv.tier) map.append(h('div', { class: 'lv-tier' }, TIERS[lv.tier]));
    const locked = i > 0 && !(stars[i - 1] > 0), done = (stars[i] ?? 0) > 0, current = !locked && !done;
    const node = h('button', { class: 'lv-node' + (locked ? ' locked' : '') + (done ? ' done' : '') + (current ? ' current' : '') + (lv.boss ? ' boss' : ''), style: { marginLeft: ['0', '38%', '62%', '30%'][i] }, disabled: locked, 'aria-label': `Niveau ${i + 1} : ${lv.title}${locked ? ', verrouillé' : ''}`,
      onclick: () => { if (!locked) map.replaceWith(play(i, award, rerender)); } }, lv.boss ? '🏆' : String(i + 1));
    const label = h('div', { class: 'lv-label', style: { marginLeft: ['0', '38%', '62%', '30%'][i] } }, h('b', {}, lv.title), h('span', {}, done ? '★'.repeat(stars[i]) + '☆'.repeat(3 - stars[i]) : locked ? 'Verrouillé' : lv.type));
    map.append(h('div', { class: 'lv-step' }, node, label));
  });
  return h('div', { class: 'page lv' }, h('h2', {}, 'Niveaux'), h('p', { class: 'dim' }, 'Prototype : 4 niveaux, 2 paliers. Réussis un niveau pour débloquer le suivant.'), map);
}

function play(li: number, award: (xp: number) => void, rerender: () => void): HTMLElement {
  const lv = LEVELS[li], qs = lv.make();
  let i = 0, right = 0, combo = 0, best = 0, xp = 0;
  const root = h('div', { class: 'lv-game' });
  const bar = h('div', { class: 'lv-bar' });
  const render = () => {
    if (i >= qs.length) return finish();
    const q = qs[i];
    bar.replaceChildren(...qs.map((_, j) => h('i', { class: j < i ? 'past' : j === i ? 'now' : '' })));
    const fb = h('div', { class: 'lv-fb', role: 'status' });
    const opts = h('div', { class: 'lv-opts' });
    const card = h('div', { class: 'lv-card' }, h('h3', {}, q.prompt), q.visual ? q.visual() : '', q.sound ? h('button', { class: 'lv-listen', onclick: () => q.sound!() }, '▶ Écouter') : '');
    for (const o of q.options) opts.append(h('button', { class: 'lv-opt', onclick: (e: Event) => {
      if (opts.classList.contains('answered')) return;
      opts.classList.add('answered');
      const ok = o === q.answer;
      (e.currentTarget as HTMLElement).classList.add(ok ? 'ok' : 'bad');
      opts.querySelectorAll('button').forEach((b) => { if (b.textContent === q.answer) b.classList.add('ok'); });
      if (ok) { right++; combo++; best = Math.max(best, combo); const g = combo >= 3 ? 10 : 5; xp += g; click(0, true); fb.className = 'lv-fb good'; fb.replaceChildren(h('b', {}, combo >= 3 ? `Bravo, série ×${combo} !` : 'Bravo !'), h('span', { class: 'lv-xp' }, `+${g} XP`)); }
      else { combo = 0; card.classList.add('shake'); fb.className = 'lv-fb bad'; fb.replaceChildren(h('b', {}, 'Presque !'), h('span', {}, q.why)); }
      fb.append(h('button', { class: 'primary', onclick: () => { i++; render(); } }, i === qs.length - 1 ? 'Voir le résultat' : 'Continuer'));
    } }, o));
    root.replaceChildren(h('div', { class: 'lv-head' }, h('button', { onclick: rerender, 'aria-label': 'Quitter' }, '✕'), bar, h('span', { class: 'chip' }, `🔥 ×${combo}`), h('span', { class: 'chip' }, `+${xp} XP`)), h('p', { class: 'dim' }, `${lv.title} · question ${i + 1}/${qs.length}`), card, opts, fb);
    q.sound?.();
  };
  const finish = () => {
    const pass = right >= 3, st = !pass ? 0 : right === qs.length ? 3 : right >= 4 ? 2 : 1;
    const s = load(); if (st > (s[li] ?? 0)) { s[li] = st; save(s); }
    const bonus = pass ? 20 : 0;
    award(xp + bonus);
    const next = pass && li + 1 < LEVELS.length;
    root.replaceChildren(h('div', { class: 'lv-end' },
      h('div', { class: 'lv-stars' }, '★'.repeat(st) + '☆'.repeat(3 - st)),
      h('h2', {}, pass ? (lv.boss ? 'Épreuve réussie !' : 'Niveau réussi !') : 'Encore un essai ?'),
      h('p', {}, `${right}/${qs.length} bonnes réponses · meilleure série ×${best}`),
      h('div', { class: 'lv-xp big' }, `+${xp + bonus} XP`),
      next ? h('p', { class: 'good' }, `Niveau ${li + 2} débloqué : ${LEVELS[li + 1].title}`) : '',
      h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: rerender }, 'Retour à la carte'), h('button', { onclick: () => root.replaceWith(play(li, award, rerender)) }, 'Rejouer'))));
  };
  render();
  return root;
}
