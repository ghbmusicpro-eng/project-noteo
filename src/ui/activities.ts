import { h, clear } from './dom';
import { t, getLang } from '../i18n/strings';
import type { Inputs } from '../io/inputs';
import { playNote, playSequence } from '../io/audio';
import { PianoView } from './keyboard';
import { RunnerGame } from '../core/runner';
import { makeQuestion, type GameKind, type Question } from '../core/theory';
import { gradeDictation, gradePerformance, phraseToPiece, quantizePhrase, type GridEvent } from '../core/training';
import { renderStaff } from './staff';
import { transcribeMonophonic } from '../core/transcribe';
import { parseMidi } from '../core/midi-import';

export interface ActivityHost { inputs: Inputs; award: (xp: number) => void; toast: (msg: string, kind?: 'info' | 'good' | 'bad', ms?: number) => void }
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const title = (id: string) => ({ en: { trainer: 'Notation trainer', runner: 'Chord jump', intervals: 'Interval trainer', chords: 'Chord builder', keys: 'Key signatures', scales: 'Scales & modes', reading: 'Note-reading sprint', rhythm: 'Rhythm tap', progressions: 'Chord progressions', ear: 'Ear training' }, fr: { trainer: 'Lecture et dictée', runner: 'Saut d’accords', intervals: 'Intervalles', chords: 'Construire des accords', keys: 'Armures', scales: 'Gammes et modes', reading: 'Lecture de notes', rhythm: 'Rythme', progressions: 'Progressions d’accords', ear: 'Oreille musicale' }, es: { trainer: 'Lectura y dictado', runner: 'Salto de acordes', intervals: 'Intervalos', chords: 'Construir acordes', keys: 'Armaduras', scales: 'Escalas y modos', reading: 'Lectura de notas', rhythm: 'Ritmo', progressions: 'Progresiones', ear: 'Oído musical' } }[getLang()] as Record<string, string>)[id];
const explain = (q: Question) => q.explanation[getLang()];

export function activityHub(host: ActivityHost, back: () => void): HTMLElement {
  const kinds: (GameKind | 'trainer' | 'runner')[] = ['trainer', 'runner', 'intervals', 'chords', 'keys', 'scales', 'reading', 'rhythm', 'progressions', 'ear'];
  return h('div', { class: 'page' }, h('div', { class: 'row between' }, h('h2', {}, '♪ ' + ({ en: 'Learn through play', fr: 'Apprendre en jouant', es: 'Aprender jugando' }[getLang()])), h('button', { class: 'ghost', onclick: back }, '← ' + t('common.back'))),
    h('p', { class: 'dim' }, ({ en: 'MIDI, acoustic piano or on-screen keys. Each answer includes a theory explanation.', fr: 'MIDI, piano acoustique ou touches à l’écran. Chaque réponse est expliquée.', es: 'MIDI, piano acústico o teclas en pantalla. Cada respuesta incluye una explicación.' }[getLang()])),
    h('div', { class: 'cards' }, ...kinds.map((kind) => h('div', { class: 'card piece' }, h('div', { class: 'ptitle' }, title(kind)), h('small', {}, kind === 'runner' ? '♪ → ↑' : kind === 'trainer' ? '♫ ↔ 𝅗𝅅' : '1–3 min · XP'), h('button', { class: 'primary', onclick: () => {
      const box = h('div', {}); const parent = box.parentElement;
      const content = kind === 'runner' ? runner(host, back) : kind === 'trainer' ? trainer(host, back) : theoryGame(host, kind, back);
      const root = document.querySelector('main'); if (root) { clear(root); root.append(content); }
      void parent;
    } }, '▶')))));
}

