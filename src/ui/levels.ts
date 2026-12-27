/**
 * Levels prototype: a small map of levels on tiers, each a short mini-game (5 phrases).
 * Stars per level (3 = no mistake), XP per answer (double on a streak of 3+), the next level
 * unlocks once a level is passed. Listening levels show the time signature and tempo and give a
 * "1, 2, 3, 4" count-in. Text and note names follow the app language (C D E… in English,
 * Do Ré Mi… in French and Spanish). Progress is kept in localStorage.
 */
import { h } from './dom';
import { playNote, click, audio } from '../io/audio';
import { getLang } from '../i18n/strings';
import { sfx } from './sfx';
import { chordRunner } from './chordrun';
import { Inputs } from '../io/inputs';
import { gamesScreen } from './games';
import { coachScene, type CoachKind } from './coach-scenes';
import { cheer, sulk, hintSaid, hintLabel, noHints, MAX_HINTS } from './coach-lines';
import { confetti } from './confetti';
import { reportResult } from './tiers';

const KEY = 'noteo.levelStars.v2';
const load = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const save = (s: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } };

const T = {
  en: { names: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], title: 'Levels', intro: '10 levels of melody reading. Pass a level to unlock the next one.', tiers: ['Tier 1 · First melodies', 'Tier 2 · Full melodies'], lv: ['C D E', 'C D E G', 'C major scale', 'E D C motifs', 'Up to A', 'C major arpeggios', 'Eighth notes', 'Mixed rhythms', 'Up to B', 'Final challenge'], types: ['Reading', 'Reading', 'Reading', 'Reading', 'Reading', 'Arpeggios', 'Rhythm', 'Rhythm', 'Reading', 'Challenge'], locked: 'Locked', q1: 'Play the melody', q2: 'Listen: which note follows the C?', q3: 'Listen: which rhythm do you hear?', q4: 'This phrase is played…', soft: 'p (soft)', loud: 'f (loud)', was: 'It was {x}.', wasSoft: 'It was piano: played softly.', wasLoud: 'It was forte: played strongly.', listen: '▶ Listen', again: '↻ Again', bravo: 'Well done!', streak: 'Well done, streak ×{n}!', almost: 'Almost!', cont: 'Continue', result: 'See the result', question: 'phrase {i}/{n}', passed: 'Level passed!', bossPassed: 'Challenge passed!', retry: 'Try again?', score: '{r}/{n} right · best streak ×{b}', unlocked: 'Level {n} unlocked: {t}', back: 'Back to the map', nextLevel: 'Next level ›', replay: 'Play again', quit: 'Quit', count: 'Count-in' },
  fr: { names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], title: 'Niveaux', intro: '10 niveaux de lecture mélodique. Réussis un niveau pour débloquer le suivant.', tiers: ['Palier 1 · Premières mélodies', 'Palier 2 · Mélodies complètes'], lv: ['Do Ré Mi', 'Do Ré Mi Sol', 'Gamme de Do', 'Motifs Mi Ré Do', 'Jusqu’à La', 'Arpèges de Do', 'Croches', 'Rythmes mélangés', 'Jusqu’à Si', 'Épreuve finale'], types: ['Lecture', 'Lecture', 'Lecture', 'Lecture', 'Lecture', 'Arpèges', 'Rythme', 'Rythme', 'Lecture', 'Épreuve'], locked: 'Verrouillé', q1: 'Joue la mélodie', q2: 'Écoute : quelle note suit le Do ?', q3: 'Écoute : quel rythme entends-tu ?', q4: 'Cette phrase est jouée…', soft: 'p (doux)', loud: 'f (fort)', was: 'C’était {x}.', wasSoft: 'C’était piano : joué doucement.', wasLoud: 'C’était forte : joué avec force.', listen: '▶ Écouter', again: '↻ Réécouter', bravo: 'Bravo !', streak: 'Bravo, série ×{n} !', almost: 'Presque !', cont: 'Continuer', result: 'Voir le résultat', question: 'phrase {i}/{n}', passed: 'Niveau réussi !', bossPassed: 'Épreuve réussie !', retry: 'Encore un essai ?', score: '{r}/{n} bonnes réponses · meilleure série ×{b}', unlocked: 'Niveau {n} débloqué : {t}', back: 'Retour à la carte', nextLevel: 'Niveau suivant ›', replay: 'Rejouer', quit: 'Quitter', count: 'Décompte' },
  es: { names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], title: 'Niveles', intro: '10 niveles de lectura melódica. Supera un nivel para desbloquear el siguiente.', tiers: ['Etapa 1 · Primeras melodías', 'Etapa 2 · Melodías completas'], lv: ['Do Re Mi', 'Do Re Mi Sol', 'Escala de Do', 'Motivos Mi Re Do', 'Hasta La', 'Arpegios de Do', 'Corcheas', 'Ritmos mezclados', 'Hasta Si', 'Desafío final'], types: ['Lectura', 'Lectura', 'Lectura', 'Lectura', 'Lectura', 'Arpegios', 'Ritmo', 'Ritmo', 'Lectura', 'Desafío'], locked: 'Bloqueado', q1: 'Toca la melodía', q2: 'Escucha: ¿qué nota sigue al Do?', q3: 'Escucha: ¿qué ritmo oyes?', q4: 'Esta frase se toca…', soft: 'p (suave)', loud: 'f (fuerte)', was: 'Era {x}.', wasSoft: 'Era piano: tocado suave.', wasLoud: 'Era forte: tocado con fuerza.', listen: '▶ Escuchar', again: '↻ Repetir', bravo: '¡Bien hecho!', streak: '¡Bien, racha ×{n}!', almost: '¡Casi!', cont: 'Continuar', result: 'Ver el resultado', question: 'frase {i}/{n}', passed: '¡Nivel superado!', bossPassed: '¡Desafío superado!', retry: '¿Otro intento?', score: '{r}/{n} aciertos · mejor racha ×{b}', unlocked: 'Nivel {n} desbloqueado: {t}', back: 'Volver al mapa', nextLevel: 'Nivel siguiente ›', replay: 'Repetir nivel', quit: 'Salir', count: 'Cuenta' },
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
const SCALE_3 = [60, 62, 64];
const SCALE_5 = [60, 62, 64, 65, 67];
const SCALE_7 = [60, 62, 64, 65, 67, 69, 71];
const SCALE_8 = [60, 62, 64, 65, 67, 69, 71, 72];
const SCALE_9 = [60, 62, 64, 65, 67, 69, 71, 72, 74];
const shuffle = <X>(a: X[]) => a.sort(() => Math.random() - 0.5);
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const noteLabel = (m: number) => tr().names[WHITE.indexOf(((m % 12) + 12) % 12)] ?? '?';
function staffMelody(midis: number[], showNames: boolean): HTMLElement {
  const box = h('div', { class: 'lv-staff' });
  const notes = midis.map((m, i) => {
    const y = 100 - ((m - 60) / 2) * 6;
    const x = 60 + i * 90;
    const label = showNames ? `<text x="${x}" y="${y + 22}" font-size="11" fill="#4C5BD4" text-anchor="middle" font-weight="bold">${noteLabel(m)}</text>` : '';
    return `<ellipse cx="${x}" cy="${y}" rx="10" ry="7" fill="#1e1b2e" transform="rotate(-20 ${x} ${y})"/><line x1="${x + 9}" y1="${y}" x2="${x + 9}" y2="${y - 38}" stroke="#1e1b2e" stroke-width="2"/>${label}`;
  }).join('');
  box.innerHTML = `<svg viewBox="0 0 420 130" role="img" aria-label="melody"><g stroke="#1e1b2e" stroke-width="1.4">${[40, 55, 70, 85, 100].map((v) => `<line x1="20" y1="${v}" x2="400" y2="${v}"/>`).join('')}</g><text x="25" y="86" font-family="Bravura,serif" font-size="46" fill="#1e1b2e">&#xE050;</text>${notes}<line x1="50" y1="114" x2="370" y2="114" stroke="#FFC800" stroke-width="3" stroke-dasharray="6 4"/></svg>`;
  return box;
}
interface ChordDef { root: number; type: 'maj' | 'min' }
const melGen = (pattern: number[], scale: number[], chords: ChordDef[], bpm: number, showNames: boolean): Q[] => {
  const L = tr(), spb = 60 / bpm, seq = [...pattern, ...pattern], qs: Q[] = [];
  for (let s = 0; s < seq.length; s += 4) {
    const chunk = seq.slice(s, s + 4).map((d) => ({ deg: Math.floor(d), half: !Number.isInteger(d) }));
    const midi = chunk.map((c) => scale[c.deg % scale.length] + 12 * Math.floor(c.deg / scale.length));
    const chord = chords[Math.floor(s / 8) % chords.length];
    const iv = chord.type === 'min' ? [0, 3, 7] : [0, 4, 7];
    qs.push({ prompt: L.q1, meter: true, play: (t: number) => { iv.forEach((x) => playNote(chord.root + x - 24, t, spb * 4, 0.22)); let tt = t; midi.forEach((m, j) => { playNote(m, tt, spb * 0.85, 0.7); tt += (chunk[j].half ? 0.5 : 1) * spb; }); }, visual: () => staffMelody(midi, showNames), options: [], answer: '', why: midi.map(noteLabel).join(' → ') });
  }
  return qs;
};

