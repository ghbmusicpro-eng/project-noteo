import { neighbour } from './ornaments';
import { buildTempoMap, tempoWord, type TempoEvent } from './tempo';
import { unzipSync, strFromU8 } from 'fflate';
import { pedalRanges, SCHEMA_VERSION } from './types';
import { modeForSignature } from './analysis';
import { balanceDynamics } from './loudness';
import { validatePiece, pieceConfidence } from './score-data';
import type { KeyChange, Measure, Mode, Note, Piece, Rest, ScoreMark, Staff, TimeChange } from './types';
import type { ImportMeta } from './midi-import';

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const kids = (el: Element, name: string): Element[] => Array.from(el.children).filter((c) => c.localName === name);
const kid = (el: Element, name: string): Element | undefined => kids(el, name)[0];
const txt = (el: Element | undefined | null): string => (el?.textContent ?? '').trim();
const num = (el: Element | undefined | null, d = 0): number => {
  const v = parseFloat(txt(el));
  return Number.isFinite(v) ? v : d;
};

/** Extract the score XML from a compressed .mxl container. */
export function unzipMxl(data: Uint8Array): string {
  const files = unzipSync(data);
  const container = files['META-INF/container.xml'];
  let rootPath: string | undefined;
  if (container) {
    const m = /full-path="([^"]+)"/.exec(strFromU8(container));
    if (m) rootPath = m[1];
  }
  if (!rootPath || !files[rootPath]) {
    rootPath = Object.keys(files).find((n) => /\.(xml|musicxml)$/i.test(n) && !n.startsWith('META-INF'));
  }
  if (!rootPath) throw new Error('This .mxl file does not contain a score.');
  return strFromU8(files[rootPath]);
}

export function parseMxl(data: Uint8Array, meta: ImportMeta = {}): Piece {
  return parseMusicXml(unzipMxl(data), meta);
}

const TEMPO_WORDS: [RegExp, number][] = [[/larghissimo|grave/i, 40], [/largo/i, 50], [/lento/i, 56], [/adagio/i, 66], [/andante/i, 76], [/moderato/i, 108], [/allegretto/i, 100], [/allegro/i, 120], [/vivace/i, 160], [/presto/i, 180]];
const DYN: Record<string, number> = { ppp: 0.25, pp: 0.35, p: 0.48, mp: 0.6, mf: 0.7, f: 0.82, ff: 0.92, fff: 1, sf: 0.95, sfz: 0.95, fz: 0.95 };
interface RawNote { note: Note; tieOpen: boolean }

