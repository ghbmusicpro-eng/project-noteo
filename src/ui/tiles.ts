/**
 * Games where the music comes to the player: notes slide on a staff towards the orange line (exercises, scales, melodies
 * with chords, rhythm), or tiles fall onto the keys of the piano (fallGame). Written like a printed score, see stave.ts.
 */
import './tiles.css';
import { h } from './dom';
import type { Inputs } from '../io/inputs';
import { PianoView } from './keyboard';
import { playNote, click } from '../io/audio';
import { GLYPH, headGlyph, keyAlter, keySignature, keySpan, ledgerLines, say, signGlyph, spell, staffPosition, writtenName, type Clef } from './stave';
import { summary, xpFor, type GameView, type Result } from './play';
import { sfx } from './sfx';
import { confetti } from './confetti';

const LIVES = 5;
/** One staff when it is enough, otherwise both, with middle C and above on the treble staff. */
export function clefsFor(steps: number[][]): Clef[] {
  const all = steps.flat(), low = Math.min(...all), high = Math.max(...all);
  if (low >= 57) return ['treble'];
  if (high <= 60) return ['bass'];
  return ['treble', 'bass'];
}

interface HudOpts { inputs: Inputs; label?: string; onBack: () => void; onEnd?: (won: boolean) => void; onNext?: () => void; award?: (xp: number) => void; how: string; bpm: number }
/** Top bar, start and end screens, lives, clock and score: the same in every sliding or falling game. */
function hud(o: HudOpts, run: { reset: () => void; frame: (dt: number, now: number) => void; draw: () => void }) {
  const icon = (n: string, w: number) => h('img', { src: `./noteo/${n}.svg`, alt: '', width: w, height: w }) as HTMLImageElement;
  const s = { running: false, paused: false, slow: false, lives: LIVES, score: 0, right: 0, wrong: 0, elapsed: 0, bpm: o.bpm };
  let last = 0, raf = 0;
  const pauseIcon = icon('i-pause', 27), bpm = h('b', {}, String(o.bpm));
  const slowText = () => (s.slow ? say('Normal speed', 'Vitesse normale', 'Velocidad normal') : say('Slow down', 'Ralentir le tempo', 'Bajar el tempo'));
  const tempo = h('button', { class: 'tl-tempo', title: slowText(), 'aria-label': slowText(), 'aria-pressed': 'false', onclick: () => {
    s.slow = !s.slow; tempo.classList.toggle('slow', s.slow); tempo.setAttribute('aria-pressed', String(s.slow)); tempo.title = slowText(); show();
  } }, icon('i-metro', 18), bpm);
  const pauseBtn = h('button', { class: 'tl-pause', 'aria-label': say('Pause', 'Pause', 'Pausa'), onclick: () => {
    if (!s.running) return;
    s.paused = !s.paused; last = 0; pauseIcon.src = `./noteo/${s.paused ? 'i-play' : 'i-pause'}.svg`;
  } }, pauseIcon);
  const hearts = h('span', { class: 'tl-hearts', role: 'img' }), time = h('span', { class: 'tl-time' }, '0:00');
  const clock = () => `${Math.floor(s.elapsed / 60)}:${String(Math.floor(s.elapsed % 60)).padStart(2, '0')}`;
  const show = () => {
    hearts.replaceChildren(...Array.from({ length: LIVES }, (_, i) => h('span', { class: i < s.lives ? 'on' : '' }, '♥')));
    hearts.setAttribute('aria-label', `${say('Lives', 'Vies', 'Vidas')} ${s.lives} / ${LIVES}`);
    time.textContent = clock(); bpm.textContent = String(Math.round(s.bpm * (s.slow ? 0.6 : 1)));
  };
  const mid = h('div', { class: 'tl-mid' }), foot = h('div', { class: 'tl-keys' });
  const el = h('div', { class: 'tl' }, h('div', { class: 'tl-top' }, h('button', { onclick: () => { stop(); o.onBack(); } }, icon('i-back', 22), say('Back', 'Retour', 'Volver')), tempo, pauseBtn, hearts, time), mid, foot);
  const start = () => {
    Object.assign(s, { running: true, paused: false, lives: LIVES, score: 0, right: 0, wrong: 0, elapsed: 0, bpm: o.bpm }); last = 0;
    pauseIcon.src = './noteo/i-pause.svg'; over.hidden = true; run.reset(); show();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  };
  const over = h('div', { class: 'tl-over' }, h('img', { class: 'noto', src: './noteo/mascot-happy.svg', alt: '' }), h('h2', {}, say('Ready to play?', 'Prêt à jouer ?', '¿Listo para tocar?')), h('p', {}, o.how), h('button', { onclick: start }, icon('i-play', 22), say('Play', 'Jouer', 'Tocar')));
  function loop(now: number) {
    if (!s.running) return;
    if (!el.isConnected) { stop(); return; }
    const dt = last && !s.paused ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (dt) { s.elapsed += dt; run.frame(dt, now); time.textContent = clock(); if (!s.running) return; }
    run.draw();
    raf = requestAnimationFrame(loop);
  }
  function end(won: boolean) {
    if (!s.running) return;
    s.running = false; run.draw();
    const r: Result = { won, right: s.right, wrong: s.wrong, seconds: s.elapsed };
    if (won) { sfx('level-passed'); confetti(); o.award?.(xpFor(r)); } else sfx('wrong');
    o.onEnd?.(won);
    const quit = () => { stop(); o.onBack(); };
    over.className = 'tl-over end pl'; over.replaceChildren(summary(r, { next: o.onNext ?? quit, again: start, quit }));
    over.hidden = false;
  }
  const lose = () => { s.wrong++; s.lives = Math.max(0, s.lives - 1); show(); if (!s.lives) end(false); };
  const offs: (() => void)[] = [];
  function stop() { s.running = false; cancelAnimationFrame(raf); offs.splice(0).forEach((f) => f()); }
  show();
  return { s, el, mid, foot, over, show, lose, end, stop, offs };
}