const MAKE: (() => Q[])[] = [
  () => melGen([0, 1, 2, 1, 0], SCALE_3, [{ root: 60, type: 'maj' }], 60, true),
  () => melGen([0, 1, 2, 4, 3, 2], SCALE_5, [{ root: 60, type: 'maj' }], 60, true),
  () => melGen([0, 1, 2, 3, 4, 3, 2, 1], SCALE_7, [{ root: 60, type: 'maj' }, { root: 67, type: 'maj' }], 70, false),
  () => melGen([2, 1, 0, 2, 4, 2], SCALE_5, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }], 70, false),
  () => melGen([0, 1, 2, 3, 4, 5, 4, 2], SCALE_7, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }, { root: 67, type: 'maj' }], 80, false),
  () => melGen([0, 2, 4, 2, 0], SCALE_5, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }, { root: 67, type: 'maj' }], 80, false),
  () => melGen([0, 0.5, 1, 1.5, 2, 2.5], SCALE_7, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }, { root: 67, type: 'maj' }], 90, false),
  () => melGen([0, 1, 0, 2, 1, 3, 2, 4], SCALE_5, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }, { root: 67, type: 'maj' }], 100, false),
  () => melGen([0, 2, 4, 6, 5, 4, 2, 0], SCALE_9, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }, { root: 67, type: 'maj' }, { root: 60, type: 'maj' }], 110, false),
  () => melGen([0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0], SCALE_8, [{ root: 60, type: 'maj' }, { root: 65, type: 'maj' }, { root: 67, type: 'maj' }, { root: 69, type: 'min' }, { root: 60, type: 'maj' }], 120, false),
];
const COACH: (CoachKind | undefined)[] = ['reader', 'reader', 'reader', 'piano', 'piano', 'listener', 'conductor', 'piano', 'reader', 'conductor'];
const RHYTHM_LEVELS: number[] = [];
const TIER = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1];
const BOSS = [false, false, false, false, false, false, false, false, false, true];
const OFFSET = ['8%', '18%', '28%', '38%', '48%', '56%', '64%', '72%', '80%', '88%'];