export function parseMusicXml(xml: string, meta: ImportMeta = {}): Piece {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not valid MusicXML.');
  const root = doc.documentElement;
  if (root.localName !== 'score-partwise') {
    throw new Error('Only "score-partwise" MusicXML is supported (export again from your notation software).');
  }

  const title = txt(root.querySelector('work > work-title')) || txt(root.querySelector('movement-title')) || meta.title || 'Untitled score';
  const composer =
    txt(Array.from(root.querySelectorAll('identification > creator')).find((c) => c.getAttribute('type') === 'composer')) || meta.composer || '';

  const parts = kids(root, 'part');
  if (!parts.length) throw new Error('No parts found in this score.');

  let keyFifths = 0, mode: Mode = 'major', haveKey = false;
  let initialKey: { fifths: number; mode: Mode; modeSeen: boolean } | null = null;
  let timeSig: [number, number] = [4, 4], haveTime = false;
  let bpm = 0;

  const measures: Measure[] = [];
  const notes: Note[] = [];
  const wedges: { type: string; start: number; end: number }[] = [];
  const tempoEvents: TempoEvent[] = [];
  const marks: ScoreMark[] = [];
  const suspect: number[] = [];
  let modeSeen = false;
  let nextId = 0;
  const keyChanges: KeyChange[] = [], timeChanges: TimeChange[] = [], rests: Rest[] = [];
  const absoluteTempo: { beat: number; bpm: number; words?: string }[] = [];
  const repeatJumps: { from: number; to: number; id: string }[] = [];
  const openSlurs = new Map<string, Note[]>();
  const allSlurNotes = new Set<Note>();

  const partStaves = parts.map((p) => {
    const st = p.querySelector('attributes > staves');
    return st ? num(st, 1) : 1;
  });

  const pedalEvents: { beat: number; type: 'down' | 'up' | 'change' }[] = [];
  parts.forEach((part, pi) => {
    let divisions = 1;
    let cursor = 0; // in quarter-note beats, relative to the start of the part
    let curTime: [number, number] = [4, 4];
    let curVel = 0.7;
      let graceBuf: number[] = [];
      let wedgeOpen: { type: string; start: number } | null = null;
    const open = new Map<string, Note>();
    const mEls = kids(part, 'measure');
    let measureStartBeat = 0;

    mEls.forEach((m, mi) => {
      const mStartDiv = cursor;
      let lastStart = cursor;
      let maxCursor = cursor;
      const implicit = m.getAttribute('implicit') === 'yes';
      // how far each voice gets in this bar, straight from the file's durations. A voice belongs to the
      // part, not to a staff (cross-staff arpeggios stay in one voice); its home staff is where most of it sits.
      const voiceReach = new Map<number, number>();
      const voiceStaves = new Map<number, Map<number, number>>();
      const reach = (el: Element) => {
        const v = num(kid(el, 'voice'), 1), st = num(kid(el, 'staff'), 1);
        voiceReach.set(v, Math.max(voiceReach.get(v) ?? 0, cursor - mStartDiv));
        const c = voiceStaves.get(v) ?? voiceStaves.set(v, new Map()).get(v)!;
        c.set(st, (c.get(st) ?? 0) + 1);
      };

      for (const ch of Array.from(m.children)) {
        const tag = ch.localName;
        if (tag === 'attributes') {
          const d = kid(ch, 'divisions');
          if (d) divisions = num(d, divisions) || divisions;
          const key = kid(ch, 'key');
          if (key && pi === 0) {
            keyFifths = num(kid(key, 'fifths'), 0);
            const rawMode = txt(kid(key, 'mode'));
            mode = rawMode === 'minor' ? 'minor' : 'major';
            modeSeen = !!rawMode;
            keyChanges.push({ beat: cursor, fifths: keyFifths, mode: (rawMode || 'major') as KeyChange['mode'], confidence: rawMode ? .95 : .65 });
            // the piece's key is the FIRST signature; later ones are modulations kept in keyChanges
            if (!haveKey) initialKey = { fifths: keyFifths, mode, modeSeen };
            haveKey = true;
          }
          const time = kid(ch, 'time');
          if (time) {
            curTime = [num(kid(time, 'beats'), 4), num(kid(time, 'beat-type'), 4)];
            if (pi === 0) { timeSig = haveTime ? timeSig : curTime; timeChanges.push({ beat: cursor, signature: curTime, pickup: m.getAttribute('implicit') === 'yes' }); haveTime = true; }
          }
        } else if (tag === 'direction') {
          { const offD = num(kid(ch, 'offset'), 0) / divisions; for (const dn of Array.from(ch.querySelectorAll('dynamics > *'))) { const tg = dn.tagName.toLowerCase(); const v = DYN[tg]; if (v) curVel = v; const label = tg === 'other-dynamics' ? (dn.textContent ?? '').trim() : tg; if (label && pi === 0) marks.push({ beat: cursor + offD, kind: 'dyn', text: label }); } }
          if (true) {
            const off = num(kid(ch, 'offset'), 0) / divisions;
            for (const pd of Array.from(ch.querySelectorAll('pedal'))) {
              const ty = pd.getAttribute('type');
              if (ty === 'start') pedalEvents.push({ beat: cursor + off, type: 'down' });
              else if (ty === 'stop') pedalEvents.push({ beat: cursor + off, type: 'up' });
              else if (ty === 'change') pedalEvents.push({ beat: cursor + off, type: 'change' });
            }
          }
          if (true) {
            const off2 = num(kid(ch, 'offset'), 0) / divisions;
            for (const w of Array.from(ch.querySelectorAll('words'))) {
              const txt = (w.textContent ?? '').trim();
              if (/^ped\.?$/i.test(txt)) pedalEvents.push({ beat: cursor + off2, type: 'change' });
              else if (txt === '*' || txt === '✱') pedalEvents.push({ beat: cursor + off2, type: 'up' });
              if (txt && pi === 0 && !/^ped\.?$/i.test(txt) && txt !== '*' && txt !== '✱') marks.push({ beat: cursor + off2, kind: 'text', text: txt.replace(/\.{2,}/g, '.').replace(/\s+/g, ' ') });
              const tw = tempoWord(txt);
              if (tw && pi === 0) tempoEvents.push({ beat: cursor + off2, ...tw });
            }
          }
          if (!bpm) { const wtxt = Array.from(ch.querySelectorAll('words')).map((w) => w.textContent ?? '').join(' '); const hit = TEMPO_WORDS.find(([re]) => re.test(wtxt)); if (hit && !ch.querySelector('metronome')) bpm = hit[1]; }
          for (const wg of Array.from(ch.querySelectorAll('wedge'))) { const ty = wg.getAttribute('type'); if (ty === 'crescendo' || ty === 'diminuendo') wedgeOpen = { type: ty, start: cursor }; else if (ty === 'stop' && wedgeOpen) { wedges.push({ type: wedgeOpen.type, start: wedgeOpen.start, end: cursor }); wedgeOpen = null; } }
          const sdyn = ch.querySelector('sound[dynamics]');
          if (sdyn) { const d = parseFloat(sdyn.getAttribute('dynamics') || '0'); if (d > 0) curVel = Math.min(1, d / 127 * 1.1); }
          const snd = ch.querySelector('sound[tempo]');
          if (snd) { const value = parseFloat(snd.getAttribute('tempo') || '0'); if (value > 0) { absoluteTempo.push({ beat: cursor, bpm: value, words: Array.from(ch.querySelectorAll('words')).map((w) => txt(w)).join(' ') }); if (!bpm) bpm = value; } }
          const met = ch.querySelector('metronome');
          if (met && !bpm) {
            const unit = txt(kid(met, 'beat-unit'));
            const pm = num(kid(met, 'per-minute'), 0);
            const f = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 }[unit] ?? 1;
            const dot = kid(met, 'beat-unit-dot') ? 1.5 : 1;
            if (pm) bpm = pm * f * dot;
          }
        } else if (tag === 'backup') {
          cursor -= num(kid(ch, 'duration')) / divisions;
        } else if (tag === 'forward') {
          cursor += num(kid(ch, 'duration')) / divisions;
          maxCursor = Math.max(maxCursor, cursor);
          if (kid(ch, 'voice')) reach(ch);
        } else if (tag === 'note') {
          if (kid(ch, 'grace')) {
            const gp = kid(ch, 'pitch');
            if (gp) graceBuf.push((num(kid(gp, 'octave'), 4) + 1) * 12 + (STEP[txt(kid(gp, 'step'))] ?? 0) + num(kid(gp, 'alter'), 0));
            continue;
          }
          const dur = num(kid(ch, 'duration')) / divisions;
          if (kid(ch, 'rest')) {
            rests.push({ id: rests.length, start: cursor, dur, staff: num(kid(ch, 'staff'), 1) >= 2 ? 2 : 1, voice: pi * 10 + num(kid(ch, 'voice'), 1), measure: mi });
          }
          const isChord = !!kid(ch, 'chord');
          const startDiv = isChord ? lastStart : cursor;
          if (!isChord) lastStart = cursor;
          const pitch = kid(ch, 'pitch');
          if (pitch && !kid(ch, 'rest')) {
            const midi = (num(kid(pitch, 'octave'), 4) + 1) * 12 + (STEP[txt(kid(pitch, 'step'))] ?? 0) + num(kid(pitch, 'alter'), 0);
            const staffNum = num(kid(ch, 'staff'), 1);
            const voice = pi * 10 + num(kid(ch, 'voice'), 1);
            const staff: Staff =
              parts.length === 1
                ? (staffNum >= 2 ? 2 : 1)
                : partStaves[pi] >= 2
                  ? (staffNum >= 2 ? 2 : 1)
                  : pi < Math.ceil(parts.length / 2) ? 1 : 2;
            const ties = kids(ch, 'tie').map((t) => t.getAttribute('type'));
            const key = `${voice}:${staff}:${midi}`;
            const startBeat = startDiv;
            const durBeat = dur;
            const prev = open.get(key);
            if (ties.includes('stop') && prev && Math.abs(prev.start + prev.dur - startBeat) < 1e-3) {
              prev.dur += durBeat;
              if (!ties.includes('start')) open.delete(key);
            } else {
              const arts = Array.from(ch.querySelectorAll('articulations > *')).map((a) => a.tagName.toLowerCase());
              const nd = parseFloat(ch.getAttribute('dynamics') || '0');
              let vel = nd > 0 ? Math.min(1, nd / 90 * 0.7) : curVel;
              if (arts.includes('accent') || arts.includes('strong-accent')) vel = Math.min(1, vel * 1.25);
              const acc = txt(kid(ch, 'accidental'));
              const n: Note = { id: nextId++, midi, start: startBeat, dur: durBeat, staff, voice, measure: mi, vel, stac: arts.includes('staccato') || arts.includes('staccatissimo'), spelling: { step: txt(kid(pitch, 'step')), alter: num(kid(pitch, 'alter')), octave: num(kid(pitch, 'octave'), 4) }, accidental: acc === 'sharp' ? 'sharp' : acc === 'flat' ? 'flat' : acc === 'natural' ? 'natural' : undefined };
              const tup = kid(ch, 'time-modification');
              if (tup) n.tuplet = { actual: num(kid(tup, 'actual-notes'), 3), normal: num(kid(tup, 'normal-notes'), 2), id: ch.querySelector('tuplet')?.getAttribute('number') ?? '1' };
              const finger = txt(ch.querySelector('technical > fingering'));
              if (/^[1-5]$/.test(finger)) n.fingering = +finger;
              const clef = Array.from(m.querySelectorAll('clef')).find((c) => num(kid(c, 'number'), 1) === staffNum);
              if (clef) n.clef = txt(kid(clef, 'sign')) + txt(kid(clef, 'line'));
              if (ties.length) n.tieIds = [];
              const stacc = arts.includes('staccato'), tenu = arts.includes('tenuto');
              if (arts.includes('staccatissimo')) n.len = 0.25;
              else if (stacc && tenu) n.len = 0.75;
              else if (stacc) n.len = 0.5;
              else if (tenu || ch.querySelector('slur')) n.len = 1;
              if (arts.includes('marcato') || arts.includes('strong-accent')) n.vel = Math.min(1, (n.vel ?? 0.7) * 1.1);
              if (ch.querySelector('fermata')) n.len = 1.5;
              const art: string[] = [];
              if (arts.includes('accent')) art.push('accent');
              if (arts.includes('staccato')) art.push('stac');
              if (arts.includes('staccatissimo')) art.push('stacc2');
              if (arts.includes('tenuto')) art.push('tenuto');
              if (arts.includes('strong-accent') || arts.includes('marcato')) art.push('marcato');
              if (ch.querySelector('fermata')) art.push('fermata');
              if (art.length) n.art = art;
              if (ch.querySelector('ornaments > trill-mark')) { n.trill = true; n.upper = neighbour(midi, keyFifths, 1); }
              if (ch.querySelector('ornaments > mordent')) { n.mord = -1; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              if (ch.querySelector('ornaments > inverted-mordent')) { n.mord = 1; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              if (ch.querySelector('ornaments > inverted-turn')) { n.turn = true; n.inv = true; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              const trm = ch.querySelector('ornaments > tremolo');
              if (trm && (trm.getAttribute('type') ?? 'single') === 'single') n.trem = Math.max(1, Math.min(4, parseInt(trm.textContent || '3', 10) || 3));
              if (ch.querySelector('notations > arpeggiate')) n.arp = true;
              if (ch.querySelector('ornaments > turn')) { n.turn = true; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              if (graceBuf.length) { n.grace = graceBuf; graceBuf = []; }
              notes.push(n);
              if (ties.includes('start')) open.set(key, n);
              for (const sl of Array.from(ch.querySelectorAll('slur'))) {
                const id = sl.getAttribute('number') ?? '1';
                if (sl.getAttribute('type') === 'start') { n.slurIds = []; openSlurs.set(id, [...(openSlurs.get(id) ?? []), n]); }
                else if (sl.getAttribute('type') === 'stop') { const start = openSlurs.get(id)?.pop(); if (start) { n.slurIds = [...(n.slurIds ?? []), start.id]; start.slurIds = [...(start.slurIds ?? []), n.id]; } }
                allSlurNotes.add(n);
              }
            }
          }
          if (!isChord) {
            cursor += dur;
            maxCursor = Math.max(maxCursor, cursor);
            reach(ch);
          }
        }
      }

      const endDiv = Math.max(cursor, maxCursor);
      if (pi === 0) {
        const nominal = (curTime[0] * 4) / curTime[1];
        const contentLen = endDiv - mStartDiv;
        const length = implicit || contentLen > nominal + 1e-6 ? contentLen : Math.max(nominal, contentLen);
        if (!implicit && mi > 0 && mi < mEls.length - 1 && barRhythmWrong(new Map([...voiceReach].map(([v, end]) => {
          const home = [...(voiceStaves.get(v) ?? new Map([[1, 1]]))].sort((a, b) => b[1] - a[1])[0][0];
          return [`${home}:${v}`, end] as [string, number];
        })), nominal)) suspect.push(mi);
        measures.push({ index: mi, number: m.getAttribute('number') ?? String(mi + 1), start: measureStartBeat, length, timeSig: curTime });
        measureStartBeat += length;
      }
      // the next bar starts at this bar's END as laid out (its length), not where the notes stopped:
      // an incomplete bar (OMR error) must not pull every later note into the bar before it
      cursor = measures[mi] ? mStartDiv + measures[mi].length : endDiv;
    });
  });

  // assign measure by position (robust when parts differ slightly)
  const measureOf = (b: number) => {
    let lo = 0, hi = measures.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (measures[mid].start <= b + 1e-6) lo = mid; else hi = mid - 1;
    }
    return lo;
  };
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  notes.forEach((n, i) => { n.id = i; n.measure = measureOf(n.start); });

  // crescendo / diminuendo hairpins: ramp loudness over the notes they span
  for (const w of wedges) for (const n of notes) if (n.start >= w.start - 1e-6 && n.start < w.end && w.end > w.start) {
    const pr = (n.start - w.start) / (w.end - w.start);
    n.vel = Math.max(0.15, Math.min(1, (n.vel ?? 0.7) + (w.type === 'crescendo' ? 1 : -1) * 0.3 * pr));
  }
  if (initialKey) ({ fifths: keyFifths, mode, modeSeen } = initialKey);
  if (!modeSeen) {
    // no <mode>: trust the title, else analyse the notes (key profiles + bass of first and last bars)
    if (/minor|\bmoll\b|mineur|menor/i.test(title)) mode = 'minor';
    else if (/major|\bdur\b|majeur|mayor/i.test(title)) mode = 'major';
    else mode = modeForSignature(notes, keyFifths);
  }
  for (const w of wedges) marks.push({ beat: w.start, kind: 'wedge', end: w.end, cres: w.type === 'crescendo' });
  const tempoMap = tempoEvents.length ? buildTempoMap(tempoEvents, 4) : undefined;
  const partial: Piece = {
    id: meta.id ?? `xml-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title,
    composer,
    source: 'musicxml',
    schemaVersion: SCHEMA_VERSION,
    notes,
    measures,
    bpm: Math.round(bpm) || 100,
    keyFifths,
    mode,
    timeSig,
    musicXml: xml,
    keyChanges, timeChanges, absoluteTempo: absoluteTempo.length ? absoluteTempo : undefined,
    rests: rests.length ? rests : undefined,
    repeats: repeatJumps.length ? { jumps: repeatJumps } : undefined,
    pedals: pedalRanges(pedalEvents, measures.length ? measures[measures.length - 1].start + measures[measures.length - 1].length : 0),
    license: meta.license,
    tempoMap,
    marks: marks.length ? marks : undefined,
    suspect: suspect.length ? suspect : undefined,
  };
  // bar-level duration checks come from the file itself (above); the generic per-voice validator
  // cannot see rests or ties across barlines and flags correct bars, so its bar messages are dropped
  const validation = validatePiece(partial).filter((v) => !(v.code === 'duration' && v.noteId === undefined));
  const suspectAll = [...(partial.suspect ?? [])];
  return balanceDynamics({ ...partial, validation, confidence: pieceConfidence({ ...partial, suspect: suspectAll }), suspect: suspectAll.length ? suspectAll : undefined });
}

/**
 * Does a bar's rhythm not add up? From each voice's reach (staff:voice -> beats):
 *  - the main voice of each staff (the one reaching furthest) must all end together;
 *  - no voice may run past the main voices;
 *  - if all main voices agree but fall short of the time signature, the bar is incomplete.
 * Main voices that agree on a LONGER bar are an intentional irregular bar (cadenza), not an error.
 * Secondary voices may stop early (files use <forward> for their silent parts).
 */
export function barRhythmWrong(voiceEnd: Map<string, number>, nominal: number): boolean {
  if (!voiceEnd.size) return false;
  const eps = 1e-3;
  const main = new Map<number, number>();
  for (const [k, end] of voiceEnd) {
    const staff = Number(k.split(':')[0]);
    main.set(staff, Math.max(main.get(staff) ?? 0, end));
  }
  const ends = [...main.values()];
  const L = Math.max(...ends);
  if (ends.some((e) => Math.abs(e - L) > eps)) return true;
  if ([...voiceEnd.values()].some((e) => e > L + eps)) return true;
  return L < nominal - eps;
}

export type { RawNote };