export function theoryGame(host: ActivityHost, kind: GameKind, back: () => void): HTMLElement {
  let level = 1, score = 0, count = 0, q = makeQuestion(kind, level);
  const prompt = h('h3', { class: 'gameprompt' }), feedback = h('p', { class: 'msg' }), stats = h('span', { class: 'chip' }), answers = h('div', { class: 'grid2' });
  const next = () => { q = makeQuestion(kind, level); draw(); };
  const draw = () => {
    prompt.textContent = q.prompt; feedback.textContent = ''; stats.textContent = `${score}/${count} · ${level}`;
    clear(answers);
    for (const c of q.choices) answers.append(h('button', { class: 'choice', onclick: () => {
      const ok = c === q.answer; count++; if (ok) { score++; level = Math.min(6, level + 1); host.award(5); feedback.className = 'msg good'; } else { level = Math.max(1, level - 1); feedback.className = 'msg bad'; }
      feedback.textContent = (ok ? '✓ ' : '✕ ' + q.answer + ' — ') + explain(q);
      stats.textContent = `${score}/${count} · ${level}`;
    } }, c));
    answers.append(h('button', { class: 'ghost', onclick: () => { for (const [i, m] of q.notes.entries()) playNote(m, i * .45, .55); } }, '🔊'));
  };
  draw();
  const body = h('div', { class: 'page narrow' }, h('div', { class: 'row between' }, h('h2', {}, title(kind)), stats), prompt, answers, feedback, h('div', { class: 'row' }, h('button', { class: 'primary', onclick: next }, '→'), h('button', { class: 'ghost', onclick: back }, t('common.back'))));
  const off = host.inputs.on((m) => { if (!['chords', 'scales', 'reading'].includes(kind)) return; const correct = q.notes.some((n) => n === m) || q.answer.startsWith(NAMES[m % 12]); feedback.textContent = (correct ? '✓ ' : '✕ ') + explain(q); feedback.className = 'msg ' + (correct ? 'good' : 'bad'); if (correct) { host.award(5); score++; } count++; stats.textContent = `${score}/${count} · ${level}`; });
  body.addEventListener('DOMNodeRemoved', (e) => { if (e.target === body) off(); });
  return body;
}

export function runner(host: ActivityHost, back: () => void): HTMLElement {
  const chords = [[60, 64, 67], [57, 60, 64], [62, 65, 69], [55, 59, 62], [60, 64, 67, 70], [65, 68, 72], [57, 60, 64], [60, 64, 67]].map((chord, i) => ({ chord, label: ['C', 'Am', 'Dm', 'G', 'C7', 'F', 'Am', 'C'][i] }));
  const game = new RunnerGame(chords), canvas = h('canvas', { class: 'runner', width: 1000, height: 380 }), info = h('span', { class: 'chip' }), result = h('p', { class: 'msg' });
  const keyboard = h('div', {});
  const body = h('div', { class: 'page wide' }, h('div', { class: 'row between' }, h('h2', {}, title('runner')), info), h('p', { class: 'dim' }, ({ en: 'Play the chord before the obstacle. Any octave and inversion; notes within 180 ms count together.', fr: 'Joue l’accord avant l’obstacle. Toute octave et inversion ; les notes à moins de 180 ms sont groupées.', es: 'Toca el acorde antes del obstáculo. Cualquier octava e inversión; notas dentro de 180 ms cuentan juntas.' }[getLang()])), canvas, result, keyboard,
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => game.togglePause() }, '⏸ / ▶'), h('button', { class: 'ghost', onclick: back }, t('common.back'))));
  const piano = new PianoView(keyboard, 48, 84, (m) => host.inputs.emit(m), 36, (m) => host.inputs.release(m));
  const on = host.inputs.on((m, time) => { piano.press(m); game.press(m, time - started); });
  const off = host.inputs.onOff((m) => { piano.release(m); game.release(m); });
  let raf = 0; const started = performance.now(); const ctx = canvas.getContext('2d')!;
  const draw = () => {
    if (!body.isConnected) { cancelAnimationFrame(raf); on(); off(); return; }
    raf = requestAnimationFrame(draw);
    const time = performance.now() - started, state = game.update(time), speed = game.speed();
    info.textContent = `♥ ${game.lives} · ${game.score} · ×${game.combo}`;
    ctx.clearRect(0, 0, 1000, 380); const grad = ctx.createLinearGradient(0, 0, 0, 380); grad.addColorStop(0, '#35206d'); grad.addColorStop(1, '#8751b7'); ctx.fillStyle = grad; ctx.fillRect(0, 0, 1000, 380);
    ctx.fillStyle = '#d8b9ff'; for (let i = 0; i < 20; i++) ctx.fillRect((i * 79 - time * .04 * speed) % 1100, 50 + i % 5 * 35, 3, 3);
    ctx.fillStyle = '#442259'; ctx.fillRect(0, 315, 1000, 65); ctx.strokeStyle = '#b080d4'; ctx.beginPath(); ctx.moveTo(0, 315); ctx.lineTo(1000, 315); ctx.stroke();
    const jumping = game.obstacles.some((o) => o.cleared && Math.abs(o.atMs - time) < 650); const y = jumping ? 220 : 282;
    ctx.font = '54px sans-serif'; ctx.fillText('🐸', 120, y); ctx.font = '18px "Baloo 2"';
    for (const o of game.obstacles) {
      const x = 160 + (o.atMs - time) * .25 * speed;
      if (x < -80 || x > 1050) continue;
      ctx.fillStyle = o.hit ? '#e5484d' : o.cleared ? '#2fbf71' : '#c77dff'; ctx.fillRect(x, 260, 38, 55);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(o.label, x + 19, 245);
    }
    if (state !== 'running' || game.paused) {
      result.textContent = game.paused ? '⏸' : `${state === 'finished' ? '✓' : '✕'} ${game.score} — ${game.missed().map((o) => o.label).join(', ') || 'Clean run!'}`;
      if (state !== 'running') { host.award(Math.round(game.score / 50)); cancelAnimationFrame(raf); on(); off(); }
    }
  };
  draw();
  return body;
}

