/**
 * Levels prototype: a small map of 4 levels on 2 tiers, each a short mini-game (5 questions).
 * Stars per level (3 = no mistake), XP per answer (double on a streak of 3+), the next level
 * unlocks once a level is passed. Listening levels show the time signature and tempo and give a
 * "1, 2, 3, 4" count-in. Text and note names follow the app language (C D E… in English,
 * Do Ré Mi… in French and Spanish). Progress is kept in localStorage.
 */
import { h } from './dom';
import { playNote, click, audio } from '../io/audio';
import { getLang } from '../i18n/strings';

const KEY = 'noteo.levels.v1';
const load = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const save = (s: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } };

const T = {
  en: { names: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], title: 'Levels', intro: 'Prototype: 4 levels, 2 tiers. Pass a level to unlock the next one.', tiers: ['Tier 1 · Read and listen', 'Tier 2 · Rhythm and dynamics'], lv: ['Find the note', 'Listen and choose', 'The right rhythm', 'Challenge: piano or forte'], types: ['Reading', 'Ear', 'Rhythm', 'Dynamics'], locked: 'Locked', q1: 'Which note is this?', q2: 'Listen: which note follows the C?', q3: 'Listen: which rhythm do you hear?', q4: 'This phrase is played…', soft: 'p (soft)', loud: 'f (loud)', was: 'It was {x}.', wasSoft: 'It was piano: played softly.', wasLoud: 'It was forte: played strongly.', listen: '▶ Listen', again: '↻ Again', bravo: 'Well done!', streak: 'Well done, streak ×{n}!', almost: 'Almost!', cont: 'Continue', result: 'See the result', question: 'question {i}/{n}', passed: 'Level passed!', bossPassed: 'Challenge passed!', retry: 'Try again?', score: '{r}/{n} right · best streak ×{b}', unlocked: 'Level {n} unlocked: {t}', back: 'Back to the map', replay: 'Play again', quit: 'Quit', count: 'Count-in' },
  fr: { names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], title: 'Niveaux', intro: 'Prototype : 4 niveaux, 2 paliers. Réussis un niveau pour débloquer le suivant.', tiers: ['Palier 1 · Lire et écouter', 'Palier 2 · Rythme et nuances'], lv: ['Trouve la note', 'Écoute et choisis', 'Le bon rythme', 'Épreuve : piano ou forte'], types: ['Lecture', 'Oreille', 'Rythme', 'Nuances'], locked: 'Verrouillé', q1: 'Quelle est cette note ?', q2: 'Écoute : quelle note suit le Do ?', q3: 'Écoute : quel rythme entends-tu ?', q4: 'Cette phrase est jouée…', soft: 'p (doux)', loud: 'f (fort)', was: 'C’était {x}.', wasSoft: 'C’était piano : joué doucement.', wasLoud: 'C’était forte : joué avec force.', listen: '▶ Écouter', again: '↻ Réécouter', bravo: 'Bravo !', streak: 'Bravo, série ×{n} !', almost: 'Presque !', cont: 'Continuer', result: 'Voir le résultat', question: 'question {i}/{n}', passed: 'Niveau réussi !', bossPassed: 'Épreuve réussie !', retry: 'Encore un essai ?', score: '{r}/{n} bonnes réponses · meilleure série ×{b}', unlocked: 'Niveau {n} débloqué : {t}', back: 'Retour à la carte', replay: 'Rejouer', quit: 'Quitter', count: 'Décompte' },
  es: { names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], title: 'Niveles', intro: 'Prototipo: 4 niveles, 2 etapas. Supera un nivel para desbloquear el siguiente.', tiers: ['Etapa 1 · Leer y escuchar', 'Etapa 2 · Ritmo y dinámica'], lv: ['Encuentra la nota', 'Escucha y elige', 'El ritmo correcto', 'Desafío: piano o forte'], types: ['Lectura', 'Oído', 'Ritmo', 'Dinámica'], locked: 'Bloqueado', q1: '¿Qué nota es esta?', q2: 'Escucha: ¿qué nota sigue al Do?', q3: 'Escucha: ¿qué ritmo oyes?', q4: 'Esta frase se toca…', soft: 'p (suave)', loud: 'f (fuerte)', was: 'Era {x}.', wasSoft: 'Era piano: tocado suave.', wasLoud: 'Era forte: tocado con fuerza.', listen: '▶ Escuchar', again: '↻ Repetir', bravo: '¡Bien hecho!', streak: '¡Bien, racha ×{n}!', almost: '¡Casi!', cont: 'Continuar', result: 'Ver el resultado', question: 'pregunta {i}/{n}', passed: '¡Nivel superado!', bossPassed: '¡Desafío superado!', retry: '¿Otro intento?', score: '{r}/{n} aciertos · mejor racha ×{b}', unlocked: 'Nivel {n} desbloqueado: {t}', back: 'Volver al mapa', replay: 'Repetir nivel', quit: 'Salir', count: 'Cuenta' },
};
type Lang = keyof typeof T;
const tr = () => T[(getLang() as Lang) in T ? (getLang() as Lang) : 'en'];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

