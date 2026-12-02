/**
 * Theory questions with correct spelling and an explanation for each answer.
 * Notes are spelled by LETTER first (a third above D is F♯, never G♭), then the accidental that
 * makes the right number of semitones. Topics: intervals, chords, scales, key signatures.
 */
export type Lang = 'en' | 'fr' | 'es';
export type Topic = 'intervals' | 'chords' | 'scales' | 'keys';
export interface Quiz { prompt: string; options: string[]; answer: string; explain: string }

const LETTERS: Record<Lang, string[]> = { en: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], fr: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], es: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'] };
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const ACC: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };
/** A spelled note: letter index 0-6 (C..B) and alteration in semitones. */
export interface Spelled { l: number; a: number }
export const pcOf = (n: Spelled) => (LETTER_PC[n.l] + n.a + 12) % 12;
export const name = (n: Spelled, lang: Lang) => LETTERS[lang][n.l] + ACC[n.a];
/** The note `steps` letters and `semis` semitones above `n`, spelled by letter. */
export function above(n: Spelled, steps: number, semis: number): Spelled {
  const l = (n.l + steps) % 7;
  let a = (pcOf(n) + semis - LETTER_PC[l]) % 12;
  if (a > 6) a -= 12; if (a < -6) a += 12;
  return { l, a };
}

const INTERVALS: [number, number, Record<Lang, string>][] = [
  [1, 1, { en: 'minor 2nd', fr: 'seconde mineure', es: 'segunda menor' }], [1, 2, { en: 'major 2nd', fr: 'seconde majeure', es: 'segunda mayor' }],
  [2, 3, { en: 'minor 3rd', fr: 'tierce mineure', es: 'tercera menor' }], [2, 4, { en: 'major 3rd', fr: 'tierce majeure', es: 'tercera mayor' }],
  [3, 5, { en: 'perfect 4th', fr: 'quarte juste', es: 'cuarta justa' }], [4, 7, { en: 'perfect 5th', fr: 'quinte juste', es: 'quinta justa' }],
  [5, 8, { en: 'minor 6th', fr: 'sixte mineure', es: 'sexta menor' }], [5, 9, { en: 'major 6th', fr: 'sixte majeure', es: 'sexta mayor' }],
  [6, 10, { en: 'minor 7th', fr: 'septième mineure', es: 'séptima menor' }], [6, 11, { en: 'major 7th', fr: 'septième majeure', es: 'séptima mayor' }],
  [7, 12, { en: 'octave', fr: 'octave', es: 'octava' }],
];
const CHORDS: [string, Record<Lang, string>, [number, number][]][] = [
  ['', { en: 'major', fr: 'majeur', es: 'mayor' }, [[2, 4], [4, 7]]],
  ['m', { en: 'minor', fr: 'mineur', es: 'menor' }, [[2, 3], [4, 7]]],
  ['dim', { en: 'diminished', fr: 'diminué', es: 'disminuido' }, [[2, 3], [4, 6]]],
  ['7', { en: 'dominant 7th', fr: 'septième de dominante', es: 'séptima de dominante' }, [[2, 4], [4, 7], [6, 10]]],
  ['maj7', { en: 'major 7th', fr: 'septième majeure', es: 'séptima mayor' }, [[2, 4], [4, 7], [6, 11]]],
  ['m7', { en: 'minor 7th', fr: 'septième mineure', es: 'séptima menor' }, [[2, 3], [4, 7], [6, 10]]],
];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
// major keys by key signature: sharps G D A E B, flats F B♭ E♭ A♭
const SHARP_KEYS: Spelled[] = [{ l: 4, a: 0 }, { l: 1, a: 0 }, { l: 5, a: 0 }, { l: 2, a: 0 }, { l: 6, a: 0 }];
const FLAT_KEYS: Spelled[] = [{ l: 3, a: 0 }, { l: 6, a: -1 }, { l: 2, a: -1 }, { l: 5, a: -1 }];
const ROOTS: Spelled[] = [{ l: 0, a: 0 }, { l: 1, a: 0 }, { l: 2, a: 0 }, { l: 3, a: 0 }, { l: 4, a: 0 }, { l: 5, a: 0 }, { l: 6, a: 0 }, { l: 6, a: -1 }, { l: 2, a: -1 }, { l: 3, a: 1 }];
const T: Record<Lang, Record<string, string>> = {
  en: { int: 'What interval is {a} → {b}?', intX: '{a} to {b}: {s} letters up and {n} semitones = {x}.', chord: 'Which notes make {c}?', chordX: '{c} ({q}) = root {r} + the notes {iv}.', scale: 'Note {k} of {r} major?', scaleX: '{r} major: {all}. Note {k} is {x}.', key: 'Which major key has {n} {acc}?', keyX: '{n} {acc} = {x} major (order: {ord}).', sharps: 'sharp(s)', flats: 'flat(s)' },
  fr: { int: 'Quel intervalle entre {a} et {b} ?', intX: 'De {a} à {b} : {s} notes plus haut et {n} demi-tons = {x}.', chord: 'Quelles notes forment {c} ?', chordX: '{c} ({q}) = la fondamentale {r} + les notes {iv}.', scale: 'Quelle est la note {k} de {r} majeur ?', scaleX: '{r} majeur : {all}. La note {k} est {x}.', key: 'Quelle tonalité majeure a {n} {acc} ?', keyX: '{n} {acc} = {x} majeur (ordre : {ord}).', sharps: 'dièse(s)', flats: 'bémol(s)' },
  es: { int: '¿Qué intervalo hay entre {a} y {b}?', intX: 'De {a} a {b}: {s} notas arriba y {n} semitonos = {x}.', chord: '¿Qué notas forman {c}?', chordX: '{c} ({q}) = la fundamental {r} + las notas {iv}.', scale: '¿Cuál es la nota {k} de {r} mayor?', scaleX: '{r} mayor: {all}. La nota {k} es {x}.', key: '¿Qué tonalidad mayor tiene {n} {acc}?', keyX: '{n} {acc} = {x} mayor (orden: {ord}).', sharps: 'sostenido(s)', flats: 'bemol(es)' },
};
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const pick = <X>(a: X[]) => a[Math.floor(Math.random() * a.length)];
const shuffle = <X>(a: X[]) => a.sort(() => Math.random() - 0.5);
const opts4 = (answer: string, others: string[]) => shuffle([answer, ...shuffle([...new Set(others)].filter((o) => o !== answer)).slice(0, 3)]);