function eventEditor(events: GridEvent[], onChange: () => void): HTMLElement {
  const list = h('div', { class: 'eventgrid' });
  const redraw = () => { clear(list); events.forEach((e, i) => list.append(h('div', { class: 'row eventrow' },
    h('label', {}, 'MIDI', h('input', { type: 'number', min: 21, max: 108, value: e.midi ?? 60, onchange: (ev: Event) => { e.midi = +(ev.target as HTMLInputElement).value; onChange(); } })),
    h('label', {}, 'Onset', h('input', { type: 'number', min: 0, step: .083333, value: e.start, onchange: (ev: Event) => { e.start = +(ev.target as HTMLInputElement).value; onChange(); } })),
    h('select', { onchange: (ev: Event) => { e.duration = +(ev.target as HTMLSelectElement).value; onChange(); } }, ...[4, 3, 2, 1.5, 1, .75, .5, 1 / 3, .25, 1 / 6].map((d) => h('option', { value: d, selected: d === e.duration }, String(d)))),
    h('button', { class: 'ghost', onclick: () => { events.splice(i, 1); redraw(); onChange(); } }, '✕')))); };
  redraw();
  return h('div', {}, list, h('button', { class: 'ghost', onclick: () => { events.push({ start: Math.max(0, ...events.map((e) => e.start + e.duration)), duration: 1, midi: 60 }); redraw(); onChange(); } }, '＋ note / rest'));
}

