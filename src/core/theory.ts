export type GameKind = 'intervals' | 'chords' | 'keys' | 'scales' | 'reading' | 'rhythm' | 'progressions' | 'ear';
export interface Question { prompt: string; answer: string; choices: string[]; notes: number[]; explanation: { en: string; fr: string; es: string } }
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MODES = ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'];
const rnd = (n: number, random: () => number) => Math.floor(random() * n);
const shuffled = (x: string[], random: () => number) => [...x].sort(() => random() - .5);
function question(prompt: string, answer: string, choices: string[], notes: number[], en: string, fr: string, es: string, random: () => number = Math.random): Question {
  return { prompt, answer, choices: shuffled([...new Set([answer, ...choices])].slice(0, 4), random), notes, explanation: { en, fr, es } };
}
export function makeQuestion(kind: GameKind, level: number, random: () => number = Math.random): Question {
  const root = 48 + rnd(24, random);
  const key = rnd(Math.min(15, 1 + level * 2), random) - Math.min(7, level);
  const majorTonic = (key * 7 + 60) % 12;
  const scale = MAJOR.map((x) => (majorTonic + x) % 12);
  if (kind === 'intervals' || kind === 'ear') {
    const semis = 1 + rnd(level < 2 ? 7 : 12, random), names = ['', 'minor 2nd', 'major 2nd', 'minor 3rd', 'major 3rd', 'perfect 4th', 'tritone', 'perfect 5th', 'minor 6th', 'major 6th', 'minor 7th', 'major 7th', 'octave'];
    return question(`${kind === 'ear' ? 'Listen: ' : NAMES[root % 12] + ' → ' + NAMES[(root + semis) % 12] + ': '}what interval?`, names[semis], names.filter(Boolean), [root, root + semis], `The distance is ${semis} semitone(s): ${names[semis]}.`, `L’intervalle contient ${semis} demi-ton(s) : ${names[semis]}.`, `La distancia es de ${semis} semitono(s): ${names[semis]}.`);
  }
  if (kind === 'chords') {
    const qualities = level < 2 ? [['', [0, 4, 7]], ['m', [0, 3, 7]]] as const : [['', [0, 4, 7]], ['m', [0, 3, 7]], ['dim', [0, 3, 6]], ['7', [0, 4, 7, 10]], ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]]] as const;
    const [q, shape] = qualities[rnd(qualities.length, random)];
    return question(`Name ${shape.map((s) => NAMES[(root + s) % 12]).join(' – ')}`, NAMES[root % 12] + q, NAMES.map((n) => n + q), shape.map((s) => root + s), `${NAMES[root % 12]}${q} contains ${shape.length} pitch classes.`, `${NAMES[root % 12]}${q} contient ${shape.length} classes de hauteurs.`, `${NAMES[root % 12]}${q} contiene ${shape.length} clases de notas.`);
  }
  if (kind === 'keys') {
    const answer = `${NAMES[majorTonic]} major / ${NAMES[(majorTonic + 9) % 12]} minor`;
    const count = Math.abs(key), type = key >= 0 ? 'sharps' : 'flats';
    return question(`Which keys have ${count} ${type}?`, answer, NAMES.map((n) => `${n} major / ${n} minor`), [], `${count} ${type}: ${answer}; relative keys share a signature.`, `${count} ${type} : ${answer} ; les tonalités relatives partagent la même armure.`, `${count} ${type}: ${answer}; las tonalidades relativas comparten armadura.`);
  }
  if (kind === 'scales') {
    const degree = rnd(7, random), mode = MODES[degree];
    const pattern = MAJOR.map((_, i) => (MAJOR[(i + degree) % 7] - MAJOR[degree] + 12) % 12);
    return question(`Build ${NAMES[root % 12]} ${mode} (semitone steps)`, pattern.join('-'), ['0-2-4-5-7-9-11', '0-2-3-5-7-9-10', '0-1-3-5-7-8-10', '0-2-4-6-7-9-11', '0-2-4-5-7-9-10', '0-2-3-5-7-8-10', '0-1-3-5-6-8-10'], pattern.map((s) => root + s), `${mode} starts on degree ${degree + 1} of the major scale.`, `${mode} commence au degré ${degree + 1} de la gamme majeure.`, `${mode} empieza en el grado ${degree + 1} de la escala mayor.`);
  }
  if (kind === 'reading') {
    const midi = 36 + rnd(49, random);
    return question(`Name MIDI pitch ${midi} on the staff`, NAMES[midi % 12] + (Math.floor(midi / 12) - 1), NAMES.map((n, i) => n + (Math.floor(midi / 12) - 1)), [midi], `MIDI ${midi} is ${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}; middle C is MIDI 60.`, `La note MIDI ${midi} est ${NAMES[midi % 12]}${Math.floor(midi / 12) - 1} ; le do central vaut 60.`, `La nota MIDI ${midi} es ${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}; el do central es 60.`);
  }
  if (kind === 'rhythm') {
    const grid = level < 2 ? [1, .5, .5, 1, 1] : [1 / 3, 1 / 3, 1 / 3, .5, .25, .25, 1];
    const answer = grid.join(' + ');
    return question('Which durations fill four quarter beats?', answer, [answer, '1 + 1 + 1', '.5 + .5 + .5'], [], `These durations add up to ${grid.reduce((a, b) => a + b, 0)} quarter beats.`, `Ces durées totalisent ${grid.reduce((a, b) => a + b, 0)} temps.`, `Estas duraciones suman ${grid.reduce((a, b) => a + b, 0)} pulsos.`);
  }
  const degree = rnd(7, random), q = [0, 2, 4].includes(degree) ? '' : degree === 6 ? 'dim' : 'm';
  const roman = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'][degree];
  return question(`What is ${roman} in ${NAMES[majorTonic]} major?`, NAMES[scale[degree]] + q, NAMES.map((n) => n + q), [48 + scale[degree], 52 + scale[degree], 55 + scale[degree]], `${roman} is built on scale degree ${degree + 1}: ${NAMES[scale[degree]] + q}.`, `${roman} se construit sur le degré ${degree + 1} : ${NAMES[scale[degree]] + q}.`, `${roman} se construye sobre el grado ${degree + 1}: ${NAMES[scale[degree]] + q}.`);
}
