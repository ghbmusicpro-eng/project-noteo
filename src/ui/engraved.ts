/**
 * Engraved score view: the notation layer (core/notation.ts) exported to MusicXML and engraved by
 * Verovio (WASM, LGPL-3.0, loaded on demand as a separate module). Draws the same practice state as
 * the canvas view: region highlight, expected notes, per-note results, the hand being practised and
 * a playhead. Rendered note elements carry id="n<noteId>-<k>", which maps them back to Piece.notes.
 */
import type { Piece, Staff } from '../core/types';
import type { NoteStatus } from '../core/evaluator';
import { writtenToMusicXml, noteIdOf } from '../core/notation-musicxml';
import { STATUS_COLOR } from './staff';

type Toolkit = {
  setOptions(o: Record<string, unknown>): void;
  loadData(data: string): boolean;
  getPageCount(): number;
  renderToSVG(page: number): string;
};

let toolkitPromise: Promise<Toolkit> | null = null;
/** Loads Verovio once (about 7 MB of WASM, so only when a score is first shown). */
export function loadVerovio(): Promise<Toolkit> {
  toolkitPromise ??= (async () => {
    const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([import('verovio/wasm'), import('verovio/esm')]);
    const mod = await createVerovioModule();
    return new VerovioToolkit(mod) as unknown as Toolkit;
  })();
  toolkitPromise.catch(() => { toolkitPromise = null; });
  return toolkitPromise;
}

export interface EngravedState {
  highlight?: { startBeat: number; endBeat: number } | null;
  results?: Map<number, NoteStatus>;
  expectedNow?: Set<number>;
  hand?: Staff | 'both';
  playhead?: number | null;
}

const SVGNS = 'http://www.w3.org/2000/svg';
const STATUS = Object.keys(STATUS_COLOR) as NoteStatus[];

export class EngravedScore {
  readonly el: HTMLDivElement;
  private piece: Piece | null = null;
  private width = 0;
  private notes = new Map<number, SVGGElement[]>();
  private measures: SVGGElement[] = [];
  private bands: SVGRectElement[] = [];
  private head: SVGLineElement | null = null;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'vrv';
    if (!document.getElementById('vrv-status-css')) {
      const st = document.createElement('style');
      st.id = 'vrv-status-css';
      st.textContent = engravedCss();
      document.head.appendChild(st);
    }
  }

  /** Engraves the piece for a width in px (re-engraves only when piece or width change). */
  async render(piece: Piece, width: number): Promise<void> {
    if (piece === this.piece && Math.abs(width - this.width) < 24) return;
    const tk = await loadVerovio();
    const scale = 38;
    tk.setOptions({
      scale, pageWidth: Math.round((width * 100) / scale), pageHeight: 60000, adjustPageHeight: true,
      pageMarginLeft: 20, pageMarginRight: 20, pageMarginTop: 20, pageMarginBottom: 20,
      breaks: 'auto', header: 'none', footer: 'none', spacingSystem: 10, svgRemoveXlink: true,
    });
    if (!tk.loadData(writtenToMusicXml(piece))) throw new Error('Verovio could not read the score');
    let html = '';
    for (let p = 1; p <= tk.getPageCount(); p++) html += tk.renderToSVG(p);
    this.el.innerHTML = html;
    this.piece = piece;
    this.width = width;
    this.index();
  }

  private index(): void {
    this.notes.clear();
    for (const g of Array.from(this.el.querySelectorAll<SVGGElement>('g.note'))) {
      const id = noteIdOf(g.id);
      if (id !== undefined) (this.notes.get(id) ?? this.notes.set(id, []).get(id)!).push(g);
    }
    this.measures = Array.from(this.el.querySelectorAll<SVGGElement>('g.measure'));
    this.bands = this.measures.map((m) => {
      const r = document.createElementNS(SVGNS, 'rect');
      r.setAttribute('class', 'vrv-band');
      const b = m.getBBox();
      r.setAttribute('x', String(b.x)); r.setAttribute('y', String(b.y));
      r.setAttribute('width', String(b.width)); r.setAttribute('height', String(b.height));
      m.insertBefore(r, m.firstChild);
      return r;
    });
    this.head = null;
  }

  /** Applies the practice state (cheap: only classes and one line move). */
  update(s: EngravedState): void {
    const piece = this.piece;
    if (!piece) return;
    const hl = s.highlight;
    piece.measures.forEach((m, i) => {
      const on = !!hl && m.start < hl.endBeat - 1e-9 && m.start + m.length > hl.startBeat + 1e-9;
      this.bands[i]?.classList.toggle('on', on);
    });
    // expectedNow holds MIDI pitches: light only the notes of those pitches that are due now
    // (at the playhead while playing, else the next unplayed onset of the passage in wait mode)
    const due = new Set<number>();
    if (s.expectedNow?.size) {
      const inRegion = piece.notes.filter((n) => s.expectedNow!.has(n.midi) && (!hl || (n.start >= hl.startBeat - 1e-9 && n.start < hl.endBeat - 1e-9)));
      const ph = s.playhead;
      if (ph !== null && ph !== undefined) {
        for (const n of inRegion) if (n.start <= ph + 0.05 && n.start + n.dur > ph) due.add(n.id);
      } else {
        const open = inRegion.filter((n) => !s.results?.has(n.id));
        const first = Math.min(...open.map((n) => n.start));
        for (const n of open) if (Math.abs(n.start - first) < 1e-6) due.add(n.id);
      }
    }
    for (const n of piece.notes) {
      const els = this.notes.get(n.id);
      if (!els) continue;
      const st = s.results?.get(n.id);
      for (const g of els) {
        for (const k of STATUS) g.classList.toggle('st-' + k, st === k);
        g.classList.toggle('expect', due.has(n.id));
        g.classList.toggle('dim', s.hand !== undefined && s.hand !== 'both' && n.staff !== s.hand);
      }
    }
    this.placePlayhead(s.playhead ?? null);
  }

  private placePlayhead(beat: number | null): void {
    const piece = this.piece!;
    if (beat === null) { this.head?.remove(); this.head = null; return; }
    const i = piece.measures.findIndex((m) => beat >= m.start - 1e-9 && beat < m.start + m.length);
    const g = this.measures[i];
    if (!g) return;
    const m = piece.measures[i], b = g.getBBox();
    const x = b.x + ((beat - m.start) / m.length) * b.width;
    if (!this.head || this.head.parentNode !== g) {
      this.head?.remove();
      this.head = document.createElementNS(SVGNS, 'line');
      this.head.setAttribute('class', 'vrv-head');
      g.appendChild(this.head);
    }
    this.head.setAttribute('x1', String(x)); this.head.setAttribute('x2', String(x));
    this.head.setAttribute('y1', String(b.y)); this.head.setAttribute('y2', String(b.y + b.height));
  }

  /** Index of the bar under a click, or -1. */
  measureAt(target: EventTarget | null): number {
    const g = (target as Element | null)?.closest?.('g.measure');
    return g ? this.measures.indexOf(g as SVGGElement) : -1;
  }

  /** Top of a bar's system relative to the view, in px (for scrolling to the practised passage). */
  measureTop(index: number): number | null {
    const g = this.measures[index];
    if (!g) return null;
    const system = g.closest('g.system') ?? g;
    return system.getBoundingClientRect().top - this.el.getBoundingClientRect().top;
  }
}

/** Colours shared with the canvas view, as CSS. */
export const engravedCss = (): string =>
  STATUS.map((k) => `.vrv g.note.st-${k}, .vrv g.note.st-${k} *{fill:${STATUS_COLOR[k]};stroke:${STATUS_COLOR[k]}}`).join('');