/** A canvas that stays sharp and follows the size of its box. */
function board(mid: HTMLElement, offs: (() => void)[], onSize: () => void) {
  const canvas = h('canvas', {}) as HTMLCanvasElement, ctx = canvas.getContext('2d')!, size = { W: 0, H: 0 };
  mid.append(canvas);
  const fit = () => {
    const ratio = window.devicePixelRatio || 1;
    size.W = canvas.clientWidth; size.H = canvas.clientHeight;
    canvas.width = Math.round(size.W * ratio); canvas.height = Math.round(size.H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); onSize();
  };
  const watch = new ResizeObserver(fit); watch.observe(canvas); offs.push(() => watch.disconnect());
  void document.fonts?.load('40px Bravura', GLYPH.black).then(onSize).catch(() => { /* drawn anyway */ });
  return { ctx, size };
}

export interface TilesOpts {
  /** What to play, one step after the other; several notes in a step are played together. */
  steps: number[][];
  /** Length of each step in beats. With it, notes keep their real place in time; without it, they are evenly spaced. */
  beats?: number[];
  bpm?: number;
  /** Chords the app plays under the melody. */
  chords?: { at: number; beats: number; notes: number[]; name: string }[];
  /** Any key, or the big button, counts: only the moment matters. */
  rhythm?: boolean;
  fifths?: number; label?: string; chips?: string[];
  inputs: Inputs;
  /** Plays the steps again and again until this many seconds have passed. */
  loopSeconds?: number;
  onBack: () => void; onEnd?: (won: boolean) => void; onNext?: () => void; award?: (xp: number) => void;
}
interface Sliding { i: number; at: number; beats: number; midi: number; pos: number; clef: Clef; name: string; sign: number | null; hitAt: number; missed: boolean }

