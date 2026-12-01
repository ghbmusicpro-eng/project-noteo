/**
 * Writes the notation layer (src/core/notation.ts) as MusicXML 4.0 for an engraver (Verovio).
 * One piano part, two staves (treble / bass), divisions = 48 per quarter.
 * Every written note carries id="n<noteId>-<k>" so the rendered SVG can be matched back to
 * Piece.notes (tied segments of one sounding note share the same noteId).
 */
import type { Piece } from './types';
import { notate, UNITS_PER_QUARTER as U, type WrittenEvent, type WrittenMeasure, type WrittenScore } from './notation';

const TYPE_NAME: Record<number, string> = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: '16th', 32: '32nd', 64: '64th' };
const DYNAMICS = new Set(['pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff', 'sf', 'sfz', 'sfp', 'fp', 'rfz', 'fz']);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const beatOf = (ts: [number, number]) => {
  const [n, d] = ts;
  return d >= 8 && n % 3 === 0 && n > 3 ? (3 * 4 * U) / d : (4 * U) / d;
};

/** Beam states per event (level 1 = eighth beam, level 2 = sixteenth beam), grouped by beat. */
function beams(events: WrittenEvent[], ts: [number, number]): Map<WrittenEvent, string[]> {
  const out = new Map<WrittenEvent, string[]>();
  const beat = beatOf(ts);
  const groups: WrittenEvent[][] = [];
  let cur: WrittenEvent[] = [];
  let curBeat = -1;
  const flush = () => { if (cur.length > 1) groups.push(cur); cur = []; };
  for (const e of events) {
    const b = Math.floor(e.offset / beat);
    const beamable = e.kind === 'note' && e.type >= 8 && !e.irregular;
    if (!beamable || b !== curBeat || Math.floor((e.offset + e.dur - 1) / beat) !== b) {
      flush();
      curBeat = b;
      if (beamable && Math.floor((e.offset + e.dur - 1) / beat) === b) cur.push(e);
      continue;
    }
    cur.push(e);
  }
  flush();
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

function noteXml(e: WrittenEvent, xmlVoice: number, stem: 'up' | 'down' | undefined, beam: string[] | undefined, tuplet: 'start' | 'stop' | undefined, ids: Map<number, number>): string {
  if (e.kind === 'rest') {
    if (e.wholeBar) return `<note><rest measure="yes"/><duration>${e.dur}</duration><voice>${xmlVoice}</voice><staff>${e.staff}</staff></note>`;
    return `<note><rest/><duration>${e.dur}</duration><voice>${xmlVoice}</voice><type>${TYPE_NAME[e.type] ?? 'quarter'}</type>${'<dot/>'.repeat(e.dots)}${e.tuplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''}<staff>${e.staff}</staff>${tuplet ? `<notations><tuplet type="${tuplet}" bracket="no"/></notations>` : ''}</note>`;
  }
  return e.pitches.map((p, i) => {
    const k = ids.get(p.noteId) ?? 0;
    ids.set(p.noteId, k + 1);
    const ties = (e.tieStop ? '<tie type="stop"/>' : '') + (e.tieStart ? '<tie type="start"/>' : '');
    const tied = (e.tieStop ? '<tied type="stop"/>' : '') + (e.tieStart ? '<tied type="start"/>' : '');
    const tup = i === 0 && tuplet ? `<tuplet type="${tuplet}" bracket="no"/>` : '';
    const notations = tied || tup ? `<notations>${tied}${tup}</notations>` : '';
    const alter = p.spelling.alter ? `<alter>${p.spelling.alter}</alter>` : '';
    return `<note id="n${p.noteId}-${k}">${i > 0 ? '<chord/>' : ''}<pitch><step>${p.spelling.step}</step>${alter}<octave>${p.spelling.octave}</octave></pitch>`
      + `<duration>${e.dur}</duration>${ties}<voice>${xmlVoice}</voice><type>${TYPE_NAME[e.type] ?? 'quarter'}</type>${'<dot/>'.repeat(e.dots)}`
      + (p.show ? `<accidental>${p.show}</accidental>` : '')
      + (e.tuplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '')
      + (stem ? `<stem>${stem}</stem>` : '') + `<staff>${e.staff}</staff>`
      + (i === 0 && beam ? beam.map((b, li) => `<beam number="${li + 1}">${b}</beam>`).join('') : '')
      + notations + '</note>';
  }).join('');
}

function measureXml(m: WrittenMeasure, prev: WrittenMeasure | undefined, piece: Piece, ids: Map<number, number>): string {
  const attrs: string[] = [];
  if (!prev) attrs.push(`<divisions>${U}</divisions>`);
  if (!prev || prev.keyFifths !== m.keyFifths) attrs.push(`<key><fifths>${m.keyFifths}</fifths>${!prev ? `<mode>${piece.mode}</mode>` : ''}</key>`);
  const fullLen = (m.timeSig[0] * 4 * U) / m.timeSig[1];
  if (!prev || prev.timeSig[0] !== m.timeSig[0] || prev.timeSig[1] !== m.timeSig[1]) attrs.push(`<time><beats>${m.timeSig[0]}</beats><beat-type>${m.timeSig[1]}</beat-type></time>`);
  if (!prev) attrs.push('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>');
  let body = attrs.length ? `<attributes>${attrs.join('')}</attributes>` : '';
  // tempo as playback data only: Noteo shows its own tempo control, and a printed mark would crowd bar 1
  if (!prev && piece.bpm) body += `<sound tempo="${Math.round(piece.bpm)}"/>`;
  // printed text marks and dynamics of this bar (e.g. "⚠ page 19 missing", "dolce", "p")
  const barStart = piece.measures[m.index]?.start ?? 0, barEnd = barStart + m.length / U;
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
    const bm = beams(evs, m.timeSig);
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
      body += noteXml(e, xmlVoice, stem, bm.get(e), tup, ids);
      pos = e.offset + e.dur;
    }
    if (pos < m.length) body += `<forward><duration>${m.length - pos}</duration><voice>${xmlVoice}</voice><staff>${staff}</staff></forward>`;
  }
  const implicit = m.length < fullLen && (m.index === 0 || m.number === '0') ? ' implicit="yes"' : '';
  return `<measure number="${esc(m.number)}"${implicit}>${body}</measure>`;
}

export function writtenToMusicXml(piece: Piece, score: WrittenScore = notate(piece)): string {
  const ids = new Map<number, number>();
  const measures = score.measures.map((m, i) => measureXml(m, score.measures[i - 1], piece, ids)).join('\n');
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