export const levelStars = (): number[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
};
export const levelInfo = () => ({ lv: tr().lv, tiers: tr().tiers, locked: tr().locked });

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
  if (inputs) page.append(h('h3', {}, E.games), h('button', { class: 'lv-game-card', onclick: () => page.replaceWith(chordRunner(inputs, award, () => page.replaceWith(levelsScreen(award, rerender, inputs)))) }, h('b', {}, '🎹 ' + E.run), h('span', {}, E.runSub)));
  return page;
}

export function startLevel(li: number, award: (xp: number) => void, rerender: () => void): HTMLElement {
  return play(li, award, rerender);
}

function play(li: number, award: (xp: number) => void, rerender: () => void, chain = true): HTMLElement {
  const L = tr(), qs = MAKE[li]();
  let i = 0, right = 0, combo = 0, best = 0, xp = 0, hintsLeft = MAX_HINTS;
  const root = h('div', { class: 'lv-game' });
  const timers: number[] = [];
  const stopAll = () => { timers.forEach(clearTimeout); timers.length = 0; };
  const listen = (q: Q, counter: HTMLElement) => {
    stopAll();
    audio(); const t0 = 0.15;
    for (let b = 0; b < 4; b++) {
      click(t0 + b * SPB, b === 0);
      timers.push(window.setTimeout(() => { counter.textContent = String(b + 1); counter.classList.remove('beat'); void counter.offsetWidth; counter.classList.add('beat'); }, (t0 + b * SPB) * 1000));
    }
    timers.push(window.setTimeout(() => { counter.textContent = '♪'; }, (t0 + 4 * SPB) * 1000));
    q.play!(t0 + 4 * SPB);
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
      sfx('right'); right++; combo++; best = Math.max(best, combo); xp += 5;
      coach?.react(true); coach?.say(cheer(getLang()), true);
      opts.classList.add('answered');
      hint.disabled = true;
      fb.className = 'lv-fb good';
      fb.replaceChildren(h('b', {}, combo >= 3 ? fill(L.streak, { n: combo }) : L.bravo), h('span', { class: 'lv-xp' }, '+5 XP'));
      fb.append(h('button', { class: 'primary', onclick: () => { i++; render(); } }, i === qs.length - 1 ? L.result : L.cont));
      timers.push(window.setTimeout(() => { i++; render(); }, 6000));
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
    root.replaceChildren(h('div', { class: 'lv-head' }, h('button', { onclick: () => { stopAll(); rerender(); }, 'aria-label': L.quit }, '✕'), bar, h('span', { class: 'chip' }, `🔥 ×${combo}`), h('span', { class: 'chip' }, `+${xp} XP`)),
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
    const next = pass && chain && li + 1 < MAKE.length;
    const unlockedNext = pass && chain && li + 1 < MAKE.length && !((load()[li + 1] ?? 0) > 0);
    root.replaceChildren(h('div', { class: 'lv-end' },
      h('div', { class: 'lv-stars' }, '★'.repeat(st) + '☆'.repeat(3 - st)),
      h('h2', {}, pass ? (BOSS[li] ? L.bossPassed : L.passed) : L.retry),
      h('p', {}, fill(L.score, { r: right, n: qs.length, b: best })),
      unlockedNext ? h('p', { class: 'dim' }, fill(L.unlocked, { n: li + 2, t: L.lv[li + 1] })) : '',
      h('div', { class: 'lv-xp big' }, `+${xp + bonus} XP`),
      h('div', { class: 'row' },
        h('button', { class: 'primary big', onclick: () => root.replaceWith(play(li, award, rerender, false)) }, L.replay),
        next ? h('button', { class: 'primary big', onclick: () => root.replaceWith(play(li + 1, award, rerender)) }, L.nextLevel) : '',
        h('button', { onclick: rerender }, L.back))));
  };
  render();
  return root;
}