export function tilesGame(o: TilesOpts): GameView {
  const timed = Boolean(o.beats), fifths = o.fifths ?? 0, all = o.steps.flat(), clefs: Clef[] = o.rhythm ? ['treble'] : clefsFor(o.steps);
  const lead = timed ? 4 : 0, starts: number[] = [];
  let total = 0;
  o.steps.forEach((_, i) => { starts.push(total); total += o.beats?.[i] ?? 1; });
  const written = o.steps.map((step, i) => step.map((midi) => {
    const s = spell(midi, fifths, Math.sign(midi - (o.steps[i - 1]?.[0] ?? midi))), clef: Clef = clefs.length === 1 ? clefs[0] : midi >= 60 ? 'treble' : 'bass';
    return { midi, clef, pos: o.rhythm ? 4 : staffPosition(s, clef), name: o.rhythm ? '' : writtenName(s), sign: !o.rhythm && s.alter !== keyAlter(fifths, s.step) ? s.alter : null };
  }));
  const lowest = { treble: 0, bass: 0 };
  written.flat().forEach((n) => { lowest[n.clef] = Math.min(lowest[n.clef], n.pos); });

  let notes: Sliding[] = [], sent = 0, now = 0, beat = 0, chord = 0, done = 0;
  const g = hud({ ...o, bpm: o.bpm ?? 80, how: o.rhythm
    ? say('Tap when a note crosses the orange line. The metronome counts four beats first.', 'Tape quand une note croise la ligne orange. Le métronome compte d’abord quatre temps.', 'Toca cuando una nota cruza la línea naranja. El metrónomo cuenta primero cuatro tiempos.')
    : o.chords ? say('The chords play by themselves. Read the staff and play the melody when each note crosses the orange line.', 'Les accords jouent tout seuls. Lis la portée et joue la mélodie quand chaque note croise la ligne orange.', 'Los acordes suenan solos. Lee el pentagrama y toca la melodía cuando cada nota cruza la línea naranja.')
      : say('The notes slide along the staff. When a note crosses the orange line, play the right key.', 'Les notes glissent sur la portée. Quand une note croise la ligne orange, joue la bonne touche.', 'Las notas se deslizan por el pentagrama. Cuando una nota cruza la línea naranja, toca la tecla correcta.') },
  { reset, frame, draw });
  const { ctx, size } = board(g.mid, g.offs, () => draw());
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
  if (o.label) g.mid.append(h('span', { class: 'tl-label' }, o.label));
  const scoreEl = h('span', { class: 'tl-score' }, '0');
  const beats = o.rhythm ? h('div', { class: 'tl-beats', 'aria-hidden': 'true' }, ...[1, 2, 3, 4].map((n) => h('b', {}, String(n)))) : null;
  const chips = o.chips ? h('div', { class: 'tl-chips' }, ...o.chips.map((c) => h('span', {}, c))) : null;
  g.mid.append(scoreEl, ...(beats ? [beats] : []), ...(chips ? [chips] : []), g.over);

  let piano: PianoView | null = null;
  if (o.rhythm) {
    g.foot.className = 'tl-pad';
    g.foot.append(h('button', { onpointerdown: (e: Event) => { e.preventDefault(); playNote(72, 0, 0.15, 0.6); play(72); } }, say('Tap', 'Tape', 'Toca')));
  } else {
    const holder = h('div', {}), [low, high] = keySpan(all);
    g.foot.append(holder);
    piano = new PianoView(holder, low, high, (m) => o.inputs.emit(m), high - low + 1, (m) => o.inputs.release(m));
  }
  g.offs.push(o.inputs.on((m) => { if (g.el.isConnected) play(m); else g.stop(); }), o.inputs.onOff((m) => piano?.release(m)));

  // ---- places on the staff
  // the clef and the key signature stay left of the orange line: on a narrow screen the staff gets smaller and the line moves right
  const head = o.rhythm ? 0.4 : 3.4 + Math.abs(fifths) * 0.95 + (fifths ? 0.5 : 0), left = () => Math.max(16, size.W / 2 - 380);
  const lineX = () => Math.max(size.W * 0.5, left() + gap() * (head + 1.5)), pxBeat = () => (timed ? Math.max(84, Math.min(150, size.W * 0.24)) : 2.1 * Math.max(120, size.W * 0.2)), reach = () => (timed ? Math.min(76, pxBeat() * 0.45) : 76);
  const gap = () => Math.min(clefs.length === 1 ? Math.min(size.H * 0.062, 34) : Math.min(size.H * 0.04, 24), (size.W * 0.6 - left()) / (head + 1.5));
  const bottom = (clef: Clef) => { const s = gap(), mid = size.H * (o.chords || o.rhythm ? 0.5 : 0.44); return clefs.length === 1 ? mid + 2 * s : clef === 'treble' ? mid - 2.6 * s : mid + 7.4 * s; };
  const y = (pos: number, clef: Clef) => bottom(clef) - (pos * gap()) / 2, x = (at: number) => lineX() + (at - now) * pxBeat();
  const rate = () => (timed ? g.s.bpm / 60 : g.s.bpm / 168) * (g.s.slow ? 0.6 : 1);

  function reset() {
    notes = []; sent = 0; done = 0; beat = -1; chord = 0;
    now = timed ? 0 : -(Math.min(size.W, size.W / 2 + 380) - gap() - lineX()) / pxBeat();
    mark();
  }
  const mark = () => { scoreEl.textContent = String(g.s.score); if (chips) [...chips.children].forEach((c, i) => { const at = done < chips.children.length ? done : 2 * chips.children.length - 2 - done; c.className = done < chips.children.length ? (i < at ? 'ok' : i === at ? 'now' : '') : i === at ? 'now' : 'ok'; }); };
  function frame(dt: number) {
    if (!timed) g.s.bpm = (o.bpm ?? 80) + Math.min(50, g.s.elapsed * 0.7);
    now += rate() * dt;
    const many = o.loopSeconds ? Infinity : o.steps.length;
    for (;;) { // notes enter before they reach the screen
      const at = lead + Math.floor(sent / o.steps.length) * total + starts[sent % o.steps.length];
      if (sent >= many || x(at) > size.W + 80 || (o.loopSeconds && g.s.elapsed > o.loopSeconds)) break;
      const i = sent % o.steps.length;
      for (const n of written[i]) notes.push({ ...n, i: sent, at, beats: o.beats?.[i] ?? 1, hitAt: 0, missed: false });
      sent++;
    }
    if (timed && Math.floor(now + 1e-6) > beat) {
      beat = Math.floor(now + 1e-6);
      if (o.rhythm || beat < lead) click(0, beat % 4 === 0);
      if (beats) [...beats.children].forEach((b, i) => b.classList.toggle('on', i === ((beat % 4) + 4) % 4));
    }
    while (o.chords && chord < o.chords.length && now >= lead + o.chords[chord].at) { const c = o.chords[chord++]; for (const m of c.notes) playNote(m, 0, (c.beats / rate()) * 0.95, 0.32); }
    for (const n of notes) if (!n.hitAt && !n.missed && x(n.at) < lineX() - reach()) { n.missed = true; count(n); g.lose(); if (!g.s.running) return; }
    notes = notes.filter((n) => x(n.at) > -60);
    const over = o.loopSeconds ? g.s.elapsed > o.loopSeconds : sent >= o.steps.length;
    if (over && !notes.some((n) => !n.hitAt && !n.missed)) g.end(true);
  }
  const count = (n: Sliding) => { if (!notes.some((m) => m.i === n.i && !m.hitAt && !m.missed)) { done = (n.i + 1) % o.steps.length || (o.loopSeconds ? 0 : o.steps.length); mark(); } };
  function play(midi: number) {
    piano?.press(midi);
    if (!g.s.running || g.s.paused) return;
    // the same key an octave away also counts
    const near = notes.filter((n) => !n.hitAt && !n.missed && (o.rhythm || n.midi % 12 === midi % 12) && Math.abs(x(n.at) - lineX()) < reach()).sort((a, b) => Math.abs(x(a.at) - lineX()) - Math.abs(x(b.at) - lineX()))[0];
    if (!near) { if (timed && now < lead - 0.5) return; piano?.flash(midi, 'bad'); g.lose(); return; }
    near.hitAt = performance.now(); g.s.right++;
    g.s.score += Math.max(10, Math.round((1 - Math.abs(x(near.at) - lineX()) / reach()) * 100));
    piano?.flash(midi, 'ok'); count(near); mark();
  }

  function draw() {
    const { W, H } = size, s = gap(), x0 = left(), right = W - x0, ink = '#1F1B2E', t = performance.now();
    const line = (x1: number, y1: number, x2: number, y2: number, color: string, w: number) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    ctx.clearRect(0, 0, W, H);
    if (o.rhythm) line(x0, y(4, 'treble'), right, y(4, 'treble'), ink, 3);
    else for (const c of clefs) for (let p = 0; p <= 8; p += 2) line(x0, y(p, c), right, y(p, c), ink, Math.max(1.2, s * 0.09));
    const top = y(8, clefs[0]), low = y(0, clefs[clefs.length - 1]), from = x0 + s * head;
    ctx.save(); ctx.beginPath(); ctx.rect(from, 0, right - from, H); ctx.clip();
    if (timed) for (let b = Math.floor((now - 4) / 4) * 4; b < now + 8; b += 4) if (b >= lead && b <= lead + total) line(x(b) - s * 1.15, top, x(b) - s * 1.15, low, ink, 1.8);
    line(lineX(), top - s * 1.7, lineX(), low + s * 1.7, '#FF9A1F', 4);
    ctx.fillStyle = '#D9790A';
    for (const yy of [top - s * 1.7, low + s * 1.7]) { ctx.beginPath(); ctx.arc(lineX(), yy, 5, 0, Math.PI * 2); ctx.fill(); }
    for (const c of o.chords ?? []) {
      const cx = x(lead + c.at); if (cx < -80 || cx > W + 80) continue;
      ctx.font = `900 14px ${font}`; const w = ctx.measureText(c.name).width + 22;
      ctx.globalAlpha = now > lead + c.at + c.beats ? 0.4 : 1; ctx.fillStyle = '#4C5BD4'; ctx.beginPath(); ctx.roundRect(cx - w / 2, top - s * 1.7 - 36, w, 28, 14); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(c.name, cx, top - s * 1.7 - 17); ctx.globalAlpha = 1;
    }
    for (const n of notes) drawNote(n, x(n.at), s, ink, t);
    ctx.restore();
    if (o.rhythm) return;
    ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.font = `${s * 4}px Bravura`;
    for (const c of clefs) {
      ctx.fillText(GLYPH[c], x0 + s * 0.4, y(c === 'treble' ? 2 : 6, c));
      keySignature(fifths, c).forEach((p, i) => ctx.fillText(fifths > 0 ? GLYPH.sharp : GLYPH.flat, x0 + s * (3.3 + i * 0.95), y(p, c)));
    }
  }
  function drawNote(n: Sliding, at: number, s: number, ink: string, t: number) {
    const fade = n.hitAt ? Math.max(0, 1 - (t - n.hitAt) / 450) : 1;
    if (!fade || at < -60 || at > size.W + 60) return;
    const yy = y(n.pos, n.clef), half = (n.beats >= 4 ? 0.84 : 0.59) * s, color = n.missed ? '#D92D3F' : n.hitAt ? '#0B7A4E' : ink;
    ctx.save(); ctx.globalAlpha = n.missed ? 0.55 : fade; ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, s * 0.16);
    for (const p of ledgerLines(n.pos)) { ctx.beginPath(); ctx.moveTo(at - half - s * 0.42, y(p, n.clef)); ctx.lineTo(at + half + s * 0.42, y(p, n.clef)); ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.font = `${s * 4}px Bravura`;
    ctx.fillText(headGlyph(n.beats), at - half, yy);
    if (n.sign !== null) ctx.fillText(signGlyph(n.sign), at - half - s * 1.25, yy);
    if (n.beats === 1.5 || n.beats === 3) { ctx.beginPath(); ctx.arc(at + half + s * 0.45, yy - (n.pos % 2 === 0 ? s * 0.25 : 0), s * 0.17, 0, Math.PI * 2); ctx.fill(); }
    if (n.beats < 4) { // the stem goes up below the middle line and down from it, and always reaches the middle line
      const up = o.rhythm || n.pos < 4, sx = up ? at + half - s * 0.06 : at - half + s * 0.06, tip = up ? Math.min(yy - 3.5 * s, y(4, n.clef)) : Math.max(yy + 3.5 * s, y(4, n.clef));
      ctx.lineWidth = Math.max(1.4, s * 0.12); ctx.beginPath(); ctx.moveTo(sx, yy + (up ? -0.17 : 0.17) * s); ctx.lineTo(sx, tip); ctx.stroke();
      if (n.beats === 0.5) {
        const first = Number.isInteger(n.at), mate = o.rhythm && written.length > 1 && notes.find((m) => m.beats === 0.5 && m.at === n.at + (first ? 0.5 : -0.5));
        if (mate && first) { ctx.lineWidth = s * 0.5; ctx.beginPath(); ctx.moveTo(sx - s * 0.06, tip + s * 0.22); ctx.lineTo(x(mate.at) + half, tip + s * 0.22); ctx.stroke(); } else if (!mate) ctx.fillText(up ? GLYPH.flagUp : GLYPH.flagDown, sx, tip);
      }
    }
    ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(Math.max(13, s * 0.62))}px ${font}`; ctx.fillStyle = n.missed || n.hitAt ? color : '#5B5873';
    ctx.fillText(n.name, at, y(Math.min(-1.7, lowest[n.clef]), n.clef) + s * 1.9);
    ctx.restore();
  }
  mark();
  return { el: g.el, stop: g.stop, due: () => notes.filter((n) => !n.hitAt && !n.missed && Math.abs(x(n.at) - lineX()) < reach() / 4).map((n) => n.midi) };
}

export interface FallOpts { notes: [midi: number, beats: number][]; title: string; bpm: number; fifths?: number; inputs: Inputs; onBack: () => void; onEnd?: (won: boolean) => void; onNext?: () => void; award?: (xp: number) => void }
interface Tile { midi: number; at: number; beats: number; name: string; hitAt: number; missed: boolean }

/** Tiles fall onto the keys of the real piano: play each key when its tile reaches the orange line. */
export function fallGame(o: FallOpts): GameView {
  const [low, high] = keySpan(o.notes.map((n) => n[0]));
  let tiles: Tile[] = [], now = 0, combo = 0, beat = 0;
  const g = hud({ ...o, how: say('Tiles fall onto the piano. Play each key when its tile touches the orange line.', 'Les tuiles tombent sur le piano. Joue chaque touche quand sa tuile arrive sur la ligne orange.', 'Las fichas caen sobre el piano. Toca cada tecla cuando su ficha llega a la línea naranja.') }, { reset, frame, draw });
  const { ctx, size } = board(g.mid, g.offs, () => { measure(); draw(); });
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const stars = h('span', { class: 'tl-stars' }, ...[0, 1, 2].map(() => h('i', {}, '★'))), score = h('b', {}, '0'), word = h('small', {}, '');
  g.mid.append(h('div', { class: 'tl-head' }, stars, h('div', {}, score, word), h('span', {}, o.title)), g.over);
  const holder = h('div', {}); g.foot.append(holder);
  const piano = new PianoView(holder, low, high, (m) => o.inputs.emit(m), high - low + 1, (m) => o.inputs.release(m));
  g.offs.push(o.inputs.on((m) => { if (g.el.isConnected) play(m); else g.stop(); }), o.inputs.onOff((m) => piano.release(m)));
  /** Each lane is as wide as its key. */
  const lanes = new Map<number, { x: number; w: number }>();
  function measure() {
    const box = g.mid.getBoundingClientRect(), isBlack = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);
    for (const [kind, black] of [['.key.white', false], ['.key.black', true]] as const) {
      const midis = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((m) => isBlack(m) === black);
      holder.querySelectorAll<HTMLElement>(kind).forEach((k, i) => { const r = k.getBoundingClientRect(); if (midis[i] !== undefined) lanes.set(midis[i], { x: r.left - box.left, w: r.width }); });
    }
  }
  const total = o.notes.reduce((a, [, b]) => a + b, 0), px = () => size.H * 0.17, rate = () => (g.s.bpm / 60) * (g.s.slow ? 0.6 : 1);
  function reset() {
    let at = 4; now = 0; beat = -1; combo = 0; word.textContent = ''; score.textContent = '0';
    tiles = o.notes.map(([midi, beats]) => { const t = { midi, at, beats, name: writtenName(spell(midi, o.fifths ?? 0)), hitAt: 0, missed: false }; at += beats; return t; });
    [...stars.children].forEach((s) => s.classList.remove('on')); measure();
  }
  function frame(dt: number) {
    now += rate() * dt;
    if (Math.floor(now) > beat) { beat = Math.floor(now); if (beat < 4) click(0, beat === 0); }
    for (const t of tiles) if (!t.hitAt && !t.missed && now > t.at + 0.45) { t.missed = true; combo = 0; word.textContent = ''; g.lose(); if (!g.s.running) return; }
    const part = (now - 4) / total;
    [...stars.children].forEach((s, i) => s.classList.toggle('on', part >= (i + 1) / 3 - 0.02));
    if (now > 4 + total + 0.3) g.end(true);
  }
  function play(midi: number) {
    piano.press(midi);
    if (!g.s.running || g.s.paused) return;
    const near = tiles.filter((t) => !t.hitAt && !t.missed && t.midi % 12 === midi % 12 && Math.abs(t.at - now) < 0.45).sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0];
    if (!near) { if (now < 3.4) return; combo = 0; word.textContent = ''; piano.flash(midi, 'bad'); g.lose(); return; }
    const perfect = Math.abs(near.at - now) < 0.16;
    near.hitAt = performance.now(); combo++; g.s.right++; g.s.score += perfect ? 3 : 1; score.textContent = String(g.s.score);
    word.textContent = `${perfect ? say('Perfect', 'Parfait', 'Perfecto') : say('Good', 'Bien', 'Bien')}${combo > 2 ? ` ×${combo}` : ''}`;
    piano.flash(midi, 'ok');
  }
  function draw() {
    const { W, H } = size, t = performance.now(), floor = H - 5;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = '#1f1b2e12'; ctx.lineWidth = 1.5;
    for (const [m, l] of lanes) if (![1, 3, 6, 8, 10].includes(m % 12)) { ctx.beginPath(); ctx.moveTo(l.x, 0); ctx.lineTo(l.x, H); ctx.stroke(); }
    ctx.textAlign = 'center';
    for (const n of tiles) {
      const l = lanes.get(n.midi), down = floor - (n.at - now) * px(), up = down - n.beats * px() + 7;
      if (!l || up > H + 20 || down < 60) continue;
      const fade = n.hitAt ? Math.max(0, 1 - (t - n.hitAt) / 500) : 1, black = [1, 3, 6, 8, 10].includes(n.midi % 12);
      if (!fade) continue;
      ctx.globalAlpha = n.missed ? 0.4 : 1;
      ctx.fillStyle = n.missed ? '#D92D3F' : n.hitAt ? `rgba(255,154,31,${fade})` : black ? '#4C5BD4' : '#1F1B2E';
      ctx.beginPath(); ctx.roundRect(l.x + l.w * 0.06, up, l.w * 0.88, down - up, Math.min(12, l.w * 0.28)); ctx.fill();
      ctx.fillStyle = n.hitAt ? `rgba(42,26,6,${fade})` : '#fff'; ctx.font = `900 ${Math.max(11, Math.min(15, l.w * 0.34))}px ${font}`; ctx.fillText(n.name, l.x + l.w / 2, down - 11);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#FF9A1F'; ctx.fillRect(0, floor, W, 5);
  }
  return { el: g.el, stop: g.stop, due: () => tiles.filter((n) => !n.hitAt && !n.missed && Math.abs(n.at - now) < 0.1).map((n) => n.midi) };
}
