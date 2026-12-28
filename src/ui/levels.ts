/**
 * Levels prototype: a small map of 4 levels on 2 tiers, each a short mini-game (5 questions).
 * Stars per level (3 = no mistake), XP per answer (double on a streak of 3+), the next level
 * unlocks once a level is passed. Listening levels show the time signature and tempo and give a
 * "1, 2, 3, 4" count-in. Text and note names follow the app language (C D E… in English,
 * Do Ré Mi… in French and Spanish). Progress is kept in localStorage.
 */
import { say } from './stave';
import { navIcon } from './nav-icons';
import { h } from './dom';
import { playNote, click, audio } from '../io/audio';
import { getLang } from '../i18n/strings';
import { sfx } from './sfx';
import { chordRunner } from './chordrun';
import { coachScene, type CoachKind } from './coach-scenes';
import { cheer, sulk, hintSaid, hintLabel, noHints, MAX_HINTS } from './coach-lines';
import { confetti } from './confetti';
import { reportResult } from './tiers';
import { ledgerLines } from './stave';

const KEY = 'noteo.levelStars.v2';
const load = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const save = (s: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } };

const T = {
  en: { names: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], title: 'Levels', intro: 'Prototype: 4 levels, 2 tiers. Pass a level to unlock the next one.', tiers: ['Tier 1 · Read and listen', 'Tier 2 · Rhythm and dynamics'], lv: ['Find the note', 'Listen and choose', 'The right rhythm', 'Challenge: piano or forte'], types: ['Reading', 'Ear', 'Rhythm', 'Dynamics'], locked: 'Locked', q1: 'Which note is this?', q2: 'Listen: which note follows the C?', q3: 'Listen: which rhythm do you hear?', q4: 'This phrase is played…', soft: 'p (soft)', loud: 'f (loud)', was: 'It was {x}.', wasSoft: 'It was piano: played softly.', wasLoud: 'It was forte: played strongly.', listen: '▶ Listen', again: '↻ Again', bravo: 'Well done!', streak: 'Well done, streak ×{n}!', almost: 'Almost!', cont: 'Continue', result: 'See the result', question: 'question {i}/{n}', passed: 'Level passed!', bossPassed: 'Challenge passed!', retry: 'Try again?', score: '{r}/{n} right · best streak ×{b}', unlocked: 'Level {n} unlocked: {t}', back: 'Back to the map', nextLevel: 'Next level ›', replay: 'Play again', quit: 'Quit', count: 'Count-in' },
  fr: { names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], title: 'Niveaux', intro: 'Prototype : 4 niveaux, 2 paliers. Réussis un niveau pour débloquer le suivant.', tiers: ['Palier 1 · Lire et écouter', 'Palier 2 · Rythme et nuances'], lv: ['Trouve la note', 'Écoute et choisis', 'Le bon rythme', 'Épreuve : piano ou forte'], types: ['Lecture', 'Oreille', 'Rythme', 'Nuances'], locked: 'Verrouillé', q1: 'Quelle est cette note ?', q2: 'Écoute : quelle note suit le Do ?', q3: 'Écoute : quel rythme entends-tu ?', q4: 'Cette phrase est jouée…', soft: 'p (doux)', loud: 'f (fort)', was: 'C’était {x}.', wasSoft: 'C’était piano : joué doucement.', wasLoud: 'C’était forte : joué avec force.', listen: '▶ Écouter', again: '↻ Réécouter', bravo: 'Bravo !', streak: 'Bravo, série ×{n} !', almost: 'Presque !', cont: 'Continuer', result: 'Voir le résultat', question: 'question {i}/{n}', passed: 'Niveau réussi !', bossPassed: 'Épreuve réussie !', retry: 'Encore un essai ?', score: '{r}/{n} bonnes réponses · meilleure série ×{b}', unlocked: 'Niveau {n} débloqué : {t}', back: 'Retour à la carte', nextLevel: 'Niveau suivant ›', replay: 'Rejouer', quit: 'Quitter', count: 'Décompte' },
  es: { names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], title: 'Niveles', intro: 'Prototipo: 4 niveles, 2 etapas. Supera un nivel para desbloquear el siguiente.', tiers: ['Etapa 1 · Leer y escuchar', 'Etapa 2 · Ritmo y dinámica'], lv: ['Encuentra la nota', 'Escucha y elige', 'El ritmo correcto', 'Desafío: piano o forte'], types: ['Lectura', 'Oído', 'Ritmo', 'Dinámica'], locked: 'Bloqueado', q1: '¿Qué nota es esta?', q2: 'Escucha: ¿qué nota sigue al Do?', q3: 'Escucha: ¿qué ritmo oyes?', q4: 'Esta frase se toca…', soft: 'p (suave)', loud: 'f (fuerte)', was: 'Era {x}.', wasSoft: 'Era piano: tocado suave.', wasLoud: 'Era forte: tocado con fuerza.', listen: '▶ Escuchar', again: '↻ Repetir', bravo: '¡Bien hecho!', streak: '¡Bien, racha ×{n}!', almost: '¡Casi!', cont: 'Continuar', result: 'Ver el resultado', question: 'pregunta {i}/{n}', passed: '¡Nivel superado!', bossPassed: '¡Desafío superado!', retry: '¿Otro intento?', score: '{r}/{n} aciertos · mejor racha ×{b}', unlocked: 'Nivel {n} desbloqueado: {t}', back: 'Volver al mapa', nextLevel: 'Siguiente nivel ›', replay: 'Repetir nivel', quit: 'Salir', count: 'Cuenta' },
};
type Lang = keyof typeof T;
const X = {
  en: { lv: ['Hear the interval', 'Major or minor?', 'Key signatures', 'Challenge: count the beats'], types: ['Ear', 'Ear', 'Reading', 'Rhythm'], tier: 'Tier 3 · Intervals, chords, keys', q5: 'Listen: which interval?', ints: ['2nd', '3rd', '5th', 'Octave'], q6: 'Listen: major or minor chord?', maj: 'Major', min: 'Minor', q7: 'Which major key has this key signature?', q8: 'How many beats?', games: 'Mini-games', run: 'Chord Runner', runSub: 'Jump by playing chords' },
  fr: { lv: ['Entends l’intervalle', 'Majeur ou mineur ?', 'Les armures', 'Épreuve : compte les temps'], types: ['Oreille', 'Oreille', 'Lecture', 'Rythme'], tier: 'Palier 3 · Intervalles, accords, tonalités', q5: 'Écoute : quel intervalle ?', ints: ['Seconde', 'Tierce', 'Quinte', 'Octave'], q6: 'Écoute : accord majeur ou mineur ?', maj: 'Majeur', min: 'Mineur', q7: 'Quelle tonalité majeure a cette armure ?', q8: 'Combien de temps ?', games: 'Mini-jeux', run: 'Chord Runner', runSub: 'Saute en jouant des accords' },
  es: { lv: ['Oye el intervalo', '¿Mayor o menor?', 'Armaduras', 'Desafío: cuenta los tiempos'], types: ['Oído', 'Oído', 'Lectura', 'Ritmo'], tier: 'Etapa 3 · Intervalos, acordes, tonalidades', q5: 'Escucha: ¿qué intervalo?', ints: ['Segunda', 'Tercera', 'Quinta', 'Octava'], q6: 'Escucha: ¿acorde mayor o menor?', maj: 'Mayor', min: 'Menor', q7: '¿Qué tonalidad mayor tiene esta armadura?', q8: '¿Cuántos tiempos?', games: 'Minijuegos', run: 'Chord Runner', runSub: 'Salta tocando acordes' },
};
for (const k of Object.keys(T) as Lang[]) { T[k].lv.push(...X[k].lv); T[k].types.push(...X[k].types); T[k].tiers.push(X[k].tier); }
const xr = () => X[(getLang() as Lang) in X ? (getLang() as Lang) : 'en'];
const tr = () => T[(getLang() as Lang) in T ? (getLang() as Lang) : 'en'];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

