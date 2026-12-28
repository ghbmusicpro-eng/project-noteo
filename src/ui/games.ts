/**
 * All the games of the path. Each one works at any level, from 1 to infinity: the level widens the notes, the keys,
 * the tempo or the choices, and every round is made up on the spot. Two frames do the work: play.ts (questions) and
 * tiles.ts (notes that slide or fall).
 */
import { h } from './dom';
import { playNote, stopSequence } from '../io/audio';
import { GAME_IDS, type GameId } from '../core/journey';
import { RHYTHMS, TUNES } from '../core/tunes';
import { fallGame, tilesGame } from './tiles';
import { bubble, cards, checkBar, listenButton, noto, playRounds, slider, staveBox, type GameCtx, type GameView, type Round, type Table } from './play';
import type { Ask } from '../core/worlds';
import { above, cap, chordName, GLYPH, keySpan, kindName, midiOf, nameOf, say, spell, staveSvg, triad, TRIADS, valueName, valueSvg, writtenName, type ChordKind } from './stave';
import type { Spelling } from '../core/notation';

const rnd = (n: number) => Math.floor(Math.random() * n), pick = <T,>(a: readonly T[]): T => a[rnd(a.length)];
const shuffle = <T,>(a: readonly T[]): T[] => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** The right answer and three others, in a random place. */
const among = <T,>(answer: T, others: readonly T[], n = 4): T[] => shuffle([answer, ...shuffle(others.filter((x) => x !== answer)).slice(0, n - 1)]);
const WHITE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79];
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
/** Keys in the order they are learned: root of the scale and its number of sharps or flats. */
const KEYS: [root: number, fifths: number][] = [[60, 0], [67, 1], [65, -1], [62, 2], [58, -2], [69, 3], [63, -3], [64, 4], [56, -4], [71, 5], [61, -5]];
const keyName = (root: number, fifths: number) => `${nameOf(root, fifths)} ${kindName('maj')}`;
const playAll = (midis: number[], gap: number, together = false, vel = 0.65) => { midis.forEach((m, i) => playNote(m, 0.05 + i * gap, gap * 0.95, vel)); if (together) midis.forEach((m) => playNote(m, 0.15 + midis.length * gap, 1.5, vel * 0.9)); };
const says = (img: HTMLElement, html: string) => h('div', { class: 'pl-says' }, img, bubble(html));
const chips = (items: { text: string; state: 'ok' | 'now' | 'todo' | '' }[]) => h('div', { class: 'pl-row' }, ...items.map((c) => h('span', { class: `pl-chip ${c.state}` }, c.text)));

// ---------------------------------------------------------------- notes that come to the player
const fall = (c: GameCtx) => { const t = TUNES[(c.level - 1) % TUNES.length]; return fallGame({ notes: t.notes, title: say(...t.title), fifths: t.fifths, bpm: clamp(58 + c.level * 6, 60, 150), inputs: c.inputs, onBack: c.back, onNext: c.back, award: c.award, onEnd: c.onEnd }); };
const scaleOf = (level: number) => { const [root, fifths] = KEYS[(level - 1) % KEYS.length]; const up = MAJOR.map((s) => root + s); return { root, fifths, up, steps: [...up, ...up.slice(0, -1).reverse()].map((m) => [m]) }; };
const sliding = (c: GameCtx, level: number, bpm: number) => { const s = scaleOf(level); return tilesGame({ steps: s.steps, fifths: s.fifths, bpm, label: keyName(s.root, s.fifths), chips: s.up.map((m) => nameOf(m, s.fifths)), inputs: c.inputs, onBack: c.back, onNext: c.back, award: c.award, onEnd: c.onEnd }); };
const tiles = (c: GameCtx) => sliding(c, 1, clamp(70 + c.level * 5, 75, 160));
const scales = (c: GameCtx) => sliding(c, c.level, 80 + Math.floor((c.level - 1) / KEYS.length) * 15);
const melody = (c: GameCtx) => {
  const t = TUNES[(c.level - 1) % TUNES.length];
  let at = 0;
  const chords = t.chords.map(([root, kind, beats]) => { const s = spell(48 + root, t.fifths), one = { at, beats, notes: triad(s, kind).map(midiOf), name: writtenName(s) + (kind === 'min' ? 'm' : '') }; at += beats; return one; });
  return tilesGame({ steps: t.notes.map(([m]) => [m]), beats: t.notes.map(([, b]) => b), chords, fifths: t.fifths, bpm: clamp(56 + c.level * 4, 60, 132), label: say(...t.title), inputs: c.inputs, onBack: c.back, onNext: c.back, award: c.award, onEnd: c.onEnd });
};
const rhythm = (c: GameCtx) => { const bars = Array.from({ length: 6 }, () => pick(RHYTHMS[clamp(rnd(2) + Math.ceil(c.level / 2) - 1, 0, RHYTHMS.length - 1)])).flat(); return tilesGame({ steps: bars.map(() => [71]), beats: bars, rhythm: true, bpm: clamp(60 + c.level * 4, 64, 140), label: say('Rhythm', 'Rythme', 'Ritmo'), inputs: c.inputs, onBack: c.back, onNext: c.back, award: c.award, onEnd: c.onEnd }); };

