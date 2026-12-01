/**
 * Writes the notation layer (src/core/notation.ts) as MusicXML 4.0 for an engraver (Verovio).
 * One piano part, two staves (treble / bass), divisions = 48 per quarter.
 * Every written note carries id="n<noteId>-<k>" so the rendered SVG can be matched back to
 * Piece.notes (tied segments of one sounding note share the same noteId).
 */
import type { Note, Piece } from './types';
import { notate, spellPitch, UNITS_PER_QUARTER as U, type WrittenEvent, type WrittenMeasure, type WrittenScore } from './notation';

const TYPE_NAME: Record<number, string> = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: '16th', 32: '32nd', 64: '64th' };
const DYNAMICS = new Set(['pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff', 'sf', 'sfz', 'sfp', 'fp', 'rfz', 'fz']);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const beatOf = (ts: [number, number]) => {
  const [n, d] = ts;
  return d >= 8 && n % 3 === 0 && n > 3 ? (3 * 4 * U) / d : (4 * U) / d;
};

/**
 * Span within which plain EIGHTH notes may share one beam (Gould): half bar in 4/4, the whole bar in
 * 2/4, 3/8, 2/8 and in 3/4 when the bar is all eighths; otherwise one beat. Sixteenths and shorter are
 * always grouped by beat; compound meters by dotted quarter.
 */
function eighthSpan(ts: [number, number], barLen: number, allEighths: boolean): number {
  const [n, d] = ts;
  const beat = beatOf(ts);
  const compound = d >= 8 && n % 3 === 0 && n > 3;
  if (compound) return beat;
  if (d === 8) return barLen;              // 2/8, 3/8 ...
  if (d === 4 && n === 2) return barLen;   // 2/4
  if (d === 4 && n === 4) return barLen / 2;
  if (d === 4 && n === 3 && allEighths) return barLen;
  if (d === 2) return beat;                // cut time: four eighths per half note
  return beat;
}

/** Beam states per event (level 1 = eighth beam, level 2 = sixteenth beam), grouped by metric rules. */
function beams(events: WrittenEvent[], ts: [number, number], barLen: number): Map<WrittenEvent, string[]> {
  const out = new Map<WrittenEvent, string[]>();
  const beat = beatOf(ts);
  const beamable = (e: WrittenEvent) => e.kind === 'note' && e.type >= 8 && !e.irregular;
  const notes = events.filter((e) => e.kind === 'note' || e.kind === 'rest');
  const allEighths = notes.length > 0 && notes.every((e) => e.kind === 'note' && e.type === 8 && !e.dots && !e.tuplet);
  const span = eighthSpan(ts, barLen, allEighths);
  // 1) groups of consecutive beamable notes inside one beat (rests break beams)
  const groups: WrittenEvent[][] = [];
  let cur: WrittenEvent[] = [];
  let curBeat = -1;
  const flush = () => { if (cur.length) groups.push(cur); cur = []; };
  for (const e of events) {
    const b = Math.floor(e.offset / beat);
    const inOneBeat = Math.floor((e.offset + e.dur - 1) / beat) === b;
    if (!beamable(e) || !inOneBeat) { flush(); curBeat = -1; continue; }
    const last = cur[cur.length - 1];
    if (b !== curBeat || (last && last.offset + last.dur !== e.offset)) { flush(); curBeat = b; }
    cur.push(e);
  }
  flush();
  // 2) join neighbouring beat groups of plain eighths that lie in the same eighth-beam span
  const plain = (g: WrittenEvent[]) => g.every((e) => e.type === 8 && !e.tuplet);
  const merged: WrittenEvent[][] = [];
  for (const g of groups) {
    const prev = merged[merged.length - 1];
    const pl = prev?.[prev.length - 1];
    if (prev && span > beat && plain(prev) && plain(g) && pl.offset + pl.dur === g[0].offset
      && Math.floor(prev[0].offset / span) === Math.floor((g[g.length - 1].offset + g[g.length - 1].dur - 1) / span)) {
      prev.push(...g);
    } else merged.push([...g]);
  }
  groups.length = 0;
  groups.push(...merged.filter((g) => g.length > 1));
  for (const g of groups) {
    g.forEach((e, i) => {
      const l1 = i === 0 ? 'begin' : i === g.length - 1 ? 'end' : 'continue';
      const states = [l1];
      if (e.type >= 16) {
        const prev = g[i - 1]?.type >= 16, next = g[i + 1]?.type >= 16;
        states.push(prev && next ? 'continue' : prev ? 'end' : next ? 'begin' : i === 0 ? 'forward hook' : 'backward hook');
      }
      out.set(e, states);
    });
  }
  return out;
}