const BPM = 90, SPB = 60 / BPM;
interface Q { prompt: string; visual?: () => HTMLElement; meter?: boolean; play?: (start: number) => void; options: string[]; answer: string; why: string }
const MIDI = [60, 62, 64, 65, 67, 69, 71];
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <X>(a: X[]) => a.sort(() => Math.random() - 0.5);
const pick4 = (answer: string, pool: string[]) => shuffle([answer, ...shuffle(pool.filter((x) => x !== answer)).slice(0, 3)]);

/** The note is written like in the sliding notes game (see tiles.ts): Bravura head, ledger lines and stem of a printed score. */
function staffNote(step: number): HTMLElement {
  const G = 16, x = 270, y = 112 - step * (G / 2), half = 0.59 * G, up = step < 4, sx = up ? x + half - 1 : x - half + 1;
  const tip = up ? Math.min(y - 3.5 * G, 80) : Math.max(y + 3.5 * G, 80), ink = '#1e1b2e';
  const ledger = ledgerLines(step).map((p) => `<path d="M${x - half - G * 0.42} ${112 - p * (G / 2)}H${x + half + G * 0.42}" stroke="${ink}" stroke-width="2.6"/>`).join('');
  const box = h('div', { class: 'lv-staff' });
  box.innerHTML = `<svg viewBox="0 0 520 160" role="img" aria-label="note"><g stroke="${ink}" stroke-width="1.6">${[48, 64, 80, 96, 112].map((v) => `<line x1="20" y1="${v}" x2="500" y2="${v}"/>`).join('')}</g><g font-family="Bravura,serif" font-size="64" fill="${ink}"><text x="30" y="96">&#xE050;</text>${ledger}<text x="${x - half}" y="${y}">&#xE0A4;</text></g><path d="M${sx} ${y}V${tip}" stroke="${ink}" stroke-width="2"/></svg>`;
  return box;
}
const RHYTHMS: Record<string, number[]> = { '♩ ♩ ♩ ♩': [0, 1, 2, 3], '♩ ♫ ♩ ♩': [0, 1, 1.5, 2, 3], '♫ ♫ ♩ ♩': [0, 0.5, 1, 1.5, 2, 3], '𝅗𝅥 ♩ ♩': [0, 2, 3] };