// ---------------------------------------------------------------- questions
/** A kind of question: how many make a game of their own, and how to make each one up. */
interface Questions { count: number; make: (c: GameCtx) => (i: number) => Round }
const NUMBERS = () => [say('Unison', 'Unisson', 'Unísono'), say('Second', 'Seconde', 'Segunda'), say('Third', 'Tierce', 'Tercera'), say('Fourth', 'Quarte', 'Cuarta'), say('Fifth', 'Quinte', 'Quinta'), say('Sixth', 'Sixte', 'Sexta'), say('Seventh', 'Septième', 'Séptima'), say('Octave', 'Octave', 'Octava')];
const intervals: Questions = { count: 8, make: (c) => () => {
  const fine = c.level > 3, sizes = c.level < 2 ? [2, 3, 5, 8] : [2, 3, 4, 5, 6, 7, 8];
  if (!fine) {
    const size = pick(sizes), low = spell(pick(WHITE.slice(0, 5))), top = above(low, size - 1, 0), high: Spelling = { ...top, alter: 0 }, midis = [midiOf(low), midiOf(high)], N = NUMBERS();
    const letters = Array.from({ length: size }, (_, i) => writtenName({ ...above(low, i, 0), alter: 0 }));
    return { title: say('Which interval is this?', 'Quel est cet intervalle ?', '¿Qué intervalo es?'), build: (t) => {
      const play = () => playAll(midis, 0.7);
      t.stage.append(listenButton(play), staveBox(staveSvg([{ notes: [low], name: writtenName(low) }, { notes: [high], name: writtenName(high) }])));
      t.foot.append(cards(among(size, sizes).sort((a, b) => a - b).map((n) => ({ label: N[n - 1], ok: n === size })), (ok) => t.done(ok, N[size - 1], say(`The trick: count the note names from the first to the last. ${letters.join(', ')}: that makes ${size}.`, `L’astuce : compte les noms de notes, de la première à la dernière. ${letters.join(', ')} : ça fait ${size}.`, `El truco: cuenta los nombres de las notas, de la primera a la última. ${letters.join(', ')}: son ${size}.`))));
      t.later(350, play);
    } };
  }
  const QUAL: [semis: number, letters: number, en: string, fr: string, es: string][] = [[1, 1, 'Minor second', 'Seconde mineure', 'Segunda menor'], [2, 1, 'Major second', 'Seconde majeure', 'Segunda mayor'], [3, 2, 'Minor third', 'Tierce mineure', 'Tercera menor'], [4, 2, 'Major third', 'Tierce majeure', 'Tercera mayor'], [5, 3, 'Perfect fourth', 'Quarte juste', 'Cuarta justa'], [7, 4, 'Perfect fifth', 'Quinte juste', 'Quinta justa'], [8, 5, 'Minor sixth', 'Sixte mineure', 'Sexta menor'], [9, 5, 'Major sixth', 'Sixte majeure', 'Sexta mayor'], [10, 6, 'Minor seventh', 'Septième mineure', 'Séptima menor'], [11, 6, 'Major seventh', 'Septième majeure', 'Séptima mayor'], [12, 7, 'Octave', 'Octave', 'Octava']];
  const pool = c.level < 5 ? QUAL.slice(2, 6) : c.level < 7 ? QUAL.slice(0, 8) : QUAL, q = pick(pool), low = spell(pick([60, 62, 64, 65, 67])), high = above(low, q[1], q[0]), nm = (x: typeof q) => say(x[2], x[3], x[4]);
  return { title: say('Which interval is this?', 'Quel est cet intervalle ?', '¿Qué intervalo es?'), build: (t) => {
    const play = () => playAll([midiOf(low), midiOf(high)], 0.7, true);
    t.stage.append(listenButton(play), staveBox(staveSvg([{ notes: [low], name: writtenName(low) }, { notes: [high], name: writtenName(high) }])));
    t.foot.append(cards(among(q, pool).sort((a, b) => a[0] - b[0]).map((x) => ({ label: nm(x), ok: x === q })), (ok) => t.done(ok, nm(q), say(`The trick: count the keys one by one, black ones too. From ${writtenName(low)} to ${writtenName(high)}: ${q[0]} semitone${q[0] > 1 ? 's' : ''}.`, `L’astuce : compte les touches une par une, les noires aussi. De ${writtenName(low)} à ${writtenName(high)} : ${q[0]} demi-ton${q[0] > 1 ? 's' : ''}.`, `El truco: cuenta las teclas una a una, también las negras. De ${writtenName(low)} a ${writtenName(high)}: ${q[0]} semitono${q[0] > 1 ? 's' : ''}.`))));
    t.later(350, play);
  } };
} };