export function trainer(host: ActivityHost, back: () => void): HTMLElement {
  let direction: 'dictation' | 'reading' | 'import' = 'dictation', events: GridEvent[] = [], answer: GridEvent[] = [], played: { midi?: number; timeMs: number }[] = [], recording = false, t0 = 0, tolerance = 180;
  const work = h('div', {}), feedback = h('p', { class: 'msg' }), score = h('div', { class: 'scores' });
  const staff = (evs: GridEvent[]) => { const canvas = h('canvas', { class: 'staff trainerstaff' }); requestAnimationFrame(() => renderStaff(canvas, phraseToPiece(evs), { width: 800, sp: 10, viewH: 280, showNames: true })); return h('div', { class: 'staffwrap trainerpaper' }, canvas); };
  const generate = () => { const base = [60, 62, 64, 65, 67, 65, 64, 62]; events = base.map((midi, i) => ({ start: i * .5, duration: i % 3 === 0 ? 1 : .5, midi })); answer = events.map((e) => ({ ...e, start: 0 })); };
  const draw = () => {
    clear(work); clear(score); feedback.textContent = '';
    if (!events.length) generate();
    if (direction === 'dictation') {
      work.append(h('p', {}, '🔊 → 𝅗𝅅 Listen, then write each onset, pitch and duration.'), h('button', { class: 'primary', onclick: () => playSequence(phraseToPiece(events).notes, 100) }, '▶ Replay'), eventEditor(answer, () => {}),
        h('button', { class: 'primary', onclick: () => { const r = gradeDictation(events, answer); feedback.textContent = r.correct ? '✓ Exact dictation' : `${r.differences.length} difference(s): ` + r.differences.map((d) => `#${d.index + 1} ${d.kind}`).join(', '); work.append(h('details', { open: true }, h('summary', {}, 'Correct answer'), staff(events))); if (r.correct) host.award(20); } }, 'Check'));
    } else if (direction === 'reading') {
      work.append(staff(events), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { played = []; recording = true; t0 = performance.now(); feedback.textContent = 'Listening — play the displayed phrase…'; } }, '● Start'), h('button', { class: 'ghost', onclick: () => { recording = false; const r = gradePerformance(events, played, 100, tolerance); score.append(h('b', {}, `Pitch ${Math.round(r.pitch * 100)}%`), h('b', {}, `Timing ${Math.round(r.timing * 100)}%`)); feedback.textContent = r.results.map((x, i) => `#${i + 1}: ${x.status}${x.deltaMs === undefined ? '' : ' ' + Math.round(x.deltaMs) + 'ms'}`).join(' · '); host.award(Math.round(r.pitch * 10 + r.timing * 10)); } }, '■ Grade'), h('label', {}, 'Tolerance ms', h('input', { type: 'number', min: 40, max: 500, value: tolerance, onchange: (e: Event) => { tolerance = +((e.target as HTMLInputElement).value); } })), h('button', { class: 'ghost', onclick: () => playSequence(phraseToPiece(events).notes, 100) }, '🔊')));
    } else {
      const file = h('input', { type: 'file', accept: '.mid,.midi,.wav,.mp3,.ogg', onchange: async () => {
        const f = file.files?.[0]; if (!f) return;
        try {
          if (/\.midi?$/i.test(f.name)) { const p = parseMidi(new Uint8Array(await f.arrayBuffer())); events = quantizePhrase(p.notes.map((n) => ({ midi: n.midi, start: n.start / p.bpm * 60, duration: n.dur / p.bpm * 60 })), p.bpm / 60); }
          else { const buf = await new AudioContext().decodeAudioData(await f.arrayBuffer()); events = transcribeMonophonic(buf.getChannelData(0), buf.sampleRate); }
          answer = events.map((e) => ({ ...e })); clear(work); work.append(staff(events), eventEditor(events, () => {}), h('button', { class: 'primary', onclick: () => playSequence(phraseToPiece(events).notes, 100) }, '▶ Hear transcription'));
        } catch (e) { feedback.textContent = String(e); }
      } });
      work.append(h('p', {}, 'Import a monophonic audio phrase or MIDI. Correct the transcription before playing it.'), file);
    }
  };
  generate();
  const on = host.inputs.on((m) => { if (recording && direction === 'reading') played.push({ midi: m, timeMs: performance.now() - t0 }); });
  const body = h('div', { class: 'page wide' }, h('div', { class: 'row between' }, h('h2', {}, title('trainer')), h('button', { class: 'ghost', onclick: back }, t('common.back'))), h('div', { class: 'row' }, ...(['dictation', 'reading', 'import'] as const).map((d) => h('button', { class: 'pill' + (direction === d ? ' on' : ''), onclick: () => { direction = d; draw(); } }, d))), work, score, feedback);
  body.addEventListener('DOMNodeRemoved', (e) => { if (e.target === body) on(); });
  draw();
  return body;
}