const BPM = 90, SPB = 60 / BPM;
interface Q { prompt: string; visual?: () => HTMLElement; meter?: boolean; play?: (start: number) => void; options: string[]; answer: string; why: string }
const MIDI = [60, 62, 64, 65, 67, 69, 71];
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <X>(a: X[]) => a.sort(() => Math.random() - 0.5);
const pick4 = (answer: string, pool: string[]) => shuffle([answer, ...shuffle(pool.filter((x) => x !== answer)).slice(0, 3)]);

/** One note on a treble staff (step 0 = E4, bottom line). */
function staffNote(step: number): HTMLElement {
  const y = 112 - step * 8, up = step < 4;
  const ledger = step <= -2 ? '<line x1="244" y1="128" x2="296" y2="128" stroke="#1e1b2e" stroke-width="1.6"/>' : '';
  const box = h('div', { class: 'lv-staff' });
  box.innerHTML = `<svg viewBox="0 0 520 160" role="img" aria-label="note"><g stroke="#1e1b2e" stroke-width="1.6">${[48, 64, 80, 96, 112].map((v) => `<line x1="20" y1="${v}" x2="500" y2="${v}"/>`).join('')}</g><text x="30" y="112" font-family="Bravura,serif" font-size="64" fill="#1e1b2e">&#xE050;</text>${ledger}<ellipse cx="270" cy="${y}" rx="12" ry="8.6" fill="#1e1b2e" transform="rotate(-20 270 ${y})"/><line x1="${up ? 281 : 259}" y1="${y}" x2="${up ? 281 : 259}" y2="${up ? y - 54 : y + 54}" stroke="#1e1b2e" stroke-width="2.2"/></svg>`;
  return box;
}

// rhythms in 4/4, as beat positions within one bar
const RHYTHMS: Record<string, number[]> = { '♩ ♩ ♩ ♩': [0, 1, 2, 3], '♩ ♫ ♩ ♩': [0, 1, 1.5, 2, 3], '♫ ♫ ♩ ♩': [0, 0.5, 1, 1.5, 2, 3], '𝅗𝅥 ♩ ♩': [0, 2, 3] };

