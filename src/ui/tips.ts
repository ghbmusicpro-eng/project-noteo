/** "Noto's trick": three or four short cards before each new idea. Read, listen, then try it on the piano. */
import { h } from './dom';
import { playNote } from '../io/audio';
import type { TipId } from '../core/worlds';
import { bubble, checkBar, listenButton, noto, playRounds, staveBox, type GameCtx, type GameView, type Mood } from './play';
import { barsHtml, keysSvg, say, spell, staveSvg, triad, writtenName, nameOf, above, type StaveNote, type Clef } from './stave';

interface Card { text: [en: string, fr: string, es: string]; mood?: Mood; staff?: () => StaveNote[]; clef?: Clef; fifths?: number; time?: boolean; keys?: () => string; bars?: number[][]; words?: () => [string, 'ok' | 'now' | 'todo' | ''][]; play?: [midi: number, at: number, dur?: number][]; tryIt?: number[] }
const one = (...m: number[]): StaveNote[] => m.map((x) => ({ notes: [spell(x)], name: nameOf(x) }));
const chord = (...list: [number, 'maj' | 'min' | 'dim' | 'aug'][]): StaveNote[] => list.map(([m, k]) => ({ notes: triad(spell(m, -1), k), name: `${writtenName(spell(m, -1))}${{ maj: '', min: 'm', dim: '°', aug: '+' }[k]}` }));
/** Keys to colour, with the number of semitones between them. */
const count = (m: number[], counts: (string | number)[], sharp = false) => () => keysSvg(m.map((x) => ({ m: x })), { sharp, counts: counts.map(String) });
const cols = (...list: [string, ...number[]][]) => (): StaveNote[] => list.map(([name, ...m]) => ({ notes: m.map((x) => spell(x)), name }));
const seq = (m: number[], gap = 0.45): Card['play'] => m.map((x, i) => [x, i * gap, gap]);
const blocks = (list: number[][], gap = 1.1): Card['play'] => list.flatMap((c, i) => c.map((m) => [m, i * gap, gap] as [number, number, number]));