const MAKE: (() => Q[])[] = [
  () => Array.from({ length: 5 }, () => { const L = tr(), step = rnd(9) - 2, name = L.names[((step + 2) % 7 + 7) % 7]; return { prompt: L.q1, visual: () => staffNote(step), options: pick4(name, L.names), answer: name, why: fill(L.was, { x: name }) }; }),
  () => Array.from({ length: 5 }, () => { const L = tr(), i = [2, 4, 7][rnd(3)] % 7, name = L.names[i]; return { prompt: L.q2, meter: true, play: (s: number) => { playNote(60, s, SPB * 0.9, 0.6); playNote(MIDI[i] + (i === 0 ? 12 : 0), s + 2 * SPB, SPB * 1.8, 0.7); }, options: [L.names[2], L.names[4], L.names[0]], answer: name, why: fill(L.was, { x: name }) }; }),
  () => Array.from({ length: 5 }, () => { const L = tr(), keys = Object.keys(RHYTHMS), k = keys[rnd(keys.length)]; return { prompt: L.q3, meter: true, play: (s: number) => RHYTHMS[k].forEach((b) => playNote(67, s + b * SPB, 0.3, 0.75)), options: keys, answer: k, why: fill(L.was, { x: k }) }; }),
  () => Array.from({ length: 5 }, () => { const L = tr(), loud = Math.random() < 0.5; return { prompt: L.q4, meter: true, play: (s: number) => [60, 64, 67, 72].forEach((m, j) => playNote(m, s + j * SPB, SPB * 0.9, loud ? 0.95 : 0.3)), options: [L.soft, L.loud], answer: loud ? L.loud : L.soft, why: loud ? L.wasLoud : L.wasSoft }; }),
  () => Array.from({ length: 5 }, () => { const E = xr(), k = Math.floor(Math.random() * 4), semis = [2, 4, 7, 12][k], r = 55 + Math.floor(Math.random() * 8); return { prompt: E.q5, meter: true, play: (s: number) => { playNote(r, s, SPB * 0.9, 0.7); playNote(r + semis, s + SPB, SPB * 1.8, 0.7); }, options: E.ints, answer: E.ints[k], why: fill(tr().was, { x: E.ints[k] }) }; }),
  () => Array.from({ length: 5 }, () => { const E = xr(), maj = Math.random() < 0.5, r = 55 + Math.floor(Math.random() * 8), iv = maj ? [0, 4, 7] : [0, 3, 7]; return { prompt: E.q6, meter: true, play: (s: number) => { iv.forEach((x, j) => playNote(r + x, s + j * SPB * 0.5, SPB * 0.5, 0.65)); iv.forEach((x) => playNote(r + x, s + 2 * SPB, SPB * 2, 0.6)); }, options: [E.maj, E.min], answer: maj ? E.maj : E.min, why: fill(tr().was, { x: maj ? E.maj : E.min }) }; }),
  () => Array.from({ length: 5 }, () => { const E = xr(), N = tr().names, n = 1 + Math.floor(Math.random() * 4), sharp = Math.random() < 0.5; const keys = sharp ? [N[4], N[1], N[5], N[2]] : [N[3], N[6] + '♭', N[2] + '♭', N[5] + '♭']; const sig = (sharp ? '♯' : '♭').repeat(n); return { prompt: E.q7, visual: () => h('div', { class: 'lv-sig' }, sig), options: keys, answer: keys[n - 1], why: fill(tr().was, { x: keys[n - 1] }) }; }),
  () => Array.from({ length: 5 }, () => { const E = xr(), V: [string, number][] = [['♩', 1], ['♪', 0.5], ['𝅗𝅥', 2], ['♩.', 1.5]]; const a = V[Math.floor(Math.random() * 4)], b = V[Math.floor(Math.random() * 4)], sum = a[1] + b[1]; const fmt = (x: number) => (getLang() === 'en' ? String(x) : String(x).replace('.', ',')); const opts = [...new Set([sum, sum + 0.5, sum - 0.5 > 0 ? sum - 0.5 : sum + 1, sum + 1])].slice(0, 4).map(fmt).sort(); return { prompt: E.q8, visual: () => h('div', { class: 'lv-sig' }, a[0] + ' + ' + b[0]), options: opts, answer: fmt(sum), why: fill(tr().was, { x: fmt(sum) }) }; }),
];
const COACH: (CoachKind | undefined)[] = ['reader', 'listener', 'conductor', 'conductor', 'piano', 'piano', 'reader', 'conductor'];
const RHYTHM_LEVELS = [2, 7];
const TIER = [0, 0, 1, 1, 2, 2, 2, 2], BOSS = [false, false, false, true, false, false, false, true];
const OFFSET = ['8%', '52%', '70%', '30%', '10%', '48%', '72%', '36%'];

