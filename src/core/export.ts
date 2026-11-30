import type { Note, Piece } from './types';

const STEP = ['C', 'C', 'D', 'E', 'E', 'F', 'F', 'G', 'A', 'A', 'B', 'B'];
const ALTER = [0, 1, 0, -1, 0, 0, 1, 0, -1, 0, -1, 0];
const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));
export function exportMusicXml(p: Piece): string {
  const divisions = 12;
  const bars = p.measures.map((m) => {
    const ns = p.notes.filter((n) => n.measure === m.index).sort((a, b) => a.start - b.start || a.voice - b.voice || a.midi - b.midi);
    const voices = [...new Set(ns.map((n) => n.voice))];
    let body = `<attributes><divisions>${divisions}</divisions><key><fifths>${p.keyFifths}</fifths><mode>${p.mode}</mode></key><time><beats>${m.timeSig[0]}</beats><beat-type>${m.timeSig[1]}</beat-type></time></attributes>`;
    for (let vi = 0; vi < voices.length; vi++) {
      const v = voices[vi];
      if (vi) body += `<backup><duration>${Math.round(m.length * divisions)}</duration></backup>`;
      let cursor = 0;
      const vn = ns.filter((n) => n.voice === v), grouped = new Map<number, Note[]>();
      for (const n of vn) { const k = Math.round(n.start * 1000); grouped.set(k, [...(grouped.get(k) ?? []), n]); }
      for (const group of grouped.values()) {
        const start = group[0].start - m.start;
        if (start > cursor) body += `<forward><duration>${Math.round((start - cursor) * divisions)}</duration></forward>`;
        group.forEach((n, i) => {
          const step = n.spelling?.step ?? STEP[n.midi % 12], alter = n.spelling?.alter ?? ALTER[n.midi % 12];
          body += `<note>${i ? '<chord/>' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${n.spelling?.octave ?? Math.floor(n.midi / 12) - 1}</octave></pitch><duration>${Math.round(n.dur * divisions)}</duration><voice>${v}</voice><staff>${n.staff}</staff>${n.art?.map((a) => `<notations><articulations><${a === 'stac' ? 'staccato' : a}/></articulations></notations>`).join('') ?? ''}</note>`;
        });
        cursor = start + group[0].dur;
      }
      if (cursor < m.length) body += `<forward><duration>${Math.round((m.length - cursor) * divisions)}</duration></forward>`;
    }
    return `<measure number="${esc(m.number)}">${body}</measure>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd"><score-partwise version="4.0"><work><work-title>${esc(p.title)}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('')}</part></score-part>`;
}

export function exportMidi(p: Piece): Uint8Array {
  const ppq = 480, raw: number[] = [], text = (s: string) => Array.from(new TextEncoder().encode(s));
  const vlq = (x: number) => { const a = [x & 127]; while (x >>= 7) a.unshift((x & 127) | 128); return a; };
  raw.push(0, 255, 81, 3, ...vlq(Math.round(60000000 / p.bpm)).slice(-3).map((x) => x & 127));
  const events: { tick: number; data: number[]; order: number }[] = [];
  for (const n of p.notes) {
    events.push({ tick: Math.round(n.start * ppq), data: [144, n.midi, Math.round((n.vel ?? .7) * 127)], order: 1 });
    events.push({ tick: Math.round((n.start + n.dur * (n.len ?? 1)) * ppq), data: [128, n.midi, 0], order: 0 });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  let last = 0;
  for (const e of events) { raw.push(...vlq(e.tick - last), ...e.data); last = e.tick; }
  raw.push(0, 255, 47, 0);
  const u32 = (n: number) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
  return new Uint8Array([...text('MThd'), ...u32(6), 0, 0, 0, 1, ppq >> 8, ppq & 255, ...text('MTrk'), ...u32(raw.length), ...raw]);
}

export function downloadScore(p: Piece, format: 'json' | 'musicxml' | 'mid'): void {
  const data = format === 'json' ? new TextEncoder().encode(JSON.stringify(p, null, 2)) : format === 'musicxml' ? new TextEncoder().encode(exportMusicXml(p)) : exportMidi(p);
  const blob = new Blob([data as BlobPart], { type: format === 'mid' ? 'audio/midi' : 'application/' + format });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = p.title.replace(/[^\w-]+/g, '_') + '.' + format; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