const TIPS: Record<TipId, Card[]> = {
  keys: [
    { text: ['Look at the black keys: they come in groups of two and three.', 'Regarde les touches noires : elles vont par deux, puis par trois.', 'Mira las teclas negras: van de dos en dos y de tres en tres.'], keys: () => keysSvg([61, 63, 73, 75].map((m) => ({ m, color: '#FF9A1F' })).concat([66, 68, 70, 78, 80, 82].map((m) => ({ m, color: '#8C96F0' }))), { high: 83, tags: [{ from: 61, to: 63, text: '2' }, { from: 66, to: 70, text: '3' }, { from: 73, to: 75, text: '2' }, { from: 78, to: 82, text: '3' }] }) },
    { text: ['C is always just left of the group of two. Find it!', 'Le Do est toujours juste à gauche du groupe de deux. Trouve-le !', 'El Do está siempre justo a la izquierda del grupo de dos. ¡Encuéntralo!'], tryIt: [60] },
    { text: ['On the staff, middle C sits below, on its own little line.', 'Sur la portée, ce Do est en dessous, sur sa petite ligne à lui.', 'En el pentagrama, este Do está debajo, en su propia línea.'], staff: () => one(60, 62, 64), play: seq([60, 62, 64]), tryIt: [60, 62, 64] },
  ],
  tones: [
    { text: ['From one key to the very next one, black or white: that is a semitone.', 'D’une touche à la touche juste à côté, noire ou blanche : c’est un demi-ton.', 'De una tecla a la de al lado, negra o blanca: es un semitono.'], play: seq([64, 65]), tryIt: [64, 65] },
    { text: ['Two semitones make a tone: you skip one key.', 'Deux demi-tons font un ton : tu sautes une touche.', 'Dos semitonos hacen un tono: saltas una tecla.'], play: seq([60, 62]), tryIt: [60, 62] },
    { text: ['The major scale is a staircase: tone, tone, semitone, tone, tone, tone, semitone. It works from any note!', 'La gamme majeure est un escalier : ton, ton, demi-ton, ton, ton, ton, demi-ton. Ça marche depuis n’importe quelle note !', 'La escala mayor es una escalera: tono, tono, semitono, tono, tono, tono, semitono. ¡Funciona desde cualquier nota!'], mood: 'mascot-crown', keys: count([60, 62, 64, 65, 67, 69, 71, 72], ['1', '1', '½', '1', '1', '1', '½']), play: seq([60, 62, 64, 65, 67, 69, 71, 72], 0.32) },
  ],
  bass: [
    { text: ['The left hand reads another clef: the F clef. Its two dots hug the F line.', 'La main gauche lit une autre clé : la clé de fa. Ses deux points entourent la ligne du Fa.', 'La mano izquierda lee otra clave: la de Fa. Sus dos puntos rodean la línea del Fa.'], staff: () => one(53), clef: 'bass', play: seq([53]) },
    { text: ['Middle C is the bridge: it sits just above the bass staff.', 'Le Do du milieu est le pont : il est juste au-dessus de la portée du bas.', 'El Do central es el puente: está justo encima del pentagrama de abajo.'], staff: () => one(60, 59, 57), clef: 'bass', play: seq([60, 59, 57]) },
    { text: ['Play it with the left hand: C, D, E, F, G.', 'Joue avec la main gauche : Do, Ré, Mi, Fa, Sol.', 'Toca con la mano izquierda: Do, Re, Mi, Fa, Sol.'], staff: () => one(48, 50, 52, 53, 55), clef: 'bass', tryIt: [48, 50, 52, 53, 55] },
  ],
  beats: [
    { text: ['Music has a pulse, like your heart. Each pulse is a beat, and a quarter note lasts one beat.', 'La musique a un pouls, comme ton cœur. Chaque battement est un temps, et une noire dure un temps.', 'La música tiene pulso, como tu corazón. Cada latido es un tiempo, y una negra dura un tiempo.'], bars: [[1, 1, 1, 1]], play: seq([67, 67, 67, 67], 0.7) },
    { text: ['A half note lasts two beats, a whole note four. The emptier the note, the longer it lasts!', 'Une blanche dure deux temps, une ronde quatre. Plus la note est vide, plus elle dure !', 'Una blanca dura dos tiempos, una redonda cuatro. ¡Cuanto más vacía, más dura!'], bars: [[2, 2], [4]], play: [[67, 0, 1.4], [67, 1.4, 2.8]] },
    { text: ['4 quarter notes = 2 half notes = 1 whole note. That is one bar of 4 beats.', '4 noires = 2 blanches = 1 ronde. C’est une mesure à 4 temps.', '4 negras = 2 blancas = 1 redonda. Es un compás de 4 tiempos.'], bars: [[1, 1, 1, 1], [2, 2], [4]], mood: 'mascot-crown' },
  ],
  short: [
    { text: ['Eighth notes are twice as fast: two in one beat. Say “ta-te”.', 'Les croches vont deux fois plus vite : deux par temps. Dis « ta-té ».', 'Las corcheas van el doble de rápido: dos por tiempo. Di «ta-te».'], bars: [[0.5, 0.5, 0.5, 0.5, 1, 1]], play: [[67, 0, 0.3], [67, 0.35, 0.3], [67, 0.7, 0.3], [67, 1.05, 0.3], [67, 1.4, 0.6], [67, 2.1, 0.6]] },
    { text: ['A dot adds half of the note. A quarter with a dot lasts one beat and a half.', 'Un point ajoute la moitié de la note. Une noire pointée dure un temps et demi.', 'Un puntillo añade la mitad de la nota. Una negra con puntillo dura un tiempo y medio.'], bars: [[1.5, 0.5, 2]], play: [[67, 0, 1], [67, 1.05, 0.3], [67, 1.4, 1.3]] },
  ],
  sharps: [
    { text: ['A sharp ♯ raises the note by one semitone: go to the next key on the right.', 'Un dièse ♯ monte la note d’un demi-ton : va à la touche juste à droite.', 'Un sostenido ♯ sube la nota un semitono: ve a la tecla de la derecha.'], staff: () => [{ notes: [spell(65)], name: nameOf(65) }, { notes: [spell(66, 2)], name: nameOf(66, 2) }], play: seq([65, 66]), tryIt: [65, 66] },
    { text: ['A flat ♭ lowers it: go to the next key on the left.', 'Un bémol ♭ la descend : va à la touche juste à gauche.', 'Un bemol ♭ la baja: ve a la tecla de la izquierda.'], staff: () => [{ notes: [spell(71)], name: nameOf(71) }, { notes: [spell(70, -2)], name: nameOf(70, -2) }], play: seq([71, 70]), tryIt: [71, 70] },
    { text: ['One black key has two names: F♯ and G♭ are the same key.', 'Une touche noire a deux noms : Fa♯ et Sol♭, c’est la même touche.', 'Una tecla negra tiene dos nombres: Fa♯ y Sol♭ son la misma tecla.'], tryIt: [66] },
  ],
  signature: [
    { text: ['Sharps written right after the clef count for the whole piece: that is the key signature.', 'Les dièses écrits juste après la clé comptent pour tout le morceau : c’est l’armure.', 'Los sostenidos escritos tras la clave valen para toda la pieza: es la armadura.'], mood: 'mascot-think', fifths: 2, staff: () => [62, 66, 69].map((m) => ({ notes: [spell(m, 2)], name: nameOf(m, 2) })) },
    { text: ['The trick with sharps: the last one, plus one semitone, gives the key. Last sharp F♯? The key is G.', 'L’astuce avec les dièses : le dernier, plus un demi-ton, donne la gamme. Dernier dièse Fa♯ ? C’est Sol majeur.', 'El truco con los sostenidos: el último más un semitono da la tonalidad. ¿Último, Fa♯? Es Sol mayor.'], fifths: 1, staff: () => [{ notes: [spell(67)], name: nameOf(67) }], play: seq([66, 67]), tryIt: [66, 67] },
    { text: ['The trick with flats: the key is the one before last. With a single flat, it is always F.', 'L’astuce avec les bémols : la gamme porte le nom de l’avant-dernier. Un seul bémol, c’est toujours Fa.', 'El truco con los bemoles: la tonalidad es el penúltimo. Con un solo bemol, siempre es Fa.'], fifths: -1, staff: () => [{ notes: [spell(65)], name: nameOf(65) }], play: seq([65, 67, 69, 70, 72], 0.35) },
  ],
  intervals: [
    { text: ['An interval is the distance between two notes. Count the names, first and last included.', 'Un intervalle, c’est la distance entre deux notes. Compte les noms, la première et la dernière comprises.', 'Un intervalo es la distancia entre dos notas. Cuenta los nombres, incluidas la primera y la última.'], staff: () => one(60, 64), play: seq([60, 64], 0.7) },
    { text: ['C, D, E: 3 names, so C to E is a third. On the staff, a third goes from line to line.', 'Do, Ré, Mi : 3 noms, donc Do–Mi est une tierce. Sur la portée, une tierce va de ligne en ligne.', 'Do, Re, Mi: 3 nombres, así que Do–Mi es una tercera. En el pentagrama va de línea en línea.'], staff: () => one(64, 67), tryIt: [60, 64] },
    { text: ['The fifth is the open, solid one. The octave is the same note, higher.', 'La quinte sonne ouverte et solide. L’octave, c’est la même note, plus haut.', 'La quinta suena abierta y sólida. La octava es la misma nota, más arriba.'], staff: () => one(60, 67, 72), play: seq([60, 67, 60, 72], 0.6), tryIt: [60, 67, 72] },
  ],
  quality: [
    { text: ['Two thirds can sound different. Now count the semitones too.', 'Deux tierces peuvent sonner différemment. Maintenant, compte aussi les demi-tons.', 'Dos terceras pueden sonar distinto. Ahora cuenta también los semitonos.'], keys: () => count([60, 64], [4])() + count([60, 63], [3])(), play: [[60, 0, 0.6], [64, 0.6, 0.8], [60, 1.8, 0.6], [63, 2.4, 0.8]] },
    { text: ['4 semitones: major third, bright. 3 semitones: minor third, darker.', '4 demi-tons : tierce majeure, claire. 3 demi-tons : tierce mineure, plus sombre.', '4 semitonos: tercera mayor, clara. 3 semitonos: tercera menor, más oscura.'], staff: () => [{ notes: [spell(60), spell(64)], name: '4' }, { notes: [spell(60), above(spell(60), 2, 3)], name: '3' }], play: blocks([[60, 64], [60, 63]]), tryIt: [60, 64, 60, 63] },
  ],
  triads: [
    { text: ['A chord is three notes stacked: take one, skip one, take one, skip one, take one.', 'Un accord, c’est trois notes empilées : prends-en une, saute, prends, saute, prends.', 'Un acorde son tres notas apiladas: toma una, salta, toma, salta, toma.'], staff: () => chord([60, 'maj']), play: seq([60, 64, 67]), tryIt: [60, 64, 67] },
    { text: ['Major: 4 semitones, then 3. It sounds happy.', 'Majeur : 4 demi-tons, puis 3. Il sonne joyeux.', 'Mayor: 4 semitonos y luego 3. Suena alegre.'], mood: 'cheer-g', keys: count([60, 64, 67], [4, 3]), play: blocks([[60, 64, 67]]) },
    { text: ['Minor: lower the middle note by one semitone. 3, then 4. It sounds sad.', 'Mineur : baisse la note du milieu d’un demi-ton. 3, puis 4. Il sonne triste.', 'Menor: baja la nota del medio un semitono. 3 y luego 4. Suena triste.'], mood: 'mascot-sleepy', keys: count([60, 63, 67], [3, 4]), play: blocks([[60, 64, 67], [60, 63, 67]]), tryIt: [60, 63, 67] },
  ],
  dim: [
    { text: ['Take a minor chord and lower the top note by one semitone. Listen: it is scary!', 'Prends un accord mineur et baisse la note du haut d’un demi-ton. Écoute : ça fait peur !', 'Toma un acorde menor y baja la nota de arriba un semitono. Escucha: ¡da miedo!'], mood: 'oops-g', staff: () => chord([60, 'min'], [60, 'dim']), play: blocks([[60, 63, 67], [60, 63, 66]]) },
    { text: ['That is the diminished chord: 3 semitones, then 3 again. All squeezed!', 'C’est l’accord diminué : 3 demi-tons, puis encore 3. Tout serré !', 'Es el acorde disminuido: 3 semitonos y otros 3. ¡Todo apretado!'], keys: count([60, 63, 66], [3, 3]), tryIt: [60, 63, 66] },
    { text: ['It wants to move: it pulls towards the chord one semitone higher.', 'Il ne tient pas en place : il tire vers l’accord situé un demi-ton plus haut.', 'No se queda quieto: tira hacia el acorde un semitono más arriba.'], staff: () => chord([59, 'dim'], [60, 'maj']), play: blocks([[59, 62, 65], [60, 64, 67]]) },
  ],
  aug: [
    { text: ['Take a major chord and raise the top note by one semitone. It floats, like a dream.', 'Prends un accord majeur et monte la note du haut d’un demi-ton. Il flotte, comme un rêve.', 'Toma un acorde mayor y sube la nota de arriba un semitono. Flota, como un sueño.'], mood: 'mascot-phones', staff: () => chord([60, 'maj'], [60, 'aug']), play: blocks([[60, 64, 67], [60, 64, 68]]) },
    { text: ['That is the augmented chord: 4 semitones, then 4 again. All stretched!', 'C’est l’accord augmenté : 4 demi-tons, puis encore 4. Tout étiré !', 'Es el acorde aumentado: 4 semitonos y otros 4. ¡Todo estirado!'], keys: count([60, 64, 68], [4, 4], true), tryIt: [60, 64, 68] },
    { text: ['To remember the four: 4-3 major, 3-4 minor, 3-3 diminished, 4-4 augmented.', 'Pour retenir les quatre : 4-3 majeur, 3-4 mineur, 3-3 diminué, 4-4 augmenté.', 'Para recordar los cuatro: 4-3 mayor, 3-4 menor, 3-3 disminuido, 4-4 aumentado.'], mood: 'mascot-crown', staff: () => chord([60, 'maj'], [60, 'min'], [60, 'dim'], [60, 'aug']), play: blocks([[60, 64, 67], [60, 63, 67], [60, 63, 66], [60, 64, 68]]) },
  ],
  inversions: [
    { text: ['Same three notes, another order: that is an inversion. The chord keeps its name.', 'Les mêmes trois notes, dans un autre ordre : c’est un renversement, on dit aussi une inversion. L’accord garde son nom.', 'Las mismas tres notas en otro orden: es una inversión. El acorde conserva su nombre.'], staff: () => [{ notes: [spell(60), spell(64), spell(67)], name: '1' }, { notes: [spell(64), spell(67), spell(72)], name: '2' }, { notes: [spell(67), spell(72), spell(76)], name: '3' }], play: blocks([[60, 64, 67], [64, 67, 72], [67, 72, 76]]) },
    { text: ['Take the lowest note and put it on top: first inversion. Do it again: second inversion.', 'Prends la note du bas et mets-la tout en haut : premier renversement. Encore une fois : deuxième renversement.', 'Toma la nota más baja y ponla arriba: primera inversión. Otra vez: segunda inversión.'], tryIt: [64, 67, 72] },
    { text: ['To name it, look only at the lowest note. The gap in the stack shows where the root is: just above it.', 'Pour le reconnaître, regarde seulement la note du bas. Et là où il y a un trou, la note qui donne son nom à l’accord est juste au-dessus.', 'Para reconocerla, mira solo la nota más baja. Donde hay un hueco, la nota que da nombre está justo encima.'], mood: 'mascot-think', staff: () => [{ notes: [spell(64), spell(67), spell(72)] }] },
  ],
  smooth: [
    { text: ['Jumping from chord to chord is tiring. Listen to C then F, jumping.', 'Sauter d’accord en accord, c’est fatigant. Écoute Do puis Fa, en sautant.', 'Saltar de acorde en acorde cansa. Escucha Do y Fa, saltando.'], staff: () => chord([60, 'maj'], [65, 'maj'], [60, 'maj']), play: blocks([[60, 64, 67], [65, 69, 72], [60, 64, 67]]) },
    { text: ['With an inversion, one note stays in place and the others move a little. Much smoother!', 'Avec un renversement, une note reste en place et les autres bougent à peine. Bien plus fluide !', 'Con una inversión, una nota se queda y las otras apenas se mueven. ¡Mucho más suave!'], staff: () => [{ notes: [spell(60), spell(64), spell(67)] }, { notes: [spell(60), spell(65), spell(69)] }], play: blocks([[60, 64, 67], [60, 65, 69], [60, 64, 67]]), tryIt: [60, 65, 69] },
  ],
  degrees: [
    { text: ['Number the notes of the scale from 1 to 7. Each one can carry a chord, written in Roman numerals.', 'Numérote les notes de la gamme de 1 à 7. Chacune peut porter un accord, écrit en chiffres romains.', 'Numera las notas de la escala del 1 al 7. Cada una puede llevar un acorde, en números romanos.'], staff: () => chord([60, 'maj'], [62, 'min'], [64, 'min'], [65, 'maj'], [67, 'maj'], [69, 'min']) },
    { text: ['Capitals are major: I, IV, V. Small ones are minor: ii, iii, vi.', 'Les majuscules sont majeurs : I, IV, V. Les minuscules sont mineurs : ii, iii, vi.', 'Las mayúsculas son mayores: I, IV, V. Las minúsculas son menores: ii, iii, vi.'], mood: 'mascot-think', words: () => [['I', 'now'], ['ii', 'todo'], ['iii', 'todo'], ['IV', 'now'], ['V', 'now'], ['vi', 'todo'], ['vii°', '']] },
    { text: ['I, IV and V are enough for thousands of songs. In C: C, F, G.', 'I, IV et V suffisent pour des milliers de chansons. En Do : Do, Fa, Sol.', 'Con I, IV y V bastan para miles de canciones. En Do: Do, Fa, Sol.'], play: blocks([[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]]), tryIt: [60, 65, 67] },
  ],
  tension: [
    { text: ['V is the chord that pulls. Listen: you wait for the end…', 'Le V est l’accord qui attire. Écoute : tu attends la fin…', 'El V es el acorde que tira. Escucha: esperas el final…'], mood: 'mascot-phones', staff: cols(['I', 60, 64, 67], ['V', 59, 62, 67]), play: blocks([[60, 64, 67], [59, 62, 67, 65]]) },
    { text: ['… and I brings you home. Its secret: B wants to climb to C.', '… et le I te ramène à la maison. Son secret : le Si veut monter au Do.', '… y el I te lleva a casa. Su secreto: el Si quiere subir al Do.'], mood: 'cheer-g', staff: cols(['V', 59, 62, 67], ['I', 60, 64, 67]), play: blocks([[59, 62, 67, 65], [60, 64, 67]]), tryIt: [71, 72] },
  ],
  twofive: [
    { text: ['The favourite move of jazz: ii, V, I. ii prepares, V pulls, I rests.', 'Le mouvement préféré du jazz : ii, V, I. Le ii prépare, le V attire, le I repose.', 'El movimiento favorito del jazz: ii, V, I. El ii prepara, el V tira, el I descansa.'], staff: cols(['ii', 62, 65, 69], ['V', 62, 67, 71], ['I', 60, 64, 67]), play: blocks([[62, 65, 69], [62, 67, 71], [60, 64, 67]]) },
    { text: ['The bass trick: it goes up a fourth each time. In C: D, G, C. Play the roots!', 'L’astuce de la basse : elle monte d’une quarte à chaque fois. En Do : Ré, Sol, Do. Joue ces trois notes !', 'El truco del bajo: sube una cuarta cada vez. En Do: Re, Sol, Do. ¡Toca esas tres notas!'], tryIt: [62, 67, 72] },
  ],
  score: [
    { text: ['You know enough for a real score! Before playing, look at four things: the clef, the key signature, the time signature, the tempo.', 'Tu en sais assez pour une vraie partition ! Avant de jouer, regarde quatre choses : la clé, l’armure, la mesure et le tempo.', '¡Ya sabes bastante para una partitura real! Antes de tocar, mira cuatro cosas: la clave, la armadura, el compás y el tempo.'], mood: 'mascot-crown', fifths: 1, time: true, staff: () => one(67, 71, 74) },
    { text: ['Then learn it in small pieces: four bars, one hand, slowly. Then the other hand. Then both.', 'Ensuite, apprends par petits bouts : quatre mesures, une main, lentement. Puis l’autre. Puis les deux.', 'Después, apréndela por trocitos: cuatro compases, una mano, despacio. Luego la otra. Luego las dos.'], mood: 'mascot-piano', words: () => [[say('4 bars', '4 mesures', '4 compases'), 'now'], [say('one hand', 'une main', 'una mano'), 'todo'], [say('the other', 'l’autre main', 'la otra'), 'todo'], [say('both', 'les deux', 'las dos'), 'ok']] },
  ],
};
const NAMES: Record<TipId, [string, string, string]> = {
  keys: ['Find your way on the piano', 'Se repérer sur le piano', 'Orientarse en el piano'], tones: ['Tones and semitones', 'Tons et demi-tons', 'Tonos y semitonos'], bass: ['The F clef', 'La clé de fa', 'La clave de Fa'], beats: ['The beat', 'Le temps', 'El tiempo'], short: ['Eighth notes and dots', 'Croches et points', 'Corcheas y puntillos'], sharps: ['Sharps and flats', 'Dièses et bémols', 'Sostenidos y bemoles'],
  signature: ['Key signatures', 'L’armure', 'La armadura'], intervals: ['Intervals', 'Les intervalles', 'Los intervalos'], quality: ['Major or minor third', 'Tierce majeure ou mineure', 'Tercera mayor o menor'], triads: ['Major and minor chords', 'Accords majeurs et mineurs', 'Acordes mayores y menores'], dim: ['The diminished chord', 'L’accord diminué', 'El acorde disminuido'], aug: ['The augmented chord', 'L’accord augmenté', 'El acorde aumentado'],
  inversions: ['Inversions', 'Les renversements', 'Las inversiones'], smooth: ['Smooth chord changes', 'Enchaîner en douceur', 'Enlazar con suavidad'], degrees: ['Chord numbers', 'Les accords en chiffres', 'Los acordes en números'], tension: ['Tension and rest', 'Tension et repos', 'Tensión y reposo'], twofive: ['ii – V – I', 'ii – V – I', 'ii – V – I'], score: ['Read a real score', 'Lire une vraie partition', 'Leer una partitura real'],
};
export const tipTitle = (id: TipId): string => say(...NAMES[id]);