const KIND_TIP = () => say('Count from the bottom note. 4 then 3: major. 3 then 4: minor. 3 and 3: diminished. 4 and 4: augmented.', 'Compte depuis la note du bas. 4 puis 3 : majeur. 3 puis 4 : mineur. 3 et 3 : diminué. 4 et 4 : augmenté.', 'Cuenta desde la nota de abajo. 4 y 3: mayor. 3 y 4: menor. 3 y 3: disminuido. 4 y 4: aumentado.');
const FEEL = (k: ChordKind) => ({ maj: say('It sounds bright and happy.', 'Il sonne clair et joyeux.', 'Suena claro y alegre.'), min: say('It sounds sad and soft.', 'Il sonne triste et doux.', 'Suena triste y suave.'), dim: say('It sounds tense, like in a scary film.', 'Il sonne tendu, comme dans un film qui fait peur.', 'Suena tenso, como en una película de miedo.'), aug: say('It floats, like in a dream.', 'Il flotte, comme dans un rêve.', 'Flota, como en un sueño.') })[k];
function steps(kind: ChordKind): HTMLElement { // the distances between the three notes, in semitones
  const [a, b] = TRIADS[kind], u = 34, dot = (x: number) => `<circle cx="${x}" cy="10" r="7"/>`, box = h('div', {});
  box.innerHTML = `<svg viewBox="0 0 320 38" width="100%" style="max-width:320px;display:block;margin:6px auto 0" aria-hidden="true"><g fill="currentColor" font-size="13" font-weight="900" text-anchor="middle">${dot(24)}${dot(24 + a * u)}${dot(24 + (a + b) * u)}<path d="M34 10H${14 + a * u}M${34 + a * u} 10H${14 + (a + b) * u}" stroke="currentColor" stroke-width="3" stroke-dasharray="3 5"/><text x="${24 + (a * u) / 2}" y="34">${a} ${say('semitones', 'demi-tons', 'semitonos')}</text><text x="${24 + a * u + (b * u) / 2}" y="34">${b} ${say('semitones', 'demi-tons', 'semitonos')}</text></g></svg>`;
  return box;
}
/** The chord on this key, named with the fewest signs: C♯ diminished rather than D♭ diminished. */
const triadOn = (midi: number, kind: ChordKind): Spelling[] => [-2, 2].map((f) => triad(spell(midi, f), kind)).sort((a, b) => a.reduce((n, s) => n + Math.abs(s.alter) ** 2, 0) - b.reduce((n, s) => n + Math.abs(s.alter) ** 2, 0))[0];
const kindsFor = (level: number): ChordKind[] => (level < 2 ? ['maj', 'min'] : level < 3 ? ['maj', 'min', 'dim'] : ['maj', 'min', 'dim', 'aug']);
const rootsFor = (level: number) => (level < 3 ? [60, 62, 65, 67] : level < 5 ? [60, 62, 64, 65, 67] : [58, 60, 61, 62, 63, 64, 65, 66, 67]);
const chords: Questions = { count: 8, make: (c) => () => {
  const kinds = kindsFor(c.level), kind = pick(kinds), notes = triadOn(pick(rootsFor(c.level)), kind), midis = notes.map(midiOf);
  return { title: say('What kind of chord is this?', 'Quel est cet accord ?', '¿Qué acorde es?'), build: (t) => {
    const play = () => playAll(midis, 0.4, true);
    t.stage.append(listenButton(play), staveBox(staveSvg([{ notes, name: writtenName(notes[0]) }], { names: true })));
    t.foot.append(cards(kinds.map((k) => ({ label: cap(kindName(k)), ok: k === kind })), (ok) => t.done(ok, chordName(notes[0], kind), h('div', {}, h('p', {}, `${KIND_TIP()} ${FEEL(kind)}`), steps(kind)))));
    t.later(350, play);
  } };
} };

const PLACES = () => [say('Root position', 'Position de base', 'Posición fundamental'), say('First inversion', 'Premier renversement', 'Primera inversión'), say('Second inversion', 'Deuxième renversement', 'Segunda inversión')];
const inversions: Questions = { count: 8, make: (c) => () => {
  const kind: ChordKind = c.level < 3 ? 'maj' : pick(['maj', 'min']), base = triadOn(pick(rootsFor(c.level).filter((m) => m <= 65)), kind), turn = rnd(3), up = (s: Spelling) => ({ ...s, octave: s.octave + 1 });
  const notes = turn === 0 ? base : turn === 1 ? [base[1], base[2], up(base[0])] : [base[2], up(base[0]), up(base[1])], P = PLACES(), low = writtenName(notes[0]), root = writtenName(base[0]);
  const role = [say('the root', 'la note qui donne son nom à l’accord', 'la nota que da nombre al acorde'), say('the third', 'la tierce', 'la tercera'), say('the fifth', 'la quinte', 'la quinta')][turn];
  return { title: chordName(base[0], kind), sub: say('Which note is at the bottom? Find the inversion.', 'Quelle note est en bas ? Trouve le renversement.', '¿Qué nota está abajo? Encuentra la inversión.'), build: (t) => {
    const play = () => playAll(notes.map(midiOf), 0.35, true);
    t.stage.append(listenButton(play), staveBox(staveSvg([{ notes }], { names: false })));
    const box = cards(P.map((p, i) => ({ label: p, ok: i === turn })), (ok) => t.done(ok, P[turn], say(`The trick: look only at the lowest note. Here it is ${low}, ${role} of ${root}. The chord keeps its name, it is just stacked in another order.`, `L’astuce : regarde seulement la note du bas. Ici c’est ${low}, ${role}. L’accord garde son nom, ses notes sont juste empilées dans un autre ordre.`, `El truco: mira solo la nota más baja. Aquí es ${low}, ${role}. El acorde conserva su nombre, solo cambia el orden de las notas.`)), 'one');
    t.foot.append(box);
    t.later(350, play);
  } };
} };

