/**
 * "Piano Tiles" screen, shared by the exercises and the game of the same name: notes slide on a staff and
 * each one is played as it crosses the orange line. Pitches are written as in a printed score: the right
 * line or space, ledger lines above and below, accidentals, treble and bass clefs (Bravura glyphs).
 */
import './tiles.css';
import { h } from './dom';
import type { Inputs } from '../io/inputs';
import { PianoView } from './keyboard';
import { getLang } from '../i18n/strings';
import { spellPitch, diatonicIndex, type Spelling } from '../core/notation';

const TEXT = {
  en: { names: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], back: 'Back', ready: 'Ready to play?', how: 'The notes slide along the staff. When a note crosses the orange line, play the right key.', easy: 'It starts slowly.', play: 'Play', again: 'Play again', next: 'Continue', won: 'Well done!', lost: 'Not this time…', score: 'Score', time: 'Time', pause: 'Pause', resume: 'Resume', slow: 'Slow down', normal: 'Normal speed', lives: 'Lives' },
  fr: { names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], back: 'Retour', ready: 'Prêt à jouer ?', how: 'Les notes glissent sur la portée. Quand une note croise la ligne orange, joue la bonne touche.', easy: 'Ça commence doucement.', play: 'Jouer', again: 'Rejouer', next: 'Continuer', won: 'Bravo !', lost: 'Pas cette fois…', score: 'Score', time: 'Temps', pause: 'Pause', resume: 'Reprendre', slow: 'Ralentir le tempo', normal: 'Vitesse normale', lives: 'Vies' },
  es: { names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], back: 'Volver', ready: '¿Listo para tocar?', how: 'Las notas se deslizan por el pentagrama. Cuando una nota cruza la línea naranja, toca la tecla correcta.', easy: 'Empieza despacio.', play: 'Tocar', again: 'Repetir', next: 'Continuar', won: '¡Muy bien!', lost: 'Esta vez no…', score: 'Puntos', time: 'Tiempo', pause: 'Pausa', resume: 'Seguir', slow: 'Bajar el tempo', normal: 'Velocidad normal', lives: 'Vidas' },
};
const text = () => TEXT[(getLang() as keyof typeof TEXT) in TEXT ? (getLang() as keyof typeof TEXT) : 'en'];
const LETTERS = 'CDEFGAB';
/** Name of a written note in the app's language: "Do", "Fa♯", "Si♭". */
export const writtenName = (s: Spelling): string => text().names[LETTERS.indexOf(s.step)] + (s.alter > 0 ? '♯'.repeat(s.alter) : '♭'.repeat(-s.alter));

export type Clef = 'treble' | 'bass';
/** Staff positions count half-spaces from the bottom line (0), so the top line is 8. Bottom line: E4 (treble), G2 (bass). */
export const staffPosition = (s: Spelling, clef: Clef): number => diatonicIndex(s) - (clef === 'treble' ? 30 : 18);
/** Ledger lines needed by a note at this position: -2, -4… below the staff, 10, 12… above it. */
export function ledgerLines(pos: number): number[] {
  const out: number[] = [];
  for (let p = -2; p >= pos; p -= 2) out.push(p);
  for (let p = 10; p <= pos; p += 2) out.push(p);
  return out;
}
/** One staff when it is enough, otherwise both, with middle C and above on the treble staff. */
export function clefsFor(steps: number[][]): Clef[] {
  const all = steps.flat(), low = Math.min(...all), high = Math.max(...all);
  if (low >= 57) return ['treble'];
  if (high <= 60) return ['bass'];
  return ['treble', 'bass'];
}

export interface TilesOpts {
  /** What to play, one step after the other; several notes in a step are played together. */
  steps: number[][];
  /** Key used to spell the notes: number of sharps (positive) or flats (negative). */
  fifths?: number;
  label?: string;
  inputs: Inputs;
  /** Plays the steps again and again until this many seconds have passed. Without it, the round ends with the last step. */
  loopSeconds?: number;
  onBack: () => void;
  onEnd?: (won: boolean) => void;
  onNext?: () => void;
}
interface Falling { midi: number; pos: number; clef: Clef; name: string; alter: number; x: number; hitAt: number; missed: boolean }