interface Ctx { byId: Map<number, Note>; fifths: number; mode: 'major' | 'minor' }

function noteXml(e: WrittenEvent, xmlVoice: number, stem: 'up' | 'down' | undefined, beam: string[] | undefined, tuplet: 'start' | 'stop' | undefined, ids: Map<number, number>, ctx: Ctx): string {
  if (e.kind === 'rest') {
    if (e.wholeBar) return `<note><rest measure="yes"/><duration>${e.dur}</duration><voice>${xmlVoice}</voice><staff>${e.staff}</staff></note>`;
    return `<note><rest/><duration>${e.dur}</duration><voice>${xmlVoice}</voice><type>${TYPE_NAME[e.type] ?? 'quarter'}</type>${'<dot/>'.repeat(e.dots)}${e.tuplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''}<staff>${e.staff}</staff>${tuplet ? `<notations><tuplet type="${tuplet}" bracket="no"/></notations>` : ''}</note>`;
  }
  // grace notes printed before the first written segment of a note (slashed eighths, no duration)
  const first = !e.tieStop;
  const lead = first ? e.pitches.map((p) => ctx.byId.get(p.noteId)?.grace ?? []).find((g) => g.length) ?? [] : [];
  const graces = lead.map((midi) => {
    const s = spellPitch(midi, ctx.fifths, ctx.mode);
    return `<note><grace slash="yes"/><pitch><step>${s.step}</step>${s.alter ? `<alter>${s.alter}</alter>` : ''}<octave>${s.octave}</octave></pitch><voice>${xmlVoice}</voice><type>eighth</type><staff>${e.displayStaff ?? e.staff}</staff></note>`;
  }).join('');
  return graces + e.pitches.map((p, i) => {
    const k = ids.get(p.noteId) ?? 0;
    ids.set(p.noteId, k + 1);
    const src = ctx.byId.get(p.noteId);
    const ties = (e.tieStop ? '<tie type="stop"/>' : '') + (e.tieStart ? '<tie type="start"/>' : '');
    const tied = (e.tieStop ? '<tied type="stop"/>' : '') + (e.tieStart ? '<tied type="start"/>' : '');
    const tup = i === 0 && tuplet ? `<tuplet type="${tuplet}" bracket="no"/>` : '';
    // marks belong to the first written segment of the note; chord-wide marks on the chord's first note
    let marks = '';
    if (first && src) {
      const art = src.art ?? [];
      if (i === 0) {
        const a = (art.includes('accent') ? '<accent/>' : '') + (art.includes('stac') || (src.stac && !art.length) ? '<staccato/>' : '')
          + (art.includes('stacc2') ? '<staccatissimo/>' : '') + (art.includes('tenuto') ? '<tenuto/>' : '') + (art.includes('marcato') ? '<strong-accent type="up"/>' : '');
        if (a) marks += `<articulations>${a}</articulations>`;
        if (art.includes('fermata')) marks += '<fermata type="upright"/>';
        const orn = (src.trill ? '<trill-mark/>' : '') + (src.mord === -1 ? '<mordent/>' : '') + (src.mord === 1 ? '<inverted-mordent/>' : '')
          + (src.turn ? (src.inv ? '<inverted-turn/>' : '<turn/>') : '') + (src.trem ? `<tremolo type="single">${src.trem}</tremolo>` : '');
        if (orn) marks += `<ornaments>${orn}</ornaments>`;
      }
      if (src.arp) marks += '<arpeggiate/>';
      if (src.fingering) marks += `<technical><fingering>${src.fingering}</fingering></technical>`;
    }
    const notations = tied || tup || marks ? `<notations>${tied}${tup}${marks}</notations>` : '';
    const alter = p.spelling.alter ? `<alter>${p.spelling.alter}</alter>` : '';
    return `<note id="n${p.noteId}-${k}">${i > 0 ? '<chord/>' : ''}<pitch><step>${p.spelling.step}</step>${alter}<octave>${p.spelling.octave}</octave></pitch>`
      + `<duration>${e.dur}</duration>${ties}<voice>${xmlVoice}</voice><type>${TYPE_NAME[e.type] ?? 'quarter'}</type>${'<dot/>'.repeat(e.dots)}`
      + (p.show ? `<accidental>${p.show}</accidental>` : '')
      + (e.tuplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '')
      + (stem ? `<stem>${stem}</stem>` : '') + `<staff>${e.displayStaff ?? e.staff}</staff>`
      + (i === 0 && beam ? beam.map((b, li) => `<beam number="${li + 1}">${b}</beam>`).join('') : '')
      + notations + '</note>';
  }).join('');
}

