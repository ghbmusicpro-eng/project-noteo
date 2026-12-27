/** Piano exercises from first notes to master: each step of `notes` is one note or several played together. */
export type Tier = 'beginner' | 'intermediate' | 'pro';
export type Group = 'D' | 'I' | 'P' | 'M';
export interface Exercise { id: string; group: Group; title: [en: string, fr: string, es: string]; notes: number[][] }

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (s: string) => 12 * (Number(s[s.length - 1]) + 1) + PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
const n = (s: string) => s.split(' ').map((g) => g.split('+').map(midi));
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Up then down, one note at a time. */
const run = (root: number, octaves: number, steps = MAJOR): number[][] => {
  const up: number[] = [];
  for (let o = 0; o < octaves; o++) up.push(...steps.map((s) => root + 12 * o + s));
  up.push(root + 12 * octaves);
  return [...up, ...up.slice(0, -1).reverse()].map((m) => [m]);
};
/** Both hands, one octave apart. */
const both = (notes: number[][]) => notes.map(([m]) => [m - 12, m]);
/** Bach, Prelude in C: the five notes of a bar as a b c d e c d e, twice. */
const bach = (bar: string) => { const [a, b, c, d, e] = bar.split(' '); const half = [a, b, c, d, e, c, d, e].join(' '); return n(`${half} ${half}`); };
const contrary = () => {
  const up = run(36, 2).slice(0, 15);
  const left = [...[...up].reverse(), ...up.slice(1)];
  return run(60, 2).map(([m], i) => [...new Set([left[i][0], m])]);
};
const chromatic = () => { const up = Array.from({ length: 25 }, (_, i) => 60 + i); return both([...up, ...up.slice(0, -1).reverse()].map((m) => [m])); };

const ex = (id: string, title: Exercise['title'], notes: number[][]): Exercise => ({ id, group: id[0] as Group, title, notes });

/** Turn an exercise's chord list into a playable Piece for the "falling notes" view: one beat per chord, 76 BPM. */
export function exerciseToPiece(e: Exercise): import('./types').Piece {
  const BEAT = 1;
  const notes: import('./types').Note[] = [];
  let nid = 0;
  e.notes.forEach((chord, i) => {
    for (const midi of chord) notes.push({ id: nid++, midi, start: i * BEAT, dur: BEAT * 0.95, staff: midi < 60 ? 2 : 1, voice: 1, measure: i });
  });
  return {
    id: `ex-falling:${e.id}`, title: e.title[0], composer: '', source: 'builtin',
    notes, measures: e.notes.map((_, i) => ({ index: i, start: i * BEAT })) as import('./types').Piece['measures'],
    bpm: 76, keyFifths: 0, mode: 'major', timeSig: [4, 4],
  } as import('./types').Piece;
}