type Inputs = Parameters<typeof chordRunner>[0];
export function levelsScreen(award: (xp: number) => void, rerender: () => void, inputs?: Inputs): HTMLElement {
  const L = tr(), stars = load();
  const map = h('div', { class: 'lv-map' });
  map.append(h('div', { class: 'lv-scene', 'aria-hidden': 'true' }));
  MAKE.forEach((_, i) => {
    if (i === 0 || TIER[i - 1] !== TIER[i]) map.append(h('div', { class: 'lv-tier' }, L.tiers[TIER[i]]));
    const locked = i > 0 && !(stars[i - 1] > 0), done = (stars[i] ?? 0) > 0, current = !locked && !done;
    const node = h('button', { class: 'lv-node' + (locked ? ' locked' : '') + (done ? ' done' : '') + (current ? ' current' : '') + (BOSS[i] ? ' boss' : ''), disabled: locked, 'aria-label': `${i + 1}. ${L.lv[i]}${locked ? ' · ' + L.locked : ''}`, onclick: () => { if (!locked) map.parentElement!.replaceWith(play(i, award, rerender)); } }, BOSS[i] ? '🏆' : String(i + 1));
    map.append(h('div', { class: 'lv-step', style: { marginLeft: OFFSET[i] } }, node, h('div', { class: 'lv-label' }, h('b', {}, L.lv[i]), h('span', {}, done ? '★'.repeat(stars[i]) + '☆'.repeat(3 - stars[i]) : locked ? L.locked : L.types[i]))));
  });
  const E = xr();
  const page = h('div', { class: 'page lv' }, h('h2', {}, L.title), h('p', { class: 'dim' }, L.intro), map);
  if (inputs) page.append(h('h3', {}, E.games), h('button', { class: 'lv-game-card', onclick: () => page.replaceWith(chordRunner(inputs, award, rerender)) }, h('b', {}, '🎹 ' + E.run), h('span', {}, E.runSub)));
  return page;
}

