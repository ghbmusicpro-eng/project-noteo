/**
 * Games section: four short theory games (intervals by ear, building scales, a chord memory game
 * and Chord Runner). Each gives XP and uses the right / wrong / level-passed sounds. Styled for
 * adults by default and brighter in kids' mode (html.kid). Text follows the app language.
 */
import { h } from './dom';
import { getLang } from '../i18n/strings';
import { playNote, audio } from '../io/audio';
import { sfx } from './sfx';
import { chordRunner } from './chordrun';
import { Inputs } from '../io/inputs';
import { noteCrossing } from './crossing';
import { pianoTiles } from './pianotiles';
import { coachScene, miniNoto, type CoachKind } from './coach-scenes';
import { cheer, sulk } from './coach-lines';
import { confetti } from './confetti';
import { gameLevel, reportResult, tierText } from './tiers';

const G = {
  en: { title: 'Games', intro: 'Short games to train your ear and your theory.', names: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], ints: ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'M6', 'Octave'], g: [['Note Crossing', 'Cross the roads by answering theory questions', 'Intervals · chords · scales · keys'], ['Piano Tiles', 'Play the notes as they reach the line', 'Reading'], ['Interval Bubbles', 'Hear two notes, pop the right interval', 'Intervals'], ['Scale Builder', 'Click the notes of the scale in order', 'Scales'], ['Chord Memory', 'Match each chord with its notes', 'Chords'], ['Chord Runner', 'Jump by playing chords', 'Chords']], scales: ['major', 'minor', 'major pentatonic'], how: ['', 'Listen to the two notes (replay them if needed) and pop the bubble naming the distance between them. 60 seconds: go for as many as you can.', 'Click every note of the scale from the root up to the octave, in order. Major: tone-tone-semitone-tone-tone-tone-semitone.', 'Turn two cards: a chord name and its notes. Find all the pairs before you run out of moves.'], build: 'Build', time: 'Time', score: 'Score', moves: 'Moves', listen: '▶ Listen again', play: 'Play', back: 'Back', again: 'Play again', done: 'Well done!', over: 'Time is up!', next: 'Next scale' },
  fr: { title: 'Jeux', intro: 'Des petits jeux pour entraîner ton oreille et ta théorie.', names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], ints: ['2de m', '2de M', '3ce m', '3ce M', '4te j', '5te j', '6te M', 'Octave'], g: [['Traversée des notes', 'Traverse les routes en répondant à des questions de théorie', 'Intervalles · accords · gammes · armures'], ['Piano Tiles', 'Joue les notes quand elles arrivent sur la ligne', 'Lecture'], ['Bulles d’intervalles', 'Écoute deux notes, éclate le bon intervalle', 'Intervalles'], ['Construis la gamme', 'Clique les notes de la gamme dans l’ordre', 'Gammes'], ['Mémo d’accords', 'Associe chaque accord à ses notes', 'Accords'], ['Chord Runner', 'Saute en jouant des accords', 'Accords']], scales: ['majeure', 'mineure', 'pentatonique majeure'], how: ['', 'Écoute les deux notes (réécoute si besoin) et éclate la bulle qui nomme l’écart entre elles. 60 secondes : un maximum de bonnes réponses.', 'Clique chaque note de la gamme, de la tonique jusqu’à l’octave, dans l’ordre. Majeure : ton-ton-demi-ton-ton-ton-ton-demi-ton.', 'Retourne deux cartes : un nom d’accord et ses notes. Trouve toutes les paires avant la fin des coups.'], build: 'Construis', time: 'Temps', score: 'Score', moves: 'Coups', listen: '▶ Réécouter', play: 'Jouer', back: 'Retour', again: 'Rejouer', done: 'Bravo !', over: 'Temps écoulé !', next: 'Gamme suivante' },
  es: { title: 'Juegos', intro: 'Juegos cortos para entrenar el oído y la teoría.', names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], ints: ['2ª m', '2ª M', '3ª m', '3ª M', '4ª J', '5ª J', '6ª M', '8ª'], g: [['Cruce de notas', 'Cruza las carreteras respondiendo preguntas de teoría', 'Intervalos · acordes · escalas · armaduras'], ['Piano Tiles', 'Toca las notas cuando lleguen a la línea', 'Lectura'], ['Burbujas de intervalos', 'Oye dos notas, revienta el intervalo', 'Intervalos'], ['Construye la escala', 'Haz clic en las notas de la escala en orden', 'Escalas'], ['Memoria de acordes', 'Une cada acorde con sus notas', 'Acordes'], ['Chord Runner', 'Salta tocando acordes', 'Acordes']], scales: ['mayor', 'menor', 'pentatónica mayor'], how: ['', 'Escucha las dos notas (repítelas si hace falta) y revienta la burbuja con la distancia entre ellas. 60 segundos: todas las que puedas.', 'Haz clic en cada nota de la escala, de la tónica a la octava, en orden. Mayor: tono-tono-semitono-tono-tono-tono-semitono.', 'Gira dos cartas: un acorde y sus notas. Encuentra todas las parejas antes de agotar las jugadas.'], build: 'Construye', time: 'Tiempo', score: 'Puntos', moves: 'Jugadas', listen: '▶ Repetir', play: 'Jugar', back: 'Volver', again: 'Otra vez', done: '¡Bien hecho!', over: '¡Se acabó el tiempo!', next: 'Siguiente escala' },
};
const tr = () => G[(getLang() as keyof typeof G) in G ? (getLang() as keyof typeof G) : 'en'];
const SPELL: [number, string][] = [[0, ''], [1, '♭'], [1, ''], [2, '♭'], [2, ''], [3, ''], [4, '♭'], [4, ''], [5, '♭'], [5, ''], [6, '♭'], [6, '']];
const pc = (m: number) => { const [l, a] = SPELL[((m % 12) + 12) % 12]; return tr().names[l] + a; };
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <X>(a: X[]) => a.sort(() => Math.random() - 0.5);
const ICONS = [
  '<circle cx="8" cy="15" r="5"/><circle cx="17" cy="8" r="4"/><circle cx="18" cy="18" r="2.5"/>',
  '<path d="M3 20h4v-4h4v-4h4V8h4V4"/>',
  '<rect x="3" y="4" width="8" height="11" rx="2"/><rect x="13" y="9" width="8" height="11" rx="2"/>',
  '<path d="M4 18h16"/><circle cx="9" cy="10" r="3"/><path d="M12 10V3"/><rect x="15" y="12" width="4" height="6"/>',
];
const GAME_NOTO: CoachKind[] = ['reader', 'piano', 'listener', 'piano', 'reader', 'conductor'];
const icon = (i: number) => { const s = h('span', { class: 'gm-icon', 'aria-hidden': 'true' }); s.append(miniNoto(GAME_NOTO[i] ?? 'piano')); return s; };