const MAKE: (() => Q[])[] = [
  () => Array.from({ length: 5 }, () => {
    const L = tr(), step = rnd(9) - 2, name = L.names[((step + 2) % 7 + 7) % 7];
    return { prompt: L.q1, visual: () => staffNote(step), options: pick4(name, L.names), answer: name, why: fill(L.was, { x: name }) };
  }),
  () => Array.from({ length: 5 }, () => {
    const L = tr(), i = [2, 4, 7][rnd(3)] % 7, name = L.names[i];
    return { prompt: L.q2, meter: true, play: (s: number) => { playNote(60, s, SPB * 0.9, 0.6); playNote(MIDI[i] + (i === 0 ? 12 : 0), s + 2 * SPB, SPB * 1.8, 0.7); }, options: [L.names[2], L.names[4], L.names[0]], answer: name, why: fill(L.was, { x: name }) };
  }),
  () => Array.from({ length: 5 }, () => {
    const L = tr(), keys = Object.keys(RHYTHMS), k = keys[rnd(keys.length)];
    return { prompt: L.q3, meter: true, play: (s: number) => RHYTHMS[k].forEach((b) => playNote(67, s + b * SPB, 0.3, 0.75)), options: keys, answer: k, why: fill(L.was, { x: k }) };
  }),
  () => Array.from({ length: 5 }, () => {
    const L = tr(), loud = Math.random() < 0.5;
    return { prompt: L.q4, meter: true, play: (s: number) => [60, 64, 67, 72].forEach((m, j) => playNote(m, s + j * SPB, SPB * 0.9, loud ? 0.95 : 0.3)), options: [L.soft, L.loud], answer: loud ? L.loud : L.soft, why: loud ? L.wasLoud : L.wasSoft };
  }),
];
const TIER = [0, 0, 1, 1], BOSS = [false, false, false, true];
const OFFSET = ['8%', '52%', '70%', '30%'];

export function levelsScreen(award: (xp: number) => void, rerender: () => void): HTMLElement {
  const L = tr(), stars = load();
  const map = h('div', { class: 'lv-map' });
  map.append(h('div', { class: 'lv-scene', 'aria-hidden': 'true' }));
  MAKE.forEach((_, i) => {
    if (i === 0 || TIER[i - 1] !== TIER[i]) map.append(h('div', { class: 'lv-tier' }, L.tiers[TIER[i]]));
    const locked = i > 0 && !(stars[i - 1] > 0), done = (stars[i] ?? 0) > 0, current = !locked && !done;
    const node = h('button', { class: 'lv-node' + (locked ? ' locked' : '') + (done ? ' done' : '') + (current ? ' current' : '') + (BOSS[i] ? ' boss' : ''), disabled: locked, 'aria-label': `${i + 1}. ${L.lv[i]}${locked ? ' · ' + L.locked : ''}`,
      onclick: () => { if (!locked) map.parentElement!.replaceWith(play(i, award, rerender)); } }, BOSS[i] ? '🏆' : String(i + 1));
    map.append(h('div', { class: 'lv-step', style: { marginLeft: OFFSET[i] } }, node, h('div', { class: 'lv-label' }, h('b', {}, L.lv[i]), h('span', {}, done ? '★'.repeat(stars[i]) + '☆'.repeat(3 - stars[i]) : locked ? L.locked : L.types[i]))));
  });
  return h('div', { class: 'page lv' }, h('h2', {}, L.title), h('p', { class: 'dim' }, L.intro), map);
}