/** Progressions: scale degrees and what they do, in a few keys. */
const DEGREES: Record<number, [roman: string, letters: number, semis: number, kind: ChordKind]> = { 1: ['I', 0, 0, 'maj'], 2: ['ii', 1, 2, 'min'], 3: ['iii', 2, 4, 'min'], 4: ['IV', 3, 5, 'maj'], 5: ['V', 4, 7, 'maj'], 6: ['vi', 5, 9, 'min'] };
const PROGRESSIONS: [line: number[], en: string, fr: string, es: string][] = [
  [[1, 4, 5, 1], 'Leave home, travel, build tension, come home: the base of thousands of songs.', 'On part de la maison, on voyage, ça se tend, on rentre : la base de milliers de chansons.', 'Salimos de casa, viajamos, se tensa, volvemos: la base de miles de canciones.'],
  [[1, 5, 6, 4], 'The most famous pop loop.', 'La boucle la plus connue de la pop.', 'El bucle más famoso del pop.'], [[1, 6, 4, 5], 'The sound of 1950s ballads.', 'Le son des slows des années 50.', 'El sonido de las baladas de los 50.'],
  [[2, 5, 1], 'The heart of jazz: ii prepares, V pulls, I rests.', 'Le cœur du jazz : ii prépare, V attire, I repose.', 'El corazón del jazz: ii prepara, V atrae, I descansa.'], [[1, 3, 4, 5], 'It climbs step by step towards the tension of V.', 'Ça monte pas à pas vers la tension du V.', 'Sube paso a paso hacia la tensión del V.'], [[6, 4, 1, 5], 'The same loop, but it starts on the sad chord.', 'La même boucle, mais elle démarre sur l’accord triste.', 'El mismo bucle, pero empieza en el acorde triste.'],
];
const progressions: Questions = { count: 6, make: (c) => () => {
  const [line, ...why] = pick(PROGRESSIONS.slice(0, clamp(1 + c.level, 2, PROGRESSIONS.length))), [key, fifths] = pick(KEYS.slice(0, clamp(c.level, 1, 6))), tonic = spell(key > 64 ? key - 12 : key, fifths), hole = 1 + rnd(line.length - 1);
  const chordAt = (d: number) => triad(above(tonic, DEGREES[d][1], DEGREES[d][2]), DEGREES[d][3]), label = (d: number) => `${DEGREES[d][0]} · ${writtenName(chordAt(d)[0])}${DEGREES[d][3] === 'min' ? 'm' : ''}`;
  const play = () => line.forEach((d, i) => chordAt(d).forEach((n) => playNote(midiOf(n) - 0, 0.1 + i * 0.95, 0.9, 0.5)));
  return { title: say('Which chord is missing?', 'Quel accord manque ?', '¿Qué acorde falta?'), sub: `${say('In', 'En', 'En')} ${keyName(midiOf(tonic), fifths)}`, build: (t) => {
    const row = chips(line.map((d, i) => ({ text: i === hole ? '?' : label(d), state: i === hole ? 'todo' : '' as const })));
    t.stage.append(says(noto('mascot-piano', 104), say('Listen to the whole loop.', 'Écoute toute la boucle.', 'Escucha todo el bucle.')), listenButton(play), h('div', { style: { margin: 'auto 0' } }, row));
    const options = among(line[hole], [1, 2, 4, 5, 6].filter((d) => d !== line[hole - 1]));
    t.foot.append(cards(options.map((d) => ({ label: label(d), ok: d === line[hole] })), (ok) => { row.children[hole].textContent = label(line[hole]); row.children[hole].className = 'pl-chip ok'; t.done(ok, line.map((d) => DEGREES[d][0]).join(' – '), say(why[0], why[1], why[2])); }));
    t.later(350, play);
  } };
} };

