import { describe, it, expect } from 'vitest';
import { parseMidi } from '../src/core/midi-import';
import { readFileSync, existsSync } from 'node:fs';

const PATH = 'C:/Users/ghbmu/Downloads/Moonlight-Sonate-Opus-27-(3rd-Movement).mid';

describe('real MIDI import (skipped if the local file is absent)', () => {
  it.skipIf(!existsSync(PATH))('parses the supplied Moonlight MIDI into notes, measures, tempo', () => {
    const data = readFileSync(PATH);
    const piece = parseMidi(new Uint8Array(data), { title: 'moonlight-mid' });
    console.log('notes:', piece.notes.length, 'measures:', piece.measures.length, 'bpm:', piece.bpm, 'timeSig:', piece.timeSig, 'keyFifths:', piece.keyFifths);
    const durs = piece.notes.map((n) => n.dur);
    console.log('dur min/max:', Math.min(...durs).toFixed(3), Math.max(...durs).toFixed(3));
    expect(piece.notes.length).toBeGreaterThan(100);
    expect(piece.measures.length).toBeGreaterThan(10);
    expect(piece.bpm).toBeGreaterThan(60);
  });
});