const HEARTS = 5, WINDOW_PX = 76, START_BPM = 80;
const HEAD = String.fromCodePoint(0xe0a4), CLEF = { treble: String.fromCodePoint(0xe050), bass: String.fromCodePoint(0xe062) };
const SIGN: Record<number, string> = { 1: String.fromCodePoint(0xe262), [-1]: String.fromCodePoint(0xe260), 2: String.fromCodePoint(0xe263), [-2]: String.fromCodePoint(0xe264) };

export function tilesGame(o: TilesOpts): { el: HTMLElement; stop: () => void } {
  const L = text(), clefs = clefsFor(o.steps), all = o.steps.flat();
  const icon = (n: string, w: number) => h('img', { src: `./noteo/${n}.svg`, alt: '', width: w, height: w }) as HTMLImageElement;
  const written = o.steps.map((step, i) => step.map((midi) => {
    const before = o.steps[i - 1]?.[0] ?? midi, s = spellPitch(midi, o.fifths ?? 0, 'major', Math.sign(midi - before));
    const clef: Clef = clefs.length === 1 ? clefs[0] : midi >= 60 ? 'treble' : 'bass';
    return { midi, clef, pos: staffPosition(s, clef), name: writtenName(s), alter: s.alter };
  }));

  let notes: Falling[] = [];
  let next = 0, score = 0, hearts = HEARTS, elapsed = 0, wait = 0, last = 0, raf = 0;
  let running = false, paused = false, slow = false;

  // ---- top bar
  const pauseIcon = icon('i-pause', 27), bpm = h('b', {}, String(START_BPM));
  const tempo = h('button', { class: 'tl-tempo', title: L.slow, 'aria-label': L.slow, 'aria-pressed': 'false', onclick: () => {
    slow = !slow; tempo.classList.toggle('slow', slow); tempo.setAttribute('aria-pressed', String(slow));
    tempo.title = slow ? L.normal : L.slow; showBar();
  } }, icon('i-metro', 18), bpm);
  const pauseBtn = h('button', { class: 'tl-pause', 'aria-label': L.pause, onclick: () => {
    if (!running) return;
    paused = !paused; last = 0;
    pauseIcon.src = `./noteo/${paused ? 'i-play' : 'i-pause'}.svg`;
    pauseBtn.setAttribute('aria-label', paused ? L.resume : L.pause);
  } }, pauseIcon);
  const heartRow = h('span', { class: 'tl-hearts', role: 'img' }), timeEl = h('span', { class: 'tl-time' }, '0:00');
  const scoreEl = h('span', { class: 'tl-score', 'aria-label': L.score }, '0');
  const clock = () => `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  const pace = () => (START_BPM + Math.min(50, elapsed * 0.7)) * (slow ? 0.6 : 1);
  const showBar = () => {
    heartRow.replaceChildren(...Array.from({ length: HEARTS }, (_, i) => h('span', { class: i < hearts ? 'on' : '' }, '♥')));
    heartRow.setAttribute('aria-label', `${L.lives} ${hearts} / ${HEARTS}`);
    timeEl.textContent = clock(); scoreEl.textContent = String(score); bpm.textContent = String(Math.round(pace()));
  };

  // ---- staff
  const canvas = h('canvas', {}) as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
  let W = 0, H = 0;
  const lineX = () => W * 0.5;
  const gapOf = () => (clefs.length === 1 ? Math.min(H * 0.062, 34) : Math.min(H * 0.04, 24));
  /** y of the bottom line of a staff. The staff is centred, or both are, six spaces apart. */
  const bottomOf = (clef: Clef) => { const g = gapOf(), mid = H * 0.44; return clefs.length === 1 ? mid + 2 * g : clef === 'treble' ? mid - 2.6 * g : mid + 7.4 * g; };
  const yOf = (pos: number, clef: Clef) => bottomOf(clef) - (pos * gapOf()) / 2;

  function drawNote(n: Falling, x: number, now: number) {
    const g = gapOf(), y = yOf(n.pos, n.clef), half = 0.59 * g;
    const fade = n.hitAt ? Math.max(0, 1 - (now - n.hitAt) / 450) : 1;
    if (!fade) return;
    ctx.save();
    ctx.globalAlpha = n.missed ? 0.55 : fade;
    const ink = n.missed ? '#D92D3F' : n.hitAt ? '#0B7A4E' : '#1F1B2E';
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.4, g * 0.16);
    for (const p of ledgerLines(n.pos)) { ctx.beginPath(); ctx.moveTo(x - half - g * 0.42, yOf(p, n.clef)); ctx.lineTo(x + half + g * 0.42, yOf(p, n.clef)); ctx.stroke(); }
    ctx.textAlign = 'left';
    ctx.font = `${g * 4}px Bravura`;
    ctx.fillText(HEAD, x - half, y);
    if (n.alter) ctx.fillText(SIGN[n.alter] ?? '', x - half - g * 1.25, y);
    // the stem goes up below the middle line and down from it, and always reaches the middle line
    const up = n.pos < 4, sx = up ? x + half - g * 0.06 : x - half + g * 0.06, tip = up ? Math.min(y - 3.5 * g, yOf(4, n.clef)) : Math.max(y + 3.5 * g, yOf(4, n.clef));
    ctx.lineWidth = Math.max(1.4, g * 0.12);
    ctx.beginPath(); ctx.moveTo(sx, y + (up ? -0.17 : 0.17) * g); ctx.lineTo(sx, tip); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(Math.max(13, g * 0.62))}px ${font}`;
    ctx.fillStyle = n.missed || n.hitAt ? ink : '#5B5873';
    ctx.fillText(n.name, x, nameY(n.clef));
    ctx.restore();
  }
  /** Names sit on one row under the staff, below the lowest note, so they never cover a line. */
  const lowest: Record<Clef, number> = { treble: 0, bass: 0 };
  written.flat().forEach((n) => { lowest[n.clef] = Math.min(lowest[n.clef], n.pos); });
  const nameY = (clef: Clef) => yOf(lowest[clef], clef) + gapOf() * 1.75;

  function draw(now = performance.now()) {
    const g = gapOf();
    ctx.clearRect(0, 0, W, H);
    const left = Math.max(16, W / 2 - 380), right = W - left, clefX = left + g * 0.4;
    for (const clef of clefs) {
      ctx.strokeStyle = ctx.fillStyle = '#1F1B2E';
      ctx.lineWidth = Math.max(1.2, g * 0.09);
      for (let p = 0; p <= 8; p += 2) { ctx.beginPath(); ctx.moveTo(left, yOf(p, clef)); ctx.lineTo(right, yOf(p, clef)); ctx.stroke(); }
    }
    const x0 = lineX(), topY = yOf(8, clefs[0]) - g * 1.7, lowY = yOf(0, clefs[clefs.length - 1]) + g * 1.7;
    ctx.strokeStyle = '#FF9A1F'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0, topY); ctx.lineTo(x0, lowY); ctx.stroke();
    ctx.fillStyle = '#D9790A';
    for (const y of [topY, lowY]) { ctx.beginPath(); ctx.arc(x0, y, 5, 0, Math.PI * 2); ctx.fill(); }
    // notes slide away behind the clef
    ctx.save(); ctx.beginPath(); ctx.rect(left + g * 3.4, 0, right - left - g * 3.4, H); ctx.clip();
    for (const n of notes) drawNote(n, n.x, now);
    ctx.restore();
    ctx.fillStyle = '#1F1B2E'; ctx.textAlign = 'left'; ctx.font = `${g * 4}px Bravura`;
    for (const clef of clefs) ctx.fillText(CLEF[clef], clefX, yOf(clef === 'treble' ? 2 : 6, clef));
  }
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  // ---- playing
  const edge = () => Math.min(W, W / 2 + 380) - gapOf();
  function send() {
    for (const n of written[next % written.length]) notes.push({ ...n, x: edge(), hitAt: 0, missed: false });
    next++;
  }
  const lose = () => { hearts = Math.max(0, hearts - 1); showBar(); if (!hearts) end(false); };
  function frame(now: number) {
    if (!running) return;
    if (!el.isConnected) { stop(); return; }
    const dt = last && !paused ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (dt) {
      const v = Math.max(120, W * 0.2) * (pace() / START_BPM);
      elapsed += dt; wait -= dt;
      for (const n of notes) n.x -= v * dt;
      const more = o.loopSeconds ? elapsed < o.loopSeconds : next < written.length;
      if (more && wait <= 0) { send(); wait = 168 / pace(); }
      for (const n of notes) if (!n.hitAt && !n.missed && n.x < lineX() - WINDOW_PX) { n.missed = true; lose(); if (!running) return; }
      notes = notes.filter((n) => n.x > 0 && !(n.hitAt && now - n.hitAt > 500));
      showBar();
      if (!more && !notes.some((n) => !n.hitAt && !n.missed)) { end(true); return; }
    }
    draw(now);
    raf = requestAnimationFrame(frame);
  }
  function play(midi: number) {
    piano.press(midi);
    if (!running || paused) return;
    // the same key an octave away also counts, as in the other exercises
    const near = notes.filter((n) => !n.hitAt && !n.missed && n.midi % 12 === midi % 12 && Math.abs(n.x - lineX()) < WINDOW_PX).sort((a, b) => Math.abs(a.x - lineX()) - Math.abs(b.x - lineX()))[0];
    if (!near) { piano.flash(midi, 'bad'); lose(); return; }
    near.hitAt = performance.now();
    score += Math.max(10, Math.round((1 - Math.abs(near.x - lineX()) / WINDOW_PX) * 100));
    piano.flash(midi, 'ok');
    showBar();
  }
  function start() {
    notes = []; next = 0; score = 0; hearts = HEARTS; elapsed = 0; wait = 0; last = 0;
    running = true; paused = false; pauseIcon.src = './noteo/i-pause.svg';
    over.hidden = true;
    resize(); showBar();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function end(won: boolean) {
    running = false;
    draw();
    o.onEnd?.(won);
    const buttons = won && o.onNext
      ? [h('button', { onclick: o.onNext }, L.next), h('button', { class: 'plain', onclick: start }, L.again)]
      : [h('button', { onclick: start }, icon('i-play', 22), L.again)];
    over.replaceChildren(h('img', { class: 'noto', src: `./noteo/${won ? 'cheer-g' : 'oops-g'}.svg`, alt: '' }), h('h2', {}, won ? L.won : L.lost), h('p', {}, `${L.score} ${score} · ${L.time} ${clock()}`), ...buttons);
    over.hidden = false;
  }

  const over = h('div', { class: 'tl-over' }, h('img', { class: 'noto', src: './noteo/mascot-happy.svg', alt: '' }), h('h2', {}, L.ready),
    h('p', {}, L.how + ' ', h('b', {}, L.easy)), h('button', { onclick: start }, icon('i-play', 22), L.play));
  const holder = h('div', {});
  const el = h('div', { class: 'tl' },
    h('div', { class: 'tl-top' }, h('button', { onclick: () => { stop(); o.onBack(); } }, icon('i-back', 22), L.back), tempo, pauseBtn, heartRow, timeEl),
    h('div', { class: 'tl-mid' }, canvas, o.label ? h('span', { class: 'tl-label' }, o.label) : '', scoreEl, over),
    h('div', { class: 'tl-keys' }, holder));
  const low = Math.floor(Math.min(...all) / 12) * 12, high = Math.max(low + 12, Math.ceil(Math.max(...all) / 12) * 12);
  const piano = new PianoView(holder, low, high, (m) => o.inputs.emit(m), high - low + 1, (m) => o.inputs.release(m));

  const offs = [o.inputs.on((m) => { if (el.isConnected) play(m); else stop(); }), o.inputs.onOff((m) => piano.release(m))];
  const sizes = new ResizeObserver(() => resize());
  sizes.observe(canvas);
  void document.fonts?.load('40px Bravura', HEAD).then(() => draw()).catch(() => { /* the staff is drawn anyway */ });
  function stop() { running = false; cancelAnimationFrame(raf); sizes.disconnect(); offs.forEach((off) => off()); }
  showBar();
  return { el, stop };
}