const measure: Questions = { count: 6, make: (c) => () => {
  const values = c.level < 2 ? [1, 2] : c.level < 4 ? [0.5, 1, 2] : [0.5, 1, 1.5, 2, 3], target = pick(c.level < 3 ? [2, 4] : [2, 3, 4]);
  let left = target; const right: number[] = [];
  while (left > 0 && right.length < 5) { const v = pick(values.filter((x) => x <= left && (right.length < 4 || x === left))) ?? left; right.push(v); left -= v; }
  const set = shuffle([...right, ...Array.from({ length: Math.max(1, 6 - right.length) }, () => pick(values))]);
  return { title: say('Fill the bar', 'Remplis la mesure', 'Completa el compás'), sub: say(`Pick cards that last as long as a ${valueName(target).toLowerCase()}.`, `Choisis des cartes qui durent autant qu’une ${valueName(target).toLowerCase()}.`, `Elige cartas que duren lo mismo que una ${valueName(target).toLowerCase()}.`), build: (t) => {
    const on = new Set<number>(), fill = h('div', { class: 'pl-fill' }), big = h('div', { class: 'pl-card', style: { minHeight: '104px', minWidth: '92px' } });
    big.innerHTML = valueSvg(target, 86);
    const sum = () => [...on].reduce((a, i) => a + set[i], 0);
    const go = h('button', { class: 'pl-go', disabled: true, onclick: () => { const ok = Math.abs(sum() - target) < 1e-6; t.done(ok, say(`${valueName(target)}: ${target} beats`, `${valueName(target)} : ${target} temps`, `${valueName(target)}: ${target} tiempos`), say(`The trick: count the beats. ${right.map((v) => `${valueName(v).toLowerCase()} ${v}`).join(' + ')} = ${target}.`, `L’astuce : compte les temps. ${right.map((v) => `${valueName(v).toLowerCase()} ${String(v).replace('.', ',')}`).join(' + ')} = ${target}.`, `El truco: cuenta los tiempos. ${right.map((v) => `${valueName(v).toLowerCase()} ${String(v).replace('.', ',')}`).join(' + ')} = ${target}.`)); } }, say('Check', 'Vérifier', 'Comprobar')) as HTMLButtonElement;
    const paint = () => { const s = sum(); fill.replaceChildren(...Array.from({ length: Math.max(target, Math.ceil(s)) }, (_, i) => { const part = clamp(s - i, 0, 1), box = h('span', { class: part >= 1 ? (i >= target ? 'over' : 'on') : '', style: { flex: '1' } }, String(i + 1)); if (part > 0 && part < 1) box.style.background = `linear-gradient(90deg, #4C5BD4 ${part * 100}%, #fff ${part * 100}%)`; return box; })); go.disabled = !on.size; };
    const grid = h('div', { class: 'pl-cards three' }, ...set.map((v, i) => { const b = h('button', { class: 'pl-card', 'aria-pressed': 'false', onclick: () => { if (on.has(i)) on.delete(i); else { on.add(i); playNote(72, 0, v * 0.5, 0.5); } b.classList.toggle('sel', on.has(i)); b.setAttribute('aria-pressed', String(on.has(i))); paint(); } }); b.innerHTML = `${valueSvg(v, 72)}<small>${valueName(v)}</small>`; return b; }));
    t.stage.append(h('div', { class: 'pl-says' }, big, h('b', { style: { fontSize: '28px' } }, '='), h('b', { style: { fontSize: '18px' } }, `${target} ${say('beats', 'temps', 'tiempos')}`)), fill);
    t.foot.append(grid, checkBar(go)); paint();
  } };
} };

/** Notes to find on the piano, one after the other. */
function find(t: Table, line: number[], o: { shown?: number; ghost?: boolean; replay: () => void; end: () => void; onStep?: (i: number) => void }) {
  let i = o.shown ?? 0;
  // by ear, the keyboard always starts on the same C, so that it gives nothing away
  const view = t.piano(...keySpan(o.shown === 0 ? line : [...line, 60, 72]), (m) => {
    if (i >= line.length) return;
    if (m % 12 === line[i] % 12) { view.flash(m, 'ok'); i++; o.onStep?.(i); if (i >= line.length) t.later(450, o.end); } else { view.flash(m, 'bad'); if (t.miss()) t.later(500, o.replay); }
  });
  o.onStep?.(i);
  return view;
}
const wander = (level: number, length: number, leap = 1 + Math.floor(level / 2)) => { const pool = WHITE.slice(0, clamp(4 + level, 5, 8)); let at = rnd(3); return Array.from({ length }, (_, i) => { if (i) { const d = (1 + rnd(leap)) * (Math.random() < 0.5 ? -1 : 1); at = at + d < 0 || at + d >= pool.length ? at - d : at + d; at = clamp(at, 0, pool.length - 1); } return pool[at]; }); };
const dictation: Questions = { count: 5, make: (c) => () => {
  const line = wander(c.level, clamp(2 + c.level, 3, 7)), play = () => playAll(line, 0.6);
  return { title: say('Listen, then play it back', 'Écoute, puis rejoue', 'Escucha y repite'), sub: say(`Find the ${line.length} notes on the piano. The first one is given.`, `Trouve les ${line.length} notes sur le piano. La première est donnée.`, `Encuentra las ${line.length} notas en el piano. La primera está dada.`), build: (t) => {
    const box = staveBox('');
    t.stage.append(listenButton(play), box, noto('mascot-phones', 84));
    find(t, line, { shown: 1, replay: play, onStep: (i) => { box.innerHTML = staveSvg(line.map((m, k) => (k < i ? { notes: [spell(m)], color: k ? '#0B7A4E' : undefined, name: nameOf(m) } : { notes: [], ghost: true, name: '?' }))); }, end: () => t.done(true, line.map((m) => nameOf(m)).join(' '), say('The trick: hum the note, then ask yourself if the next one goes up or down.', 'L’astuce : fredonne la note, puis demande-toi si la suivante monte ou descend.', 'El truco: tararea la nota y pregúntate si la siguiente sube o baja.')) });
    t.later(400, play);
  } };
} };
const repeat: Questions = { count: 5, make: (c) => { // one more note at each round, on the same tune
  const line = wander(c.level, clamp(6 + c.level, 6, 12));
  return (r) => {
    const part = line.slice(0, r + 2);
    return { title: say('Repeat after Noto', 'Répète après Noto', 'Repite con Noto'), sub: say('He adds one note at each round.', 'Il ajoute une note à chaque tour.', 'Añade una nota en cada ronda.'), build: (t) => {
      const row = h('div', {}), show = () => part.forEach((m, i) => t.later(i * 520, () => { playNote(m, 0, 0.5, 0.7); view.flash(m, 'ok', 380); }));
      t.stage.append(noto('mascot-phones', 128), listenButton(show), row);
      const view = find(t, part, { replay: show, onStep: (i) => row.replaceChildren(chips(part.map((m, k) => ({ text: k < i ? nameOf(m) : k === i ? '♪' : '·', state: k < i ? 'ok' : k === i ? 'now' : 'todo' })))), end: () => t.done(true, say(`${part.length} notes!`, `${part.length} notes !`, `¡${part.length} notas!`), part.map((m) => nameOf(m)).join(' ')) });
      t.later(500, show);
    } };
  };
} };

