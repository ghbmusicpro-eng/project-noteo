/** Noto's comic-bubble comments, in the three app languages. Wrong rhythm answers always include the tempo joke. */
export type CoachLang = 'en' | 'fr' | 'es';

const RIGHT: Record<CoachLang, string[]> = {
  en: ['Nailed it! Even my metronome is jealous.', 'Bravo! My ears just did a happy dance.', 'Easy peasy, lemon squeezy!', 'You are on fire! Careful, the piano is melting.', 'Mozart called. He wants his talent back.', 'Ding ding ding! Perfect pitch!'],
  fr: ['Réussi ! Même mon métronome est jaloux.', 'Bravo ! Mes oreilles font la danse de la joie.', 'Fastoche, fastoche !', 'Tu es en feu ! Attention, le piano fond.', 'Mozart a appelé : il veut récupérer son talent.', 'Ding ding ding ! Oreille parfaite !'],
  es: ['¡Lo clavaste! Hasta mi metrónomo tiene celos.', '¡Bravo! Mis orejas hacen un baile.', '¡Pan comido!', '¡Estás on fire! Cuidado, el piano se derrite.', 'Mozart llamó: quiere su talento de vuelta.', '¡Ding ding ding! ¡Oído perfecto!'],
};
const WRONG: Record<CoachLang, string[]> = {
  en: ['Oops! My note just fell off the staff.', 'Hmm, that one hurt my feelings. And my ears.', 'Almost! Even Beethoven missed a few.', 'Plot twist: that was not the answer.', 'I need a hug and a nap. Try again!', 'Sad trombone noises...'],
  fr: ['Oups ! Ma note est tombée de la portée.', 'Aïe, ça a blessé mes sentiments. Et mes oreilles.', 'Presque ! Même Beethoven en a raté.', 'Rebondissement : ce n’était pas la réponse.', 'J’ai besoin d’un câlin et d’une sieste. Réessaie !', 'Bruit de trombone triste...'],
  es: ['¡Ups! Mi nota se cayó del pentagrama.', 'Ay, eso hirió mis sentimientos. Y mis oídos.', '¡Casi! Hasta Beethoven falló alguna.', 'Giro de guion: esa no era la respuesta.', 'Necesito un abrazo y una siesta. ¡Otra vez!', 'Sonido de trombón triste...'],
};
const TEMPO: Record<CoachLang, string> = { en: 'Not quite my tempo!', fr: 'Pas tout à fait mon tempo !', es: '¡No es del todo mi tempo!' };
const HINT: Record<CoachLang, string> = { en: 'Psst… I crossed out two wrong ones!', fr: 'Psst… j’ai barré deux mauvaises réponses !', es: 'Psst… ¡taché dos respuestas incorrectas!' };
const HINT_LABEL: Record<CoachLang, string> = { en: 'Hint', fr: 'Indice', es: 'Pista' };
const HINT_NONE: Record<CoachLang, string> = { en: 'No hints left!', fr: 'Plus d’indices !', es: '¡Sin pistas!' };

const lang = (l: string): CoachLang => (l === 'fr' || l === 'es' ? l : 'en');
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

export const MAX_HINTS = 2;
export const cheer = (l: string) => pick(RIGHT[lang(l)]);
export const sulk = (l: string, rhythm: boolean) => (rhythm ? TEMPO[lang(l)] + ' ' : '') + pick(WRONG[lang(l)]);
export const hintSaid = (l: string) => HINT[lang(l)];
export const hintLabel = (l: string, left: number) => `💡 ${HINT_LABEL[lang(l)]} (${left}/${MAX_HINTS})`;
export const noHints = (l: string) => HINT_NONE[lang(l)];
