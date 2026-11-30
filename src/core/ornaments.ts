/**
 * Playback of ornaments that the score only marks with a sign: trills, turns and grace notes.
 * The notes themselves stay as written (display, grading and hands use them as they are);
 * this only expands them into the quick notes a pianist would really play.
 */
export interface OrnNote {
  midi: number;
  start: number;
  dur: number;
  vel?: number;
  len?: number;
  stac?: boolean;
  /** main note carries a trill (alternates with `upper`) */
  trill?: boolean;
  turn?: boolean;
  upper?: number;
  lower?: number;
  /** grace notes played just before this note (pitches, in written order) */
  grace?: number[];
  inv?: boolean;
  mord?: 1 | -1;
  trem?: number;
  arp?: boolean;
  staff?: number;
  id?: number;
  /** set on expanded notes: the written note they come from, and whether they are the neighbour/grace note */
  src?: number;
  alt?: boolean;
}

/** Diatonic neighbour above/below `midi` in the key given by its number of sharps (+) or flats (-). */
export function neighbour(midi: number, fifths: number, dir: 1 | -1): number {
  const tonic = (((fifths * 7) % 12) + 12) % 12;
  const scale = new Set([0, 2, 4, 5, 7, 9, 11].map((o) => (tonic + o) % 12));
  for (let d = 1; d <= 2; d++) if (scale.has((((midi + dir * d) % 12) + 12) % 12)) return midi + dir * d;
  return midi + dir * 2;
}

export function expandOrnaments<T extends OrnNote>(rawNotes: T[]): OrnNote[] {
  const out: OrnNote[] = [];
  // arpeggiated (rolled) chords: notes enter from the lowest up, a hair apart, and all end together
  let notes: T[] = rawNotes;
  if (rawNotes.some((n) => n.arp)) {
    const groups = new Map<string, T[]>();
    for (const n of rawNotes) if (n.arp) { const k = n.start.toFixed(3); (groups.get(k) ?? groups.set(k, []).get(k)!).push(n); }
    const shifted = new Map<T, T>();
    groups.forEach((g) => {
      g.sort((a, b) => a.midi - b.midi);
      const gap = Math.min(0.07, ...g.map((n) => n.dur / (g.length * 2)));
      g.forEach((n, i) => shifted.set(n, { ...n, start: n.start + i * gap, dur: n.dur - i * gap }));
    });
    notes = rawNotes.map((n) => shifted.get(n) ?? n);
  }
  let cur: T = notes[0];
  const push = (o: OrnNote) => { out.push({ ...o, staff: cur.staff, src: cur.id, alt: o.midi !== cur.midi }); };
  for (const n of notes) {
    cur = n;
    const vel = n.vel ?? 0.7;
    let start = n.start;
    let dur = n.dur;
    if (n.grace?.length) {
      // grace notes are short and lean on the main note: they take a sliver of time just before it
      const g = Math.min(0.08, n.dur / 4);
      n.grace.forEach((m, i) => push({ midi: m, start: n.start - g * (n.grace!.length - i), dur: g, vel: vel * 0.85, len: 1 }));
    }
    if (n.trill && n.upper !== undefined && dur >= 0.2) {
      const step = Math.min(0.125, dur / 4);
      const count = Math.max(2, Math.floor(dur / step));
      for (let i = 0; i < count; i++) {
        const last = i === count - 1;
        push({ midi: i % 2 === 0 || last ? n.midi : n.upper, start: start + i * step, dur: last ? dur - i * step : step, vel: vel * (i === 0 ? 1 : 0.88), len: last ? (n.len ?? 1) : 1 });
      }
      continue;
    }
    if (n.mord && n.upper !== undefined && n.lower !== undefined && dur >= 0.2) {
      const q = Math.min(0.1, dur / 6);
      [n.midi, n.mord === 1 ? n.upper : n.lower].forEach((m, i) => push({ midi: m, start: start + i * q, dur: q, vel: vel * 0.92, len: 1 }));
      push({ midi: n.midi, start: start + 2 * q, dur: dur - 2 * q, vel: vel * 0.9, len: n.len });
      continue;
    }
    if (n.trem && dur >= 0.25) {
      // measured single-note tremolo: the note repeated at 8th/16th/32nd values
      const step = Math.min(dur / 2, 0.5 / Math.pow(2, n.trem - 1));
      const count = Math.max(2, Math.round(dur / step));
      for (let i = 0; i < count; i++) push({ midi: n.midi, start: start + i * (dur / count), dur: dur / count, vel: vel * (i === 0 ? 1 : 0.85), len: 0.9 });
      continue;
    }
    if (n.turn && n.upper !== undefined && n.lower !== undefined && dur >= 0.25) {
      const q = Math.min(0.2, dur / 5);
      const seq = n.inv ? [n.lower, n.midi, n.upper, n.midi] : [n.upper, n.midi, n.lower, n.midi];
      seq.forEach((m, i) => push({ midi: m, start: start + i * q, dur: i === 3 ? dur - 3 * q : q, vel: vel * 0.92, len: 1 }));
      continue;
    }
    push({ midi: n.midi, start, dur, vel: n.vel, len: n.len, stac: n.stac });
  }
  return out;
}