const climb: Questions = { count: 3, make: (c) => (r) => {
  const [root, fifths] = KEYS[(c.level - 1 + (c.level > 1 ? r : 0)) % KEYS.length], up = MAJOR.map((s) => root + s);
  return { title: say('Help Noto climb', 'Aide Noto à grimper', 'Ayuda a Noto a subir'), sub: `${say('Play the scale:', 'Joue la gamme :', 'Toca la escala:')} ${keyName(root, fifths)}`, build: (t) => {
    const stairs = h('div', { class: 'pl-stairs' }), hero = noto('mascot-happy', 64), tip = bubble(''), top = (i: number) => 18 + (MAJOR[i] / 12) * 62;
    const blocks = up.map((m, i) => h('i', { style: { left: `${i * 12.5}%`, width: '12%', height: `calc(${top(i)}% + 14px)` } }, '')); stairs.append(...blocks, hero);
    t.stage.append(tip, stairs);
    find(t, up, { shown: 0, replay: () => {}, onStep: (i) => {
      blocks.forEach((b, k) => { b.className = k < i ? 'ok' : k === i ? 'now' : ''; b.textContent = k < i || k === 0 ? nameOf(up[k], fifths) : '?'; });
      const at = Math.max(0, i - 1); hero.style.left = `${at * 12.5 + 6}%`; hero.style.bottom = i ? `calc(${top(at)}% - 4px)` : `calc(${top(0)}% - 4px)`;
      const gap = i ? MAJOR[i] - MAJOR[i - 1] : 0;
      tip.innerHTML = i === 0 ? say('Start here!', 'On part d’ici !', '¡Empezamos aquí!') : i >= up.length ? '★' : gap === 1 ? say('Small step: one semitone, the very next key.', 'Petite marche : un demi-ton, la touche juste à côté.', 'Paso pequeño: un semitono, la tecla de al lado.') : say('Big step: one tone, skip one key.', 'Grande marche : un ton, saute une touche.', 'Paso grande: un tono, salta una tecla.');
    }, end: () => t.done(true, keyName(root, fifths), say('Every major scale has the same stairs: tone, tone, semitone, tone, tone, tone, semitone.', 'Toutes les gammes majeures ont le même escalier : ton, ton, demi-ton, ton, ton, ton, demi-ton.', 'Todas las escalas mayores tienen la misma escalera: tono, tono, semitono, tono, tono, tono, semitono.')) });
  } };
} };

const readable = (level: number, bass?: boolean) => (bass ? [48, 50, 52, 53, 55, 57, 59, 60, 47, 45, 43].slice(0, 5 + level * 2) : level < 3 ? WHITE.slice(0, 5 + level * 2) : level < 5 ? WHITE : [...WHITE, 61, 63, 66, 68, 70]);
const mini = (s: Spelling, clef: 'treble' | 'bass' = 'treble') => { const b = h('div', { style: { width: '100%', maxWidth: '170px' } }); b.innerHTML = staveSvg([{ notes: [s] }], { width: 170, gap: 13, names: false, clef }); return b; };
const feed: Questions = { count: 8, make: (c) => () => {
  const pool = readable(c.level, c.bass), m = pick(pool), s = spell(m, 0, 1), others = pool.filter((x) => x % 12 !== m % 12).sort((a, b) => Math.abs(a - m) - Math.abs(b - m)).slice(0, 5);
  return { title: say('Noto is hungry!', 'Noto a faim !', '¡Noto tiene hambre!'), build: (t) => {
    const hero = noto('mascot-happy', 140), ask = bubble(say(`I want a <em>${writtenName(s)}</em>!`, `Je veux un <em>${writtenName(s)}</em> !`, `¡Quiero un <em>${writtenName(s)}</em>!`));
    t.stage.append(ask, hero, h('p', { class: 'pl-sub', style: { marginTop: 'auto' } }, say('Give him the right note', 'Donne-lui la bonne note', 'Dale la nota correcta')));
    t.foot.append(cards(among(m, others).map((x) => ({ label: mini(spell(x, 0, 1), c.bass ? 'bass' : 'treble'), ok: x === m })), (ok) => { playNote(m, 0, 0.8, 0.7); hero.src = `./noteo/${ok ? 'cheer-g' : 'oops-g'}.svg`; t.done(ok, writtenName(s), c.bass ? say('The trick: the two dots of the clef hug the F line. Count from there.', 'L’astuce : les deux points de la clé entourent la ligne du Fa. Compte à partir de là.', 'El truco: los dos puntos de la clave rodean la línea del Fa. Cuenta desde ahí.') : say('The trick: the curl of the clef sits on the G line. Count from there, line and space in turn.', 'L’astuce : la boucle de la clé est posée sur la ligne du Sol. Compte à partir de là, ligne puis interligne.', 'El truco: el rizo de la clave está en la línea del Sol. Cuenta desde ahí, línea y espacio por turnos.')); }));
  } };
} };

