import { describe, expect, it } from 'vitest';
import { englishScaleClip } from '../src/io/scale-clips';

const recordings = import.meta.glob('/public/voices/en/scales/*.wav', { query: '?url', import: 'default' });

describe('English warm-up recordings', () => {
  it('maps all key signatures to a supplied recording', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (let fifths = -7; fifths <= 7; fifths++) {
        const clip = englishScaleClip(fifths, mode);
        expect(clip).not.toBeNull();
        expect(`/public/voices/en/${clip}.wav` in recordings).toBe(true);
      }
    }
  });
  it('keeps the supplied sharp and flat spellings', () => {
    expect(englishScaleClip(0, 'major')).toContain('C major');
    expect(englishScaleClip(4, 'minor')).toContain('c-sharp minor');
    expect(englishScaleClip(-6, 'major')).toContain('G-flat major');
    expect(englishScaleClip(6, 'major')).toContain('F-sharp major');
    expect(englishScaleClip(-7, 'minor')).toContain('G-sharp minor');
  });
  it('rejects invalid signatures', () => {
    for (const fifths of [-8, 8, 0.5, NaN]) expect(englishScaleClip(fifths, 'major')).toBeNull();
  });
});
