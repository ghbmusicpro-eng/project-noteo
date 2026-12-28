/**
 * Written music for the games: note names in the app's language, staff positions, and small staves drawn as SVG
 * with the rules of a printed score (Bravura glyphs, ledger lines, stems, accidentals side by side).
 */
import { getLang } from '../i18n/strings';
import { spellPitch, diatonicIndex, type Spelling } from '../core/notation';

type L3 = { en: string; fr: string; es: string };
/** Picks the text of the app's language. */
export const say = (en: string, fr: string, es: string): string => ({ en, fr: fr.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'), es } as L3)[getLang() as keyof L3] ?? en;

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const, SEMIS = [0, 2, 4, 5, 7, 9, 11];
const names = () => say('C D E F G A B', 'Do Ré Mi Fa Sol La Si', 'Do Re Mi Fa Sol La Si').split(' ');
const signs = (alter: number) => (alter > 0 ? '♯'.repeat(alter) : '♭'.repeat(-alter));
/** "Do", "Fa♯", "Si♭" */
export const writtenName = (s: Spelling): string => names()[LETTERS.indexOf(s.step)] + signs(s.alter);
export const spell = (midi: number, fifths = 0, direction = 0): Spelling => spellPitch(midi, fifths, 'major', direction);
export const nameOf = (midi: number, fifths = 0): string => writtenName(spell(midi, fifths));
export const midiOf = (s: Spelling): number => 12 * (s.octave + 1) + SEMIS[LETTERS.indexOf(s.step)] + s.alter;

/** The note `letters` steps above `from`, sounding `semis` semitones higher: a third is always written on the next line or space. */
export function above(from: Spelling, letters: number, semis: number): Spelling {
  const at = LETTERS.indexOf(from.step) + letters, step = LETTERS[at % 7], octave = from.octave + Math.floor(at / 7);
  return { step, octave, alter: midiOf(from) + semis - midiOf({ step, octave, alter: 0 }) };
}
export type ChordKind = 'maj' | 'min' | 'dim' | 'aug';
export const TRIADS: Record<ChordKind, [number, number]> = { maj: [4, 3], min: [3, 4], dim: [3, 3], aug: [4, 4] };
export const triad = (root: Spelling, kind: ChordKind): Spelling[] => [root, above(root, 2, TRIADS[kind][0]), above(root, 4, TRIADS[kind][0] + TRIADS[kind][1])];
export const kindName = (k: ChordKind): string => ({ maj: say('major', 'majeur', 'mayor'), min: say('minor', 'mineur', 'menor'), dim: say('diminished', 'diminué', 'disminuido'), aug: say('augmented', 'augmenté', 'aumentado') })[k];
export const chordName = (root: Spelling, k: ChordKind): string => `${writtenName(root)} ${kindName(k)}`;
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The part of the keyboard to show for these notes: from a C or an F to a white key, one octave at least, so that keys stay wide on a phone. */
export function keySpan(midis: number[]): [low: number, high: number] {
  let low = Math.min(...midis), high = Math.max(...midis);
  while (low % 12 !== 0 && low % 12 !== 5) low--;
  high = Math.max(high, low + 12);
  while ([1, 3, 6, 8, 10].includes(high % 12)) high++;
  return [low, high];
}

export type Clef = 'treble' | 'bass';
/** Staff positions count half-spaces from the bottom line (0), so the top line is 8. Bottom line: E4 (treble), G2 (bass). */
export const staffPosition = (s: Spelling, clef: Clef): number => diatonicIndex(s) - (clef === 'treble' ? 30 : 18);
/** Ledger lines needed by a note at this position: -2, -4… below the staff, 10, 12… above it. */
export function ledgerLines(pos: number): number[] {
  const out: number[] = [];
  for (let p = -2; p >= pos; p -= 2) out.push(p);
  for (let p = 10; p <= pos; p += 2) out.push(p);
  return out;
}
const SHARPS = [8, 5, 9, 6, 3, 7, 4], FLATS = [4, 7, 3, 6, 2, 5, 1];
/** Where the sharps or flats of a key signature sit on the staff. */
export const keySignature = (fifths: number, clef: Clef): number[] => (fifths > 0 ? SHARPS : FLATS).slice(0, Math.abs(fifths)).map((p) => (clef === 'treble' ? p : p - 2));
/** Alteration given to each letter by the key signature. */
export const keyAlter = (fifths: number, step: string): number => ((fifths > 0 ? 'FCGDAEB'.slice(0, fifths) : 'BEADGCF'.slice(0, -fifths)).includes(step) ? Math.sign(fifths) : 0);

const cp = (n: number) => String.fromCodePoint(n);
export const GLYPH = { treble: cp(0xe050), bass: cp(0xe062), black: cp(0xe0a4), half: cp(0xe0a3), whole: cp(0xe0a2), flagUp: cp(0xe240), flagDown: cp(0xe241), sharp: cp(0xe262), flat: cp(0xe260), natural: cp(0xe261), four: cp(0xe084), p: cp(0xe520), m: cp(0xe521), f: cp(0xe522) };
export const signGlyph = (alter: number): string => (alter === 0 ? GLYPH.natural : alter === 2 ? cp(0xe263) : alter === -2 ? cp(0xe264) : alter > 0 ? GLYPH.sharp : GLYPH.flat);
export const headGlyph = (beats: number): string => (beats >= 4 ? GLYPH.whole : beats >= 2 ? GLYPH.half : GLYPH.black);

export interface StaveNote { notes: Spelling[]; color?: string; name?: string; ghost?: boolean }
/** A staff with its clef and a few notes or chords, spread over the width. */
export function staveSvg(columns: StaveNote[], o: { clef?: Clef; width?: number; gap?: number; names?: boolean; fifths?: number; time?: boolean } = {}): string {
  const g = o.gap ?? 24, W = o.width ?? 390, clef = o.clef ?? 'treble', ink = '#1F1B2E';
  const all = columns.flatMap((c) => c.notes.map((n) => staffPosition(n, clef)));
  const low = Math.min(0, ...all), high = Math.max(8, ...all), top = g * Math.max(1.6, (high - 8) / 2 + 1.2), y = (p: number) => top + 4 * g - (p * g) / 2;
  const H = y(low) + g * (o.names === false ? 2 : 2.9), sig = keySignature(o.fifths ?? 0, clef), from = g * (3.6 + sig.length * 0.95 + (o.time ? 1.9 : 0)), room = (W - from - g * 0.8) / Math.max(1, columns.length), w = 0.59 * g;
  const text = (s: string, x: number, yy: number, fill: string) => `<text x="${x}" y="${yy}" font-family="Bravura" font-size="${g * 4}" fill="${fill}">${s}</text>`;
  const line = (x1: number, y1: number, x2: number, y2: number, c: string, width: number) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${width}"/>`;
  let s = [0, 2, 4, 6, 8].map((p) => line(0, y(p), W, y(p), ink, Math.max(1.1, g * 0.08))).join('') + text(GLYPH[clef], g * 0.4, y(clef === 'treble' ? 2 : 6), ink)
    + sig.map((p, i) => text((o.fifths ?? 0) > 0 ? GLYPH.sharp : GLYPH.flat, g * (3.3 + i * 0.95), y(p), ink)).join('') + (o.time ? [6, 2].map((p) => text(GLYPH.four, from - g * 1.7, y(p), ink)).join('') : '');
  columns.forEach((c, i) => {
    const x = from + room * (i + 0.5) + (c.notes.length > 1 && c.notes.some((n) => n.alter) ? g * 0.5 : 0), color = c.color ?? ink, at = c.notes.map((n) => staffPosition(n, clef)).sort((a, b) => a - b);
    if (c.ghost) s += `<ellipse cx="${x}" cy="${y(4)}" rx="${g * 0.62}" ry="${g * 0.46}" fill="#fff" stroke="#4C5BD4" stroke-width="2.4" stroke-dasharray="5 4"/>`;
    else if (at.length) {
      for (const p of new Set([...ledgerLines(at[0]), ...ledgerLines(at[at.length - 1])])) s += line(x - w - g * 0.42, y(p), x + w + g * 0.42, y(p), color, g * 0.15);
      let shift = 0, before = 99;
      for (const n of [...c.notes].sort((a, b) => staffPosition(b, clef) - staffPosition(a, clef))) {
        const p = staffPosition(n, clef);
        s += text(GLYPH.black, x - w, y(p), color);
        if (n.alter !== keyAlter(o.fifths ?? 0, n.step)) { shift = before - p < 6 ? shift + 1 : 0; before = p; s += text(signGlyph(n.alter), x - w - g * (1.2 + (shift % 3) * 0.95), y(p), color); }
      }
      const up = Math.abs(at[0] - 4) >= Math.abs(at[at.length - 1] - 4) && at[0] < 4, sx = up ? x + w - g * 0.06 : x - w + g * 0.06;
      const tip = up ? Math.min(y(at[at.length - 1]) - 3.5 * g, y(4)) : Math.max(y(at[0]) + 3.5 * g, y(4));
      s += line(sx, y(up ? at[0] : at[at.length - 1]), sx, tip, color, g * 0.12);
    }
    if (c.name) s += `<text x="${x}" y="${y(low) + g * 2.1}" font-size="${Math.max(14, g * 0.66)}" font-weight="900" fill="${c.ghost ? '#4C5BD4' : c.color ?? '#5B5873'}" text-anchor="middle">${c.name}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-hidden="true">${s}</svg>`;
}
/** A small keyboard with some keys coloured. counts: written over the arcs that go from one coloured key to the next. */
export function keysSvg(marks: { m: number; color?: string }[], o: { low?: number; high?: number; sharp?: boolean; counts?: string[]; tags?: { from: number; to: number; text: string }[] } = {}): string {
  const low = o.low ?? 60, high = o.high ?? 72, black = (m: number) => [1, 3, 6, 8, 10].includes(m % 12), all = Array.from({ length: high - low + 1 }, (_, i) => low + i), whites = all.filter((m) => !black(m));
  const W = 390, w = (W - 4) / whites.length, top = o.counts || o.tags ? 58 : 4, H = 138, x = (m: number) => 2 + (black(m) ? (whites.indexOf(m - 1) + 1) * w : (whites.indexOf(m) + 0.5) * w);
  const of = (m: number) => marks.find((k) => k.m === m), name = (m: number) => writtenName(spell(m, o.sharp ? 2 : -2));
  let s = '';
  for (const m of all.filter((k) => !black(k)).concat(all.filter(black))) {
    const on = of(m), b = black(m), kw = b ? w * 0.62 : w, kh = b ? H * 0.6 : H;
    s += `<rect x="${x(m) - kw / 2}" y="${top}" width="${kw}" height="${kh}" rx="${b ? 5 : 7}" fill="${on ? on.color ?? '#FF9A1F' : b ? '#1F1B2E' : '#fff'}" stroke="#1F1B2E" stroke-width="1.6"/>`;
    if (on && !o.tags) s += `<text x="${x(m)}" y="${top + kh - (b ? 10 : 14)}" font-size="${b ? Math.min(14, w * 0.3) : Math.min(18, w * 0.42)}" font-weight="900" fill="#2A1A06" text-anchor="middle">${name(m)}</text>`;
  }
  const label = (cx: number, text: string) => `<rect x="${cx - 9 - text.length * 5}" y="6" width="${18 + text.length * 10}" height="28" rx="14" fill="#4C5BD4"/><text x="${cx}" y="26" font-size="17" font-weight="900" fill="#fff" text-anchor="middle">${text}</text>`;
  o.counts?.forEach((c, i) => { const a = x(marks[i].m), z = x(marks[i + 1].m); s += `<path d="M${a + 3} ${top - 3}Q${(a + z) / 2} ${top - 44} ${z - 3} ${top - 3}" fill="none" stroke="#4C5BD4" stroke-width="3"/>${label((a + z) / 2, c)}`; });
  o.tags?.forEach((t) => { const a = x(t.from) - w * 0.31, z = x(t.to) + w * 0.31; s += `<path d="M${a} ${top - 4}v-9H${z}v9" fill="none" stroke="#4C5BD4" stroke-width="3" stroke-linejoin="round"/>${label((a + z) / 2, t.text)}`; });
  return `<svg viewBox="0 0 ${W} ${top + H + 3}" width="${W}" height="${top + H + 3}" aria-hidden="true">${s}</svg>`;
}
/** One bar per row: each note takes the room of its length. */
export const barsHtml = (rows: number[][], unit: (beats: number) => string): string => rows.map((r) => `<div class="pl-bars">${r.map((v) => `<span style="flex:${v}">${valueSvg(v, 66)}<small>${unit(v)}</small></span>`).join('')}</div>`).join('');
/** One note alone, without a staff: ♩ and the others, drawn like in the score. dots: 1 for a dotted note. */
export function valueSvg(beats: number, size = 84): string {
  const dotted = [0.75, 1.5, 3, 6].includes(beats), plain = dotted ? beats / 1.5 : beats, ink = '#1F1B2E';
  return `<svg viewBox="0 0 64 92" height="${size}" aria-hidden="true"><g font-family="Bravura" font-size="72" fill="${ink}"><text x="${plain >= 4 ? 17 : 20}" y="${plain >= 4 ? 52 : 76}">${headGlyph(plain)}</text>${plain < 4 ? `<path d="M40 74V14" stroke="${ink}" stroke-width="2.6"/>` : ''}${plain === 0.5 ? `<text x="39" y="15">${GLYPH.flagUp}</text>` : plain === 0.25 ? `<text x="39" y="15">${cp(0xe242)}</text>` : ''}${dotted ? `<circle cx="51" cy="${plain >= 4 ? 50 : 72}" r="4.4"/>` : ''}</g></svg>`;
}
export const valueName = (beats: number): string => ({
  4: say('Whole note', 'Ronde', 'Redonda'), 3: say('Dotted half', 'Blanche pointée', 'Blanca con puntillo'), 2: say('Half note', 'Blanche', 'Blanca'), 1.5: say('Dotted quarter', 'Noire pointée', 'Negra con puntillo'),
  1: say('Quarter note', 'Noire', 'Negra'), 0.5: say('Eighth note', 'Croche', 'Corchea'), 0.25: say('Sixteenth', 'Double croche', 'Semicorchea'),
} as Record<string, string>)[beats] ?? String(beats);
