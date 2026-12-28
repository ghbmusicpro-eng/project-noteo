/** Piano Tiles, the game: the C major scale up and down for two minutes, faster and faster. */
import type { Inputs } from '../io/inputs';
import { getLang } from '../i18n/strings';
import { tilesGame } from './tiles';

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62];
export const cMajorLabel = (): string => ({ en: 'C major', fr: 'Do majeur', es: 'Do mayor' })[getLang() as 'en' | 'fr' | 'es'] ?? 'C major';

export function pianoTiles(inputs: Inputs, award: (xp: number) => void, back: () => void): HTMLElement {
  return tilesGame({ steps: SCALE.map((m) => [m]), label: cMajorLabel(), inputs, loopSeconds: 120, onBack: back, onEnd: (won) => { if (won) award(15); } }).el;
}