/** onEnd: told once per try whether the level is passed (used by the path of worlds). */
function play(li: number, award: (xp: number) => void, rerender: () => void, chain = true, onEnd?: (won: boolean) => void): HTMLElement {
  const L = tr(), qs = MAKE[li]();
  let i = 0, right = 0, combo = 0, best = 0, xp = 0, hintsLeft = MAX_HINTS;
  const root = h('div', { class: 'lv-game' });
  const timers: number[] = [];
  const stopAll = () => { timers.forEach(clearTimeout); timers.length = 0; };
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
    const kind = COACH[li];
    const coach = kind ? coachScene(kind) : null;
    const card = h('div', { class: 'lv-card' }, h('h3', {}, q.prompt), coach ? coach.el : '', q.visual ? q.visual() : '', meter, q.play ? h('button', { class: 'lv-listen', onclick: () => listen(q, counter) }, L.again) : '');
    const hint = h('button', { class: 'lv-hint', onclick: () => {
      if (opts.classList.contains('answered')) return;
      if (hintsLeft <= 0) { coach?.say(noHints(getLang())); return; }
      const wrong = Array.from(opts.querySelectorAll<HTMLButtonElement>('button:not(.hinted)')).filter((b) => b.textContent !== q.answer);
      if (wrong.length < 1) return;
      shuffle(wrong).slice(0, wrong.length >= 3 ? 2 : 1).forEach((b) => b.classList.add('hinted'));
      hintsLeft--;
      hint.textContent = hintLabel(getLang(), hintsLeft);
      if (hintsLeft <= 0) hint.disabled = true;
      coach?.say(hintSaid(getLang()));
    } }, hintLabel(getLang(), hintsLeft)) as HTMLButtonElement;
    if (hintsLeft <= 0) hint.disabled = true;
    if (q.options.length === 0) {
      opts.classList.add('answered');
      fb.className = 'lv-fb good';
      fb.replaceChildren(h('b', {}, L.bravo), h('span', { class: 'lv-xp' }, '+5 XP'));
      fb.append(h('button', { class: 'primary', onclick: () => { i++; render(); } }, i === qs.length - 1 ? L.result : L.cont));
      setTimeout(() => { if (!opts.classList.contains('answered')) return; }, 100);
      setTimeout(() => { i++; render(); }, 4000);
    } else {
      for (const o of q.options) opts.append(h('button', { class: 'lv-opt', onclick: (e: Event) => {
        if (opts.classList.contains('answered')) return;
        opts.classList.add('answered');
        const ok = o === q.answer;
        coach?.react(ok);
        coach?.say(ok ? cheer(getLang()) : sulk(getLang(), RHYTHM_LEVELS.includes(li)), ok);
        hint.disabled = true;
        (e.currentTarget as HTMLElement).classList.add(ok ? 'ok' : 'bad');
        opts.querySelectorAll('button').forEach((b) => { if (b.textContent === q.answer) b.classList.add('ok'); });
        if (ok) { sfx('right'); right++; combo++; best = Math.max(best, combo); const g = combo >= 3 ? 10 : 5; xp += g; fb.className = 'lv-fb good'; fb.replaceChildren(h('b', {}, combo >= 3 ? fill(L.streak, { n: combo }) : L.bravo), h('span', { class: 'lv-xp' }, `+${g} XP`)); }
        else { sfx('wrong'); combo = 0; card.classList.add('shake'); fb.className = 'lv-fb bad'; fb.replaceChildren(h('b', {}, L.almost), h('span', {}, q.why)); }
        fb.append(h('button', { class: 'primary', onclick: () => { i++; render(); } }, i === qs.length - 1 ? L.result : L.cont));
      } }, o));
    }
    root.replaceChildren(h('div', { class: 'lv-head' }, h('button', { onclick: () => { stopAll(); rerender(); }, 'aria-label': L.quit }, '✕'), bar, h('span', { class: 'chip lv-combo', title: say('right in a row', 'justes d’affilée', 'aciertos seguidos') }, navIcon('notes'), `×${combo}`), h('span', { class: 'chip' }, `+${xp} XP`)),
      h('p', { class: 'dim' }, `${L.lv[li]} · ${fill(L.question, { i: i + 1, n: qs.length })}`), card, hint, opts, fb);
    if (q.play) listen(q, counter);
  };
  const finish = () => {
    const pass = right >= 3, st = !pass ? 0 : right === qs.length ? 3 : right >= 4 ? 2 : 1;
    const s = load(); if (st > (s[li] ?? 0)) { s[li] = st; save(s); }
    const bonus = pass ? 20 : 0;
    if (pass) { sfx('level-passed'); confetti(); }
    award(xp + bonus);
    reportResult(pass);
    onEnd?.(pass);
    const next = pass && chain && li + 1 < MAKE.length;
    root.replaceChildren(h('div', { class: 'lv-end' },
      h('div', { class: 'lv-stars' }, '★'.repeat(st) + '☆'.repeat(3 - st)),
      h('h2', {}, pass ? (BOSS[li] ? L.bossPassed : L.passed) : L.retry),
      h('p', {}, fill(L.score, { r: right, n: qs.length, b: best })),
      h('div', { class: 'lv-xp big' }, `+${xp + bonus} XP`),
      next ? h('p', { class: 'good' }, fill(L.unlocked, { n: li + 2, t: L.lv[li + 1] })) : '',
      h('div', { class: 'row' },
        next
          ? h('button', { class: 'primary big', onclick: () => root.replaceWith(play(li + 1, award, rerender)) }, L.nextLevel)
          : h('button', { class: 'primary big', onclick: rerender }, L.back),
        next ? h('button', { onclick: rerender }, L.back) : null,
        h('button', { onclick: () => root.replaceWith(play(li, award, rerender, chain, onEnd)) }, L.replay))));
  };
  render();
  return root;
}

export const levelInfo = () => { const L = tr(); return MAKE.map((_, i) => ({ title: L.lv[i], type: L.types[i], tier: TIER[i], tierName: L.tiers[TIER[i]], boss: BOSS[i] })); };
export const levelStars = load;
export const startLevel = play;