export const EXERCISES: Exercise[] = [
  ex('D1', ['Find C', 'Trouve le Do', 'Encuentra el Do'], n('C4 C4 C4 C4 C4')),
  ex('D2', ['Three notes', 'Trois notes', 'Tres notas'], n('C4 D4 E4 D4 C4')),
  ex('D3', ['Five notes', 'Cinq notes', 'Cinco notas'], n('C4 D4 E4 F4 G4 F4 E4 D4 C4')),
  ex('D4', ['Repeated note', 'La note répétée', 'La nota repetida'], n('G4 G4 G4 G4 G4 G4')),
  ex('D5', ['Meet the left hand', 'Découvre la main gauche', 'Conoce la mano izquierda'], n('C3 D3 E3 F3 G3 F3 E3 D3 C3')),
  ex('D6', ['Left hand jumps', 'Sauts main gauche', 'Saltos mano izquierda'], n('C3 G3 C3 G3')),
  ex('D7', ['One hand, then the other', 'Une main puis l’autre', 'Una mano y luego otra'], n('C4 D4 E4 C3 D3 E3')),
  ex('D8', ['Hands together', 'Les deux mains ensemble', 'Las dos manos juntas'], n('E4+C3 E4 F4 G4 G4+G3 F4 E4 D4')),
  ex('D9', ['Mixed notes', 'Notes mélangées', 'Notas mezcladas'], n('E4 C4 G4 D4 F4 C4 E4 G4')),
  ex('D10', ['All the white keys', 'Toutes les touches blanches', 'Todas las teclas blancas'], n('C4 D4 E4 F4 G4 A4 B4 C5')),
  ex('D11', ['The black keys', 'Les touches noires', 'Las teclas negras'], n('C#4 D#4 F#4 G#4 A#4 G#4 F#4 D#4 C#4')),
  ex('D12', ['Ode to Joy', 'Ode à la joie', 'Himno a la alegría'], n('E4+C3 E4 F4 G4 G4+G3 F4 E4 D4 C4+C3 C4 D4 E4 E4+G3 D4 D4 E4+C3 E4 F4 G4 G4+G3 F4 E4 D4 C4+C3 C4 D4 E4 D4+G3 C4 C4+C3')),
  ex('I1', ['C scale, right hand', 'Gamme de Do, main droite', 'Escala de Do, mano derecha'], run(60, 1)),
  ex('I2', ['C scale, left hand', 'Gamme de Do, main gauche', 'Escala de Do, mano izquierda'], run(48, 1)),
  ex('I3', ['Back and forth', 'Aller et retour', 'Ida y vuelta'], n('C4 D4 E4 F4 G4 F4 E4 D4 C4 D4 E4 F4 G4 F4 E4 D4')),
  ex('I4', ['Left hand chords', 'Accords main gauche', 'Acordes mano izquierda'], n('C3+E3+G3 C3+F3+A3 B2+D3+G3 C3+E3+G3')),
  ex('I5', ['Melody and chords', 'Mélodie et accords', 'Melodía y acordes'], n('E4+C3+E3+G3 G4 E4 G4 F4+C3+F3+A3 A4 F4 A4 D4+B2+D3+G3 G4 B4 G4 C5+C3+E3+G3')),
  ex('I6', ['A little phrase', 'Une petite phrase', 'Una pequeña frase'], n('E4 F4 G4 G4 F4 E4 D4')),
  ex('I7', ['G major scale', 'Gamme de Sol majeur', 'Escala de Sol mayor'], run(67, 1)),
  ex('I8', ['F major scale', 'Gamme de Fa majeur', 'Escala de Fa mayor'], run(65, 1)),
  ex('I9', ['Alberti bass', 'Basse d’Alberti', 'Bajo de Alberti'], n('C3+E4 G3 E3 G3 C3+G4 G3 E3 G3 B2+D4 G3 D3 G3 B2+G4 G3 D3 G3 B2+F4 G3 D3 G3 B2+D4 G3 D3 G3 C3+C4 G3 E3 G3 C3 G3 E3 G3')),
  ex('I10', ['Six chords', 'Six accords', 'Seis acordes'], n('C4+E4+G4 F4+A4+C5 G4+B4+D5 D4+F4+A4 E4+G4+B4 A3+C4+E4')),
  ex('I11', ['A minor scale', 'Gamme de La mineur', 'Escala de La menor'], run(57, 1, [0, 2, 3, 5, 7, 8, 10])),
  ex('P1', ['C scale, two octaves, both hands', 'Do sur deux octaves, deux mains', 'Do en dos octavas, dos manos'], both(run(60, 2))),
  ex('P2', ['A harmonic minor', 'La mineur harmonique', 'La menor armónica'], both(run(57, 2, [0, 2, 3, 5, 7, 8, 11]))),
  ex('P3', ['Arpeggios C, F, G', 'Arpèges Do, Fa, Sol', 'Arpegios Do, Fa, Sol'], [...run(60, 2, [0, 4, 7]), ...run(65, 2, [0, 4, 7]), ...run(67, 2, [0, 4, 7])]),
  ex('P4', ['II-V-I progression', 'Enchaînement II-V-I', 'Progresión II-V-I'], n('D3+F3+A3+F4 A4 D3+F3+G3+B3+B4 D5 C3+E3+G3+C5')),
  ex('P5', ['D and B-flat major', 'Ré et Si bémol majeur', 'Re y Si bemol mayor'], [...both(run(62, 2)), ...both(run(58, 2))]),
  ex('P6', ['Bach, Prelude in C (bars 1–4)', 'Bach, Prélude en Do (mesures 1 à 4)', 'Bach, Preludio en Do (compases 1–4)'], [...bach('C4 E4 G4 C5 E5'), ...bach('C4 D4 A4 D5 F5'), ...bach('B3 D4 G4 D5 F5'), ...bach('C4 E4 G4 C5 E5')]),
  ex('P7', ['Seventh chords', 'Accords de septième', 'Acordes de séptima'], n('C4+E4+G4+B4 G3+B3+D4+F4 D4+F4+A4+C5 B3+D4+F4+A4')),
  ex('M1', ['Four scales, both hands', 'Quatre gammes, deux mains', 'Cuatro escalas, dos manos'], [...both(run(60, 2)), ...both(run(67, 2)), ...both(run(62, 2)), ...both(run(65, 2))]),
  ex('M2', ['Contrary motion', 'Mouvement contraire', 'Movimiento contrario'], contrary()),
  ex('M3', ['Chromatic scale', 'Gamme chromatique', 'Escala cromática'], chromatic()),
  ex('M4', ['Minor arpeggios', 'Arpèges mineurs', 'Arpegios menores'], [...run(57, 2, [0, 3, 7]), ...run(62, 2, [0, 3, 7]), ...run(64, 2, [0, 3, 7])]),
];