export const gameTitle = (i: number): string => tr().g[i][0];
const levelChip = (lv: number) => h('span', { class: 'chip' }, `${tierText().level} ${lv}/6`);

export function gamesScreen(inputs: Inputs, award: (xp: number) => void, rerender: () => void, start?: number): HTMLElement {
  const L = tr();
  const make = (i: number) => {
    const back = () => page.replaceWith(gamesScreen(inputs, award, rerender));
    if (i === 0) return noteCrossing(award, back);
    if (i === 1) return pianoTiles(inputs, award, back);
    if (i === 2) return bubbles(award, back);
    if (i === 3) return scales(award, back);
    if (i === 4) return memory(award, back);
    if (i === 5) return chordRunner(inputs, award, back);
    return chordRunner(inputs, award, back);
  };
  if (start !== undefined) return make(start);
  const open = (i: number) => page.replaceWith(make(i));
  const page = h('div', { class: 'page gm' }, h('h2', {}, L.title), h('p', { class: 'dim' }, L.intro),
    h('div', { class: 'gm-grid' }, ...L.g.map(([t, sub, tag], i) => h('button', { class: `gm-card c${i}`, onclick: () => open(i) }, icon(i), h('span', { class: 'gm-tag' }, tag), h('b', {}, t), h('span', { class: 'gm-sub' }, sub), h('span', { class: 'gm-go' }, L.play + ' →')))));
  return page;
}

const endScreen = (title: string, line: string, xp: number, won: boolean, again: () => void, back: () => void) => {
  if (won) { sfx('level-passed'); confetti(); }
  const kinds: CoachKind[] = ['piano', 'listener', 'reader', 'conductor'];
  const coach = coachScene(kinds[Math.floor(Math.random() * kinds.length)]);
  setTimeout(() => { coach.react(won); coach.say(won ? cheer(getLang()) : sulk(getLang(), false), won); }, 250);
  return h('div', { class: 'lv-end' }, coach.el, h('div', { class: 'lv-stars' }, won ? '★★★' : '★☆☆'), h('h2', {}, title), h('p', {}, line), h('div', { class: 'lv-xp big' }, `+${xp} XP`),
    h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: again }, tr().again), h('button', { onclick: back }, tr().back)));
};
const head = (back: () => void, title: string, ...right: HTMLElement[]) => { const i = tr().g.findIndex((g) => g[0] === title); return h('div', {}, h('div', { class: 'gm-head' }, h('button', { onclick: back, 'aria-label': tr().back }, '✕'), h('b', {}, title), h('span', { style: { flex: '1' } }), ...right), tr().how[i] ? h('p', { class: 'gm-explain' }, tr().how[i]) : ''); };

