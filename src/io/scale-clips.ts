/** Maps recognised key signatures to the supplied English warm-up recordings. */
export function englishScaleClip(fifths: number, mode: 'major' | 'minor'): string | null {
  if (!Number.isInteger(fifths) || fifths < -7 || fifths > 7) return null;
  const major = ['B', 'G-flat', 'D-flat', 'A-flat', 'E-flat', 'B-flat', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F-sharp', 'D-flat'];
  const minor = ['A-flat', 'E-flat', 'B-flat', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F-sharp', 'c-sharp', 'G-sharp', 'D-sharp', 'B-flat'];
  const tonic = (mode === 'major' ? major : minor)[fifths + 7];
  return `scales/${tonic === 'A-flat' && mode === 'minor' ? 'G-sharp' : tonic} ${mode} (consolidated)`;
}
