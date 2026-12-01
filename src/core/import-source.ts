/**
 * One place that turns an original file into a Piece, so imports and later rebuilds use exactly the
 * same steps (parse, join recognised PDF pages, repair recognised rhythms).
 */
import { parseMidi } from './midi-import';
import { parseMusicXml, parseMxl } from './musicxml-import';
import { joinOmrParts } from './omr-join';
import { repairRhythm } from './rhythm-repair';
import type { Piece } from './types';

export type PieceSource =
  | { kind: 'midi' | 'mxl' | 'xml'; name: string; data: Uint8Array }
  | { kind: 'pdf'; name: string; parts: { sheets: [number, number]; name: string; data: Uint8Array }[]; skipped: number[] };

export interface BuildResult { piece: Piece; repaired: number[] }

const parseScore = (name: string, data: Uint8Array, title: string) =>
  /\.mxl$/i.test(name) ? parseMxl(data, { title }) : parseMusicXml(new TextDecoder().decode(data), { title });

export function buildPiece(src: PieceSource, title: string): BuildResult {
  if (src.kind !== 'pdf') {
    if (src.kind === 'midi') return { piece: parseMidi(src.data, { title }), repaired: [] };
    if (src.kind === 'mxl') return { piece: parseMxl(src.data, { title }), repaired: [] };
    return { piece: parseMusicXml(new TextDecoder().decode(src.data), { title }), repaired: [] };
  }
  const parts = src.parts.map((p) => ({ sheets: p.sheets, piece: parseScore(p.name, p.data, title) }));
  const joined = parts.length === 1 && !src.skipped.length ? parts[0].piece : joinOmrParts(parts, src.skipped);
  return repairRhythm(joined);
}

/** File extension -> source kind (undefined for formats that are not scores). */
export function kindOf(name: string): 'midi' | 'mxl' | 'xml' | undefined {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'mid' || ext === 'midi') return 'midi';
  if (ext === 'mxl') return 'mxl';
  if (ext === 'xml' || ext === 'musicxml') return 'xml';
  return undefined;
}