function measureXml(m: WrittenMeasure, prev: WrittenMeasure | undefined, piece: Piece, ids: Map<number, number>, ctx: Ctx): string {
  const attrs: string[] = [];
  if (!prev) attrs.push(`<divisions>${U}</divisions>`);
  if (!prev || prev.keyFifths !== m.keyFifths) attrs.push(`<key><fifths>${m.keyFifths}</fifths>${!prev ? `<mode>${piece.mode}</mode>` : ''}</key>`);
  const fullLen = (m.timeSig[0] * 4 * U) / m.timeSig[1];
  if (!prev || prev.timeSig[0] !== m.timeSig[0] || prev.timeSig[1] !== m.timeSig[1]) attrs.push(`<time><beats>${m.timeSig[0]}</beats><beat-type>${m.timeSig[1]}</beat-type></time>`);
  if (!prev) attrs.push('<staves>2</staves>');
  ([1, 2] as const).forEach((s, i) => {
    const c = m.clefs[i];
    if (!prev || prev.clefs[i] !== c) attrs.push(`<clef number="${s}"><sign>${c[0]}</sign><line>${c.slice(1)}</line></clef>`);
  });
  let body = attrs.length ? `<attributes>${attrs.join('')}</attributes>` : '';
  // tempo as playback data only: Noteo shows its own tempo control, and a printed mark would crowd bar 1
  if (!prev && piece.bpm) body += `<sound tempo="${Math.round(piece.bpm)}"/>`;
  const barStart = piece.measures[m.index]?.start ?? 0, barEnd = barStart + m.length / U;
  const inBar = (b: number) => b >= barStart - 1e-9 && b < barEnd - 1e-9;
  const offsetOf = (b: number) => { const o = Math.round((b - barStart) * U); return o ? `<offset>${o}</offset>` : ''; };
  // hairpins (crescendo / diminuendo): start and stop may fall in different bars
  for (const w of piece.marks ?? []) {
    if (w.kind !== 'wedge') continue;
    if (inBar(w.beat)) body += `<direction placement="below"><direction-type><wedge type="${w.cres ? 'crescendo' : 'diminuendo'}" number="1"/></direction-type>${offsetOf(w.beat)}<staff>1</staff></direction>`;
    if (w.end !== undefined && (inBar(w.end) || (Math.abs(w.end - barEnd) < 1e-9 && m.index === piece.measures.length - 1))) body += `<direction><direction-type><wedge type="stop" number="1"/></direction-type>${offsetOf(Math.min(w.end, barEnd - 1 / U))}<staff>1</staff></direction>`;
  }
  // sustain pedal: "Ped." ... "*" under the bass staff
  for (const p of piece.pedals ?? []) {
    if (inBar(p.start)) body += `<direction placement="below"><direction-type><pedal type="start" line="no" sign="yes"/></direction-type>${offsetOf(p.start)}<staff>2</staff></direction>`;
    if (inBar(p.end)) body += `<direction placement="below"><direction-type><pedal type="stop" line="no" sign="yes"/></direction-type>${offsetOf(p.end)}<staff>2</staff></direction>`;
  }
  // printed text marks and dynamics of this bar (e.g. "⚠ page 19 missing", "dolce", "p")
  for (const mk of piece.marks ?? []) {
    if (mk.beat < barStart - 1e-9 || mk.beat >= barEnd - 1e-9 || !mk.text) continue;
    const off = Math.round((mk.beat - barStart) * U);
    const dyn = mk.kind === 'dyn' && DYNAMICS.has(mk.text);
    if (mk.kind !== 'text' && !dyn) continue;
    const type = dyn ? `<dynamics><${mk.text}/></dynamics>` : `<words>${esc(mk.text)}</words>`;
    body += `<direction placement="${dyn ? 'below' : 'above'}"><direction-type>${type}</direction-type>${off ? `<offset>${off}</offset>` : ''}<staff>1</staff></direction>`;
  }

  const streams = new Map<string, WrittenEvent[]>();
  for (const e of m.events) {
    const k = `${e.staff}:${e.voice}`;
    (streams.get(k) ?? streams.set(k, []).get(k)!).push(e);
  }
  const keys = [...streams.keys()].sort();
  let first = true;
  for (const k of keys) {
    const evs = streams.get(k)!.sort((a, b) => a.offset - b.offset);
    const [staff, voice] = k.split(':').map(Number);
    const twoVoices = streams.has(`${staff}:2`);
    const stem = twoVoices ? (voice === 1 ? 'up' : 'down') : undefined;
    const xmlVoice = (staff - 1) * 4 + voice;
    if (!first) body += `<backup><duration>${m.length}</duration></backup>`;
    first = false;
    const bm = beams(evs, m.timeSig, m.length);
    let tupSum = 0, tupGroup = 0;
    let pos = 0;
    for (const e of evs) {
      if (e.offset > pos) body += `<forward><duration>${e.offset - pos}</duration><voice>${xmlVoice}</voice><staff>${staff}</staff></forward>`;
      let tup: 'start' | 'stop' | undefined;
      if (e.tuplet) {
        if (tupSum === 0) { tupGroup = e.dur * 3; tup = 'start'; }
        tupSum += e.dur;
        if (tupSum >= tupGroup) { tup = tup === 'start' ? undefined : 'stop'; tupSum = 0; }
      } else tupSum = 0;
      body += noteXml(e, xmlVoice, stem, bm.get(e), tup, ids, ctx);
      pos = e.offset + e.dur;
    }
    if (pos < m.length) body += `<forward><duration>${m.length - pos}</duration><voice>${xmlVoice}</voice><staff>${staff}</staff></forward>`;
  }
  const implicit = m.length < fullLen && (m.index === 0 || m.number === '0') ? ' implicit="yes"' : '';
  return `<measure number="${esc(m.number)}"${implicit}>${body}</measure>`;
}

export function writtenToMusicXml(piece: Piece, score: WrittenScore = notate(piece)): string {
  const ids = new Map<number, number>();
  const ctx: Ctx = { byId: new Map(piece.notes.map((n) => [n.id, n])), fifths: piece.keyFifths, mode: piece.mode };
  const measures = score.measures.map((m, i) => measureXml(m, score.measures[i - 1], piece, ids, ctx)).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
<work><work-title>${esc(piece.title)}</work-title></work>
<identification>${piece.composer ? `<creator type="composer">${esc(piece.composer)}</creator>` : ''}</identification>
<part-list><score-part id="P1"><part-name print-object="no">Piano</part-name></score-part></part-list>
<part id="P1">
${measures}
</part>
</score-partwise>`;
}

/** Sounding note id of a rendered element id ("n12-0" -> 12), or undefined. */
export const noteIdOf = (elementId: string): number | undefined => {
  const m = /^n(\d+)-\d+$/.exec(elementId);
  return m ? +m[1] : undefined;
};