/** level 0 = easy (natural roots, common items), 1 = medium, 2 = hard (all roots and types). */
export function makeQuiz(topic: Topic, lang: Lang, level = 1): Quiz {
  const t = T[lang], roots = level === 0 ? ROOTS.slice(0, 7) : ROOTS;
  if (topic === 'intervals') {
    const pool = level === 0 ? INTERVALS.filter((x) => [3, 4, 5, 7, 12].includes(x[1])) : INTERVALS;
    const [s, n, nm] = pick(pool), a = pick(roots), b = above(a, s, n);
    return { prompt: fill(t.int, { a: name(a, lang), b: name(b, lang) }), options: opts4(nm[lang], pool.map((x) => x[2][lang])), answer: nm[lang], explain: fill(t.intX, { a: name(a, lang), b: name(b, lang), s, n, x: nm[lang] }) };
  }
  if (topic === 'chords') {
    const pool = level === 0 ? CHORDS.slice(0, 2) : level === 1 ? CHORDS.slice(0, 4) : CHORDS;
    const [suf, q, iv] = pick(pool), r = pick(roots);
    const spell = (ivs: [number, number][], root: Spelled) => [root, ...ivs.map(([s, n]) => above(root, s, n))].map((x) => name(x, lang)).join(' ');
    const ans = spell(iv, r);
    const wrong = [...pool.filter((c) => c[2] !== iv).map((c) => spell(c[2], r)), spell(iv, above(r, 1, 2))];
    return { prompt: fill(t.chord, { c: name(r, lang) + suf }), options: opts4(ans, wrong), answer: ans, explain: fill(t.chordX, { c: name(r, lang) + suf, q: q[lang], r: name(r, lang), iv: ans.split(' ').slice(1).join(', ') }) };
  }
  if (topic === 'scales') {
    const r = pick(roots.filter((x) => Math.abs(x.a) < 1 || level > 0)), k = 2 + Math.floor(Math.random() * 6);
    const notes = MAJOR.map((semi, i) => above(r, i, semi));
    const ans = name(notes[k - 1], lang);
    const wrong = [name({ l: notes[k - 1].l, a: notes[k - 1].a + 1 }, lang), name({ l: notes[k - 1].l, a: notes[k - 1].a - 1 }, lang), name(notes[k % 7], lang), name(notes[(k + 5) % 7], lang)].filter((x) => !x.includes('undefined'));
    return { prompt: fill(t.scale, { k, r: name(r, lang) }), options: opts4(ans, wrong), answer: ans, explain: fill(t.scaleX, { r: name(r, lang), all: notes.map((x) => name(x, lang)).join(' '), k, x: ans }) };
  }
  const sharp = Math.random() < 0.5, list = sharp ? SHARP_KEYS : FLAT_KEYS, n = 1 + Math.floor(Math.random() * (level === 0 ? 2 : list.length));
  const ans = name(list[n - 1], lang), acc = sharp ? t.sharps : t.flats;
  const order = (sharp ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3]).slice(0, n).map((l) => LETTERS[lang][l] + (sharp ? '♯' : '♭')).join(' ');
  return { prompt: fill(t.key, { n, acc }), options: opts4(ans, [...SHARP_KEYS, ...FLAT_KEYS].map((x) => name(x, lang))), answer: ans, explain: fill(t.keyX, { n, acc, x: ans, ord: order }) };
}