const pairs: Questions = { count: 3, make: (c) => () => {
  const seen = new Set<number>(), set = shuffle(readable(c.level, c.bass)).filter((m) => !seen.has(m % 12) && seen.add(m % 12)).slice(0, 5);
  return { title: say('Find the pairs', 'Trouve les paires', 'Encuentra las parejas'), build: (t) => {
    let from: { side: number; m: number; el: HTMLElement } | null = null, left = set.length;
    const tap = (side: number, m: number) => (e: Event) => {
      const el = e.currentTarget as HTMLElement;
      if (el.classList.contains('ok')) return;
      if (side) playNote(m, 0, 0.6, 0.6);
      if (!from || from.side === side) { from?.el.classList.remove('sel'); from = { side, m, el }; el.classList.add('sel'); return; }
      const a = from; from = null; a.el.classList.remove('sel');
      if (a.m === m) { for (const x of [a.el, el]) x.classList.add('ok'); if (!--left) t.later(400, () => t.done(true, say('All matched!', 'Tout est relié !', '¡Todo emparejado!'), set.map((x) => nameOf(x)).join(' '))); return; }
      for (const x of [a.el, el]) { x.classList.add('ko'); window.setTimeout(() => x.classList.remove('ko'), 450); } t.miss();
    };
    const right = shuffle(set), grid = h('div', { class: 'pl-cards pairs' });
    shuffle(set).forEach((m, i) => grid.append(h('button', { class: 'pl-card', onclick: tap(0, m) }, h('span', {}, nameOf(m))), h('button', { class: 'pl-card', 'aria-label': say('Note on the staff', 'Note sur la portée', 'Nota en el pentagrama'), onclick: tap(1, right[i]) }, mini(spell(right[i]), c.bass ? 'bass' : 'treble'))));
    t.stage.append(says(noto('mascot-think', 78), say('Each note has its name.', 'Chaque note a son nom.', 'Cada nota tiene su nombre.'))); t.foot.append(grid);
  } };
} };

const build: Questions = { count: 6, make: (c) => () => {
  const kind = pick(kindsFor(c.level)), notes = triadOn(pick(rootsFor(c.level).filter((m) => m >= 60 && m <= 65)), kind), midis = notes.map(midiOf), name = chordName(notes[0], kind);
  return { title: say('Build the chord', 'Construis l’accord', 'Construye el acorde'), build: (t) => {
    const got = new Set<number>(), box = staveBox(''), row = h('div', {});
    const paint = () => { box.innerHTML = staveSvg([{ notes: notes.filter((_, i) => got.has(i)), ghost: !got.size }], { names: false }); row.replaceChildren(chips(notes.map((n, i) => ({ text: got.has(i) ? writtenName(n) : '?', state: got.has(i) ? 'ok' : 'todo' })))); };
    t.stage.append(says(noto('mascot-happy', 88), say(`Make me a <em>${name}</em>!`, `Fais-moi un <em>${name}</em> !`, `¡Hazme un <em>${name}</em>!`)), box, row);
    const view = t.piano(60, 77, (m) => { const i = midis.findIndex((x, k) => x % 12 === m % 12 && !got.has(k)); if (i < 0) { if (midis.some((x) => x % 12 === m % 12)) return; view.flash(m, 'bad'); t.miss(); return; } got.add(i); view.flash(m, 'ok'); paint(); if (got.size === 3) { playAll(midis, 0.12, true); t.later(900, () => t.done(true, name, h('div', {}, h('p', {}, KIND_TIP()), steps(kind)))); } });
    paint();
  } };
} };

const LOUD: [sign: string, vel: number, en: string, fr: string, es: string][] = [['pp', 0.12, 'pianissimo: very soft', 'pianissimo : très doux', 'pianissimo: muy suave'], ['p', 0.28, 'piano: soft', 'piano : doux', 'piano: suave'], ['mp', 0.42, 'mezzo piano: rather soft', 'mezzo piano : plutôt doux', 'mezzo piano: más bien suave'], ['mf', 0.58, 'mezzo forte: rather loud', 'mezzo forte : plutôt fort', 'mezzo forte: más bien fuerte'], ['f', 0.78, 'forte: loud', 'forte : fort', 'forte: fuerte'], ['ff', 1, 'fortissimo: very loud', 'fortissimo : très fort', 'fortissimo: muy fuerte']];
const signs = (s: string) => [...s].map((x) => ({ p: GLYPH.p, m: GLYPH.m, f: GLYPH.f })[x] ?? x).join('');
const dynamics: Questions = { count: 8, make: (c) => () => {
  const set = c.level < 3 ? [LOUD[1], LOUD[3], LOUD[5]] : c.level < 5 ? [LOUD[0], LOUD[1], LOUD[3], LOUD[4]] : LOUD, at = rnd(set.length), tune = [[60, 64, 67, 72], [67, 65, 64, 62], [60, 62, 64, 67]][rnd(3)], say3 = (x: (typeof LOUD)[number]) => say(x[2], x[3], x[4]);
  const play = (i: number) => tune.forEach((m, k) => playNote(m, 0.05 + k * 0.42, 0.4, set[i][1]));
  return { title: say('Noto is the conductor', 'Le chef, c’est Noto', 'Noto es el director'), sub: say('Listen, then move the cursor to the right loudness.', 'Écoute, puis bouge le curseur jusqu’à la bonne intensité.', 'Escucha y mueve el cursor hasta la intensidad correcta.'), build: (t) => {
    const mid = Math.floor((set.length - 1) / 2), word = h('b', { style: { fontSize: '18px' } }, say3(set[mid])), wedge = h('div', { class: 'pl-wedge' });
    let got = mid;
    wedge.innerHTML = '<svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M100 .5 1 5l99 4.5" fill="none" stroke="currentColor" stroke-width="2.4" vector-effect="non-scaling-stroke"/></svg>';
    const cursor = slider(set.map((x) => signs(x[0])), mid, say('Loudness', 'Intensité', 'Intensidad'), (k) => { got = k; word.textContent = say3(set[k]); }, 'music');
    t.stage.append(noto('mascot-wave', 132), h('div', { class: 'pl-row' }, listenButton(() => play(at)), listenButton(() => play(mid), say('Compare', 'Repère', 'Comparar') + ` ${set[mid][0]}`)), h('div', { class: 'pl-loud' }, word, wedge, cursor));
    const check = () => { const near = set.length > 4 && Math.abs(got - at) === 1; t.done(got === at || near, near ? `${say('Almost:', 'Presque :', 'Casi:')} ${say3(set[at])}` : say3(set[at]), say('p means piano, soft. f means forte, loud. m, mezzo, means “medium”. Doubled, the letter means “very”.', 'p veut dire piano, doux. f veut dire forte, fort. m, mezzo, veut dire « moyennement ». Doublée, la lettre veut dire « très ».', 'p significa piano, suave. f significa forte, fuerte. m, mezzo, significa «medio». Doble, la letra significa «muy».')); };
    t.foot.append(checkBar(h('button', { class: 'pl-go', onclick: check }, say('Check', 'Vérifier', 'Comprobar'))));
    t.later(400, () => play(at));
  } };
} };