export function openTip(id: TipId, ctx: GameCtx): GameView {
  const list = TIPS[id];
  return playRounds(ctx, list.length, (i) => {
    const c = list[i];
    return { title: i ? tipTitle(id) : `${say('Noto’s trick', 'Le truc de Noto', 'El truco de Noto')} : ${tipTitle(id)}`, build: (t) => {
      const play = () => c.play?.forEach(([m, at, dur = 0.5]) => playNote(m, 0.05 + at, dur, 0.6));
      const words = bubble(''); words.textContent = say(...c.text); words.classList.add('long');
      t.stage.append(h('div', { class: 'pl-says tip' }, noto(c.mood ?? 'mascot-happy', 92), words));
      if (c.play) t.stage.append(listenButton(play, say('Listen', 'Écouter', 'Escuchar')));
      const cs = c.staff?.();
      if (cs) t.stage.append(staveBox(staveSvg(cs, { clef: c.clef, fifths: c.fifths, time: c.time, gap: cs.length > 3 && cs.some((x) => x.notes.some((n) => n.alter)) ? 17 : 24 })));
      if (c.keys) t.stage.append(staveBox(c.keys()));
      if (c.bars) t.stage.append(staveBox(barsHtml(c.bars, (b) => (b < 1 ? '½' : `${b === 1.5 ? '1 ½' : b} ${b > 1 ? say('beats', 'temps', 'tiempos') : say('beat', 'temps', 'tiempo')}`))));
      if (c.words) t.stage.append(h('div', { class: 'pl-row', style: { margin: 'auto 0' } }, ...c.words().map(([w, look]) => h('span', { class: `pl-chip big ${look}` }, w))));
      if (c.tryIt) {
        const line = c.tryIt, low = Math.min(48, Math.floor(Math.min(...line) / 12) * 12) === 48 && Math.min(...line) < 60 ? 48 : 60, row = h('div', { class: 'pl-row' });
        let k = 0;
        const paint = () => row.replaceChildren(...line.map((m, j) => h('span', { class: `pl-chip ${j < k ? 'ok' : j === k ? 'now' : 'todo'}` }, nameOf(m, [61, 63, 66, 68, 70].includes(m % 12 + 60) && id !== 'sharps' && id !== 'signature' && id !== 'aug' ? -2 : 2)))) ;
        const view = t.piano(low, Math.max(...line) > low + 12 ? low + 24 : low + 12, (m) => { if (k >= line.length) return; if (m % 12 === line[k] % 12) { view.flash(m, 'ok'); k++; paint(); view.mark(k < line.length ? [line[k]] : [], 'expect'); if (k >= line.length) t.later(450, () => t.done(true, say('Exactly!', 'Exactement !', '¡Exacto!'))); } else view.flash(m, 'bad'); });
        view.mark([line[0]], 'expect'); paint(); t.stage.append(row);
      } else t.foot.append(checkBar(h('button', { class: 'pl-go', onclick: t.next }, say('Got it', 'Compris', 'Entendido'))));
      t.later(500, play);
    } };
  }, false);
}