/** 1. Interval Bubbles: 60 s, hear two notes, pop the bubble with the right interval. */
function bubbles(award: (xp: number) => void, back: () => void): HTMLElement {
  const L = tr(), SEMI = [1, 2, 3, 4, 5, 7, 9, 12];
  const root = h('div', { class: 'gm-game gm-bubbles' });
  const lv = gameLevel(1), pool = [[1, 7], [1, 3, 5, 7], [1, 2, 3, 4, 5, 7]][lv - 1] ?? SEMI.map((_, i) => i);
  const choices = [2, 3, 3, 4, 4, 4][lv - 1], goal = [5, 6, 8, 8, 12, 14][lv - 1];
  let locked = false;
  let score = 0, left = 60, cur = { a: 60, k: 0 };
  const scoreEl = h('span', { class: 'chip' }), timeEl = h('div', { class: 'gm-time' }, h('i', {}));
  const field = h('div', { class: 'gm-field' });
  const hear = () => { audio(); playNote(cur.a, 0.05, 0.6, 0.7); playNote(cur.a + SEMI[cur.k], 0.7, 0.9, 0.7); };
  const round = () => {
    locked = false;
    cur = { a: 55 + rnd(10), k: pool[rnd(pool.length)] };
    const opts = shuffle([cur.k, ...shuffle(pool.filter((i) => i !== cur.k)).slice(0, choices - 1)]);
    field.replaceChildren(...opts.map((k, j) => h('button', { class: `gm-bubble b${j}`, style: { animationDelay: `${j * 0.4}s` }, onclick: (e: Event) => {
      const el = e.currentTarget as HTMLElement;
      if (locked) return;
      locked = true;
      if (k === cur.k) { sfx('right', 0.6); score++; el.classList.add('pop'); setTimeout(round, 350); }
      else { sfx('wrong', 0.6); el.classList.add('miss'); setTimeout(round, 700); }
      scoreEl.textContent = `${L.score} ${score}`;
    } }, L.ints[k])));
    hear();
  };
  scoreEl.textContent = `${L.score} 0`;
  root.append(head(back, L.g[1][0], levelChip(lv), scoreEl), timeEl, h('button', { class: 'lv-listen', onclick: hear }, L.listen), field);
  const t = setInterval(() => {
    if (!root.isConnected) return clearInterval(t);
    left--; (timeEl.firstChild as HTMLElement).style.width = `${(left / 60) * 100}%`;
    if (left <= 0) { clearInterval(t); award(score * 5); reportResult(score >= goal, 1); root.replaceChildren(endScreen(L.over, `${L.score} ${score} / ${goal}`, score * 5, score >= goal, () => root.replaceWith(bubbles(award, back)), back)); }
  }, 1000);
  round();
  return root;
}

/** 2. Scale Builder: click the notes of the scale in order on a two-octave keyboard (5 scales). */
function scales(award: (xp: number) => void, back: () => void): HTMLElement {
  const L = tr(), STEPS = [[0, 2, 4, 5, 7, 9, 11, 12], [0, 2, 3, 5, 7, 8, 10, 12], [0, 2, 4, 7, 9, 12]];
  const root = h('div', { class: 'gm-game' });
  let n = 0, errors = 0;
  const lv = gameLevel(2), total = [2, 3, 4, 5, 5, 5][lv - 1], lives = [7, 6, 5, 5, 3, 2][lv - 1];
  const types = [[0], [0, 2], [0, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2]][lv - 1];
  const roots = [[60], [60, 67], [60, 67, 65], [60, 62, 65, 67, 69], [60, 62, 64, 65, 67, 69, 71], [60, 62, 63, 64, 65, 67, 69, 70, 71]][lv - 1];
  const finish = (won: boolean) => {
    const xp = won ? Math.max(10, 50 - errors * 2) : n * 5;
    award(xp);
    reportResult(won, 2);
    root.replaceChildren(endScreen(won ? L.done : tierText().lost, `${L.moves}: ${errors}`, xp, won, () => root.replaceWith(scales(award, back)), back));
  };
  const one = () => {
    if (n >= total) return finish(true);
    const type = types[rnd(types.length)], r = roots[rnd(roots.length)], want = STEPS[type].map((s) => r + s);
    let pos = 0;
    const keys = h('div', { class: 'gm-piano' });
    const whites: number[] = []; for (let m = 60; m <= 84; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) whites.push(m);
    const press = (m: number, el: HTMLElement) => {
      if (pos >= want.length || errors >= lives) return;
      playNote(m, 0, 0.5, 0.7);
      if (m === want[pos]) { el.classList.add('ok'); pos++; if (pos === want.length) { sfx('right', 0.6); n++; setTimeout(one, 600); } }
      else { errors++; sfx('wrong', 0.5); el.classList.add('bad'); setTimeout(() => el.classList.remove('bad'), 300); if (errors >= lives) finish(false); }
    };
    whites.forEach((m, i) => {
      const w = h('button', { class: 'gm-white', 'aria-label': pc(m), onclick: (e: Event) => press(m, e.currentTarget as HTMLElement) }, m % 12 === 0 ? pc(m) : '');
      keys.append(w);
      if (![4, 11].includes(m % 12) && m < 84) keys.append(h('button', { class: 'gm-black', style: { left: `${((i + 1) / whites.length) * 100 - 1.8}%` }, 'aria-label': pc(m + 1), onclick: (e: Event) => press(m + 1, e.currentTarget as HTMLElement) }));
    });
    root.replaceChildren(head(back, L.g[2][0], levelChip(lv), h('span', { class: 'chip' }, `${n + 1}/${total}`)), h('div', { class: 'gm-ask' }, h('small', {}, L.build), h('b', {}, `${pc(r)} ${L.scales[type]}`)), keys);
  };
  one();
  return root;
}