const SONGS: Partial<Record<GameId, (c: GameCtx) => GameView>> = { fall, tiles, scales, melody, rhythm };
const QUESTIONS: Partial<Record<GameId, Questions>> = { dictation, intervals, chords, inversions, progressions, measure, climb, feed, repeat, pairs, build, dynamics };
/** A lesson that mixes several kinds of questions, in the order given. */
export function openLesson(list: Ask[], ctx: GameCtx): GameView {
  const made = new Map<string, { make: (i: number) => Round; n: number }>();
  stopSequence();
  return playRounds(ctx, list.length, (i) => {
    const a = list[i], key = `${a.game}${a.level}${a.bass ?? ''}`, m = made.get(key) ?? { make: QUESTIONS[a.game]!.make({ ...ctx, level: a.level, bass: a.bass }), n: 0 };
    made.set(key, m);
    return m.make(m.n++);
  });
}
const TITLES: Record<GameId, [string, string, string]> = {
  fall: ['Piano Tiles', 'Piano Tiles', 'Piano Tiles'], tiles: ['Piano Tiles on the staff', 'Piano Tiles sur la portée', 'Piano Tiles en el pentagrama'], scales: ['Scales', 'Gammes', 'Escalas'], melody: ['Melody and chords', 'Mélodie sur accords', 'Melodía y acordes'], rhythm: ['Rhythm', 'Rythme', 'Ritmo'],
  dictation: ['Dictation', 'Dictée', 'Dictado'], intervals: ['Intervals', 'Intervalles', 'Intervalos'], chords: ['Chords', 'Accords', 'Acordes'], inversions: ['Inversions', 'Renversements', 'Inversiones'], progressions: ['Chord progressions', 'Progressions d’accords', 'Progresiones'], measure: ['Fill the bar', 'Remplis la mesure', 'Completa el compás'],
  climb: ['Help Noto climb', 'Aide Noto à grimper', 'Ayuda a Noto a subir'], feed: ['Noto is hungry', 'Noto a faim', 'Noto tiene hambre'], repeat: ['Repeat after Noto', 'Répète après Noto', 'Repite con Noto'], pairs: ['Find the pairs', 'Trouve les paires', 'Encuentra las parejas'], build: ['Build the chord', 'Construis l’accord', 'Construye el acorde'], dynamics: ['Loud or soft', 'Doux ou fort', 'Suave o fuerte'],
};
export const gameTitle = (id: GameId): string => say(...TITLES[id]);
/** A song by its own name: the tune, or the scale. */
export const songTitle = (id: GameId, level: number): string => (id === 'fall' || id === 'melody' ? say(...TUNES[(level - 1) % TUNES.length].title) : id === 'scales' || id === 'tiles' ? say('Scale: ', 'Gamme : ', 'Escala: ') + (([root, fifths]) => keyName(root, fifths))(KEYS[(id === 'tiles' ? 0 : level - 1) % KEYS.length]) : gameTitle(id));
export const openGame = (id: GameId, ctx: GameCtx): GameView => { stopSequence(); const q = QUESTIONS[id]; return q ? playRounds(ctx, q.count, q.make(ctx)) : SONGS[id]!(ctx); };
/** Every game, for the tests and the "Essayer" button of Noteo Team. */
export function gamesScreen(open: (id: GameId) => void): HTMLElement {
  return h('div', { class: 'page' }, h('h2', {}, say('Games', 'Jeux', 'Juegos')), h('div', { class: 'pl-cards' }, ...GAME_IDS.map((id) => h('button', { class: 'pl-card gm-card', onclick: () => open(id) }, h('b', {}, gameTitle(id))))));
}
