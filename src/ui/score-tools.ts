import { h } from './dom';
import { t } from '../i18n/strings';
import type { Note, Piece } from '../core/types';
import { applyCorrection, pieceConfidence, validatePiece } from '../core/score-data';
import { downloadScore } from '../core/export';
import { renderStaff } from './staff';
import { renderPdfPage } from '../io/pdf';

export function scoreTools(p: Piece, onSave: (p: Piece) => void, pdf?: Uint8Array): HTMLElement {
  const tools = h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: () => editMeasure(p, 0, onSave, pdf) }, '✎ ' + ({ en: 'Correct a bar', fr: 'Corriger une mesure', es: 'Corregir compás' }[document.documentElement.lang || 'en'] ?? 'Correct a bar')),
    ...(['json', 'musicxml', 'mid'] as const).map((f) => h('button', { class: 'ghost', onclick: () => downloadScore(p, f) }, '↓ ' + f.toUpperCase())),
    h('span', { class: 'chip', title: 'Proportion of bars without automatic validation warnings' }, `${Math.round(pieceConfidence(p) * 100)}% ${p.validation?.length ? '⚠' : '✓'}`));
  return tools;
}

/** Two clicks from a piece: choose a doubtful bar, edit its notes, then Save. */
export function editMeasure(p: Piece, initial: number, onSave: (p: Piece) => void, pdf?: Uint8Array): void {
  let index = Math.max(0, Math.min(p.measures.length - 1, initial));
  let notes: Note[] = [];
  const source = h('canvas', { class: 'sourcecrop' }), score = h('canvas', { class: 'staff editorstaff' }), list = h('div', { class: 'eventgrid' }), warning = h('p', { class: 'err' });
  const select = h('select', {}, ...p.measures.map((m) => h('option', { value: m.index, selected: m.index === initial }, `${t('lbl.bar')} ${m.number}${p.suspect?.includes(m.index) ? ' ⚠' : ''}`)));
  const single = (piece: Piece) => {
    const measure = piece.measures[index];
    return { ...piece, measures: [{ ...measure, start: 0 }], notes: piece.notes.filter((n) => n.measure === index).map((n) => ({ ...n, start: n.start - measure.start, measure: 0 })), marks: [], pedals: [] };
  };
  const redraw = () => {
    notes = p.notes.filter((n) => n.measure === index).map((n) => ({ ...n }));
    while (list.firstChild) list.firstChild.remove();
    notes.forEach((n, i) => list.append(h('div', { class: 'row eventrow' },
      h('label', {}, 'MIDI', h('input', { type: 'number', min: 21, max: 108, value: n.midi, onchange: (e: Event) => { n.midi = Math.max(21, Math.min(108, +((e.target as HTMLInputElement).value))); } })),
      h('label', {}, 'Onset', h('input', { type: 'number', step: .083333, min: p.measures[index].start, value: n.start, onchange: (e: Event) => { n.start = +((e.target as HTMLInputElement).value); } })),
      h('label', {}, 'Beats', h('input', { type: 'number', step: .083333, min: .083333, value: n.dur, onchange: (e: Event) => { n.dur = +((e.target as HTMLInputElement).value); } })),
      h('label', {}, 'Voice', h('input', { type: 'number', min: 1, value: n.voice, onchange: (e: Event) => { n.voice = +((e.target as HTMLInputElement).value); } })),
      h('button', { class: 'ghost', onclick: () => { notes.splice(i, 1); notes = [...notes]; } }, '✕'))));
    const one = { ...single(p), notes: notes.map((n) => ({ ...n, start: n.start - p.measures[index].start, measure: 0 })) };
    renderStaff(score, one, { width: 680, sp: 12, viewH: 330 });
    warning.textContent = validatePiece({ ...p, notes: p.notes.filter((n) => n.measure !== index).concat(notes) }).filter((v) => v.measure === index).map((v) => v.message).join(' · ');
    if (pdf) void renderPdfPage(pdf, p.measureSources?.[index]?.page ?? Math.min(1 + Math.floor(index / 12), 999), source).catch((e) => { warning.textContent = String(e); });
  };
  select.addEventListener('change', redraw);
  const close = () => box.remove();
  const box = h('div', { class: 'editorback' }, h('div', { class: 'editdialog' }, h('div', { class: 'row between' }, h('h2', {}, '✎ ' + p.title), h('button', { class: 'ghost', onclick: close }, '✕')),
    h('div', { class: 'row' }, select, h('button', { class: 'ghost', onclick: () => { const m = p.measures[index]; notes.push({ id: -1, midi: 60, start: m.start, dur: 1, staff: 1, voice: 1, measure: index }); while (list.firstChild) list.firstChild.remove(); redraw(); } }, '＋ Note')),
    h('div', { class: 'editorcompare' }, h('div', {}, h('h3', {}, 'PDF source'), pdf ? source : h('p', { class: 'dim' }, 'Original PDF available during the import session only; export JSON to preserve the piece data.')), h('div', { class: 'staffwrap' }, h('h3', {}, 'Recognised bar'), score)),
    warning, list,
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => {
      if (!notes.length) { warning.textContent = 'Use a rest instead of deleting every note; empty bars need an explicit rest.'; return; }
      onSave(applyCorrection(p, index, notes)); close();
    } }, '✓ ' + t('common.save')), h('button', { class: 'ghost', onclick: close }, t('common.close')))));
  document.body.append(box); redraw();
}