/** 3. Chord Memory: 6 pairs, chord name ↔ its notes. */
function memory(award: (xp: number) => void, back: () => void): HTMLElement {
  const L = tr(), Q: [string, number[]][] = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['dim', [0, 3, 6]]];
  const root = h('div', { class: 'gm-game' });
  const lv = gameLevel(3), max = [9, 14, 20, 18, 16, 15][lv - 1];
  // levels 1 to 3 use fixed easy chords, then random roots with more chord families
  const easy: [number, number][] = [[0, 0], [5, 0], [7, 0], [9, 1], [2, 1], [4, 1]];
  const chosen: [number, number][] = lv <= 3 ? easy.slice(0, [3, 4, 6][lv - 1]) : shuffle([0, 2, 4, 5, 7, 9, 10]).slice(0, 6).map((r, i): [number, number] => [r, i % (lv - 2)]);
  const pairs = chosen.map(([r, q], i) => { const [s, iv] = Q[q]; return { id: i, name: pc(r) + s, notes: iv.map((x) => pc(r + x)).join(' '), midis: iv.map((x) => 60 + r + x) }; });
  const cards = shuffle(pairs.flatMap((p) => [{ p, face: p.name, kind: 'n' }, { p, face: p.notes, kind: 'v' }]));
  let open: { el: HTMLElement; id: number }[] = [], found = 0, moves = 0, lock = false;
  const movesEl = h('span', { class: 'chip' }, `${L.moves} 0/${max}`);
  const lose = () => {
    lock = true;
    setTimeout(() => { award(found * 5); reportResult(false, 3); root.replaceChildren(endScreen(tierText().lost, `${L.moves}: ${moves}`, found * 5, false, () => root.replaceWith(memory(award, back)), back)); }, 750);
  };
  const grid = h('div', { class: 'gm-mem' }, ...cards.map((c) => h('button', { class: `gm-cardm k${c.kind}`, onclick: (e: Event) => {
    const el = e.currentTarget as HTMLElement;
    if (lock || el.classList.contains('up')) return;
    el.classList.add('up'); el.textContent = c.face; open.push({ el, id: c.p.id });
    if (open.length < 2) return;
    moves++; movesEl.textContent = `${L.moves} ${moves}/${max}`;
    const [a, b] = open; open = [];
    if (a.id === b.id) { a.el.classList.add('match'); b.el.classList.add('match'); sfx('right', 0.6); c.p.midis.forEach((m) => playNote(m, 0.05, 0.9, 0.55)); found++;
      if (found === pairs.length) setTimeout(() => { const xp = Math.max(15, 60 - (moves - 6) * 3); award(xp); reportResult(true, 3); root.replaceChildren(endScreen(L.done, `${L.moves}: ${moves}`, xp, true, () => root.replaceWith(memory(award, back)), back)); }, 700); }
    else { sfx('wrong', 0.5); lock = true; setTimeout(() => { for (const x of [a, b]) { x.el.classList.remove('up'); x.el.textContent = ''; } lock = false; }, 800); }
    if (moves >= max && found < pairs.length) lose();
  } }, '')));
  root.append(head(back, L.g[3][0], levelChip(lv), movesEl), grid);
  return root;
}