function play(li: number, award: (xp: number) => void, rerender: () => void): HTMLElement {
  const L = tr(), qs = MAKE[li]();
  let i = 0, right = 0, combo = 0, best = 0, xp = 0;
  const root = h('div', { class: 'lv-game' });
  const timers: number[] = [];
  const stopAll = () => { timers.forEach(clearTimeout); timers.length = 0; };
  /** time signature + tempo, a "1 2 3 4" count-in (clicks and big numbers), then the question's sound */
  const listen = (q: Q, counter: HTMLElement) => {
    stopAll();
    const c = audio(), t0 = 0.15;
    for (let b = 0; b < 4; b++) {
      click(t0 + b * SPB, b === 0);
      timers.push(window.setTimeout(() => { counter.textContent = String(b + 1); counter.classList.remove('beat'); void counter.offsetWidth; counter.classList.add('beat'); }, (t0 + b * SPB) * 1000));
    }
    timers.push(window.setTimeout(() => { counter.textContent = '♪'; }, (t0 + 4 * SPB) * 1000));
    q.play!(t0 + 4 * SPB);
    void c;
  };
  const render = () => {
    stopAll();
    if (i >= qs.length) return finish();
    const q = qs[i];
    const bar = h('div', { class: 'lv-bar' }, ...qs.map((_, j) => h('i', { class: j < i ? 'past' : j === i ? 'now' : '' })));
    const fb = h('div', { class: 'lv-fb', role: 'status' });
    const opts = h('div', { class: 'lv-opts' });
    const counter = h('div', { class: 'lv-count', 'aria-live': 'polite' }, '');
    const meter = q.meter ? h('div', { class: 'lv-meter' }, h('span', { class: 'lv-ts' }, h('b', {}, '4'), h('b', {}, '4')), h('span', {}, `♩ = ${BPM}`), counter) : '';
    const card = h('div', { class: 'lv-card' }, h('h3', {}, q.prompt), q.visual ? q.visual() : '', meter, q.play ? h('button', { class: 'lv-listen', onclick: () => listen(q, counter) }, L.again) : '');
    for (const o of q.options) opts.append(h('button', { class: 'lv-opt', onclick: (e: Event) => {
      if (opts.classList.contains('answered')) return;
      opts.classList.add('answered');
      const ok = o === q.answer;
      (e.currentTarget as HTMLElement).classList.add(ok ? 'ok' : 'bad');
      opts.querySelectorAll('button').forEach((b) => { if (b.textContent === q.answer) b.classList.add('ok'); });
      if (ok) { right++; combo++; best = Math.max(best, combo); const g = combo >= 3 ? 10 : 5; xp += g; fb.className = 'lv-fb good'; fb.replaceChildren(h('b', {}, combo >= 3 ? fill(L.streak, { n: combo }) : L.bravo), h('span', { class: 'lv-xp' }, `+${g} XP`)); }
      else { combo = 0; card.classList.add('shake'); fb.className = 'lv-fb bad'; fb.replaceChildren(h('b', {}, L.almost), h('span', {}, q.why)); }
      fb.append(h('button', { class: 'primary', onclick: () => { i++; render(); } }, i === qs.length - 1 ? L.result : L.cont));
    } }, o));
    root.replaceChildren(h('div', { class: 'lv-head' }, h('button', { onclick: () => { stopAll(); rerender(); }, 'aria-label': L.quit }, '✕'), bar, h('span', { class: 'chip' }, `🔥 ×${combo}`), h('span', { class: 'chip' }, `+${xp} XP`)),
      h('p', { class: 'dim' }, `${L.lv[li]} · ${fill(L.question, { i: i + 1, n: qs.length })}`), card, opts, fb);
    if (q.play) listen(q, counter);
  };
  const finish = () => {
    const pass = right >= 3, st = !pass ? 0 : right === qs.length ? 3 : right >= 4 ? 2 : 1;
    const s = load(); if (st > (s[li] ?? 0)) { s[li] = st; save(s); }
    const bonus = pass ? 20 : 0;
    award(xp + bonus);
    const next = pass && li + 1 < MAKE.length;
    root.replaceChildren(h('div', { class: 'lv-end' },
      h('div', { class: 'lv-stars' }, '★'.repeat(st) + '☆'.repeat(3 - st)),
      h('h2', {}, pass ? (BOSS[li] ? L.bossPassed : L.passed) : L.retry),
      h('p', {}, fill(L.score, { r: right, n: qs.length, b: best })),
      h('div', { class: 'lv-xp big' }, `+${xp + bonus} XP`),
      next ? h('p', { class: 'good' }, fill(L.unlocked, { n: li + 2, t: L.lv[li + 1] })) : '',
      h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: rerender }, L.back), h('button', { onclick: () => root.replaceWith(play(li, award, rerender)) }, L.replay))));
  };
  render();
  return root;
}
