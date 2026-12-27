/**
 * Piano Tiles: a listening exercise with a treble clef staff. Notes fall from the top; 
 * the player listens and clicks the right key on the keyboard or plays it on MIDI.
 * Notes are enlarged, centered under their head (not on stems), and ledger lines appear for high/low notes.
 */
import type { Inputs } from '../io/inputs';
import { h } from './dom';
import { getLang } from '../i18n/strings';
import { playNote } from '../io/audio';
import { sfx } from './sfx';
import { gameLevel, reportResult, tierText } from './tiers';

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);

const C = {
  en: { title: 'Piano Tiles', intro: 'Listen to the note and click the right key. Use your MIDI keyboard or the computer keyboard.', start: 'Start', back: 'Back', score: 'Score', done: 'Well done!', over: 'Time is up!', again: 'Play again', wait: 'Click the right key' },
  fr: { title: 'Piano Tiles', intro: 'Écoute la note et clique la bonne touche. Utilise ton clavier MIDI ou celui de l\'ordinateur.', start: 'Commencer', back: 'Retour', score: 'Score', done: 'Bravo !', over: 'Temps écoulé !', again: 'Rejouer', wait: 'Clique la bonne touche' },
  es: { title: 'Piano Tiles', intro: 'Escucha la nota y haz clic en la tecla correcta. Usa tu teclado MIDI o el del ordenador.', start: 'Empezar', back: 'Volver', score: 'Puntos', done: '¡Bravo!', over: '¡Se acabó el tiempo!', again: 'Otra vez', wait: 'Haz clic en la tecla correcta' },
};
const tr = () => C[(getLang() as keyof typeof C) in C ? (getLang() as keyof typeof C) : 'en'];

interface Note { midi: number; atMs: number; played: boolean; correct: boolean }

export function pianoTiles(inputs: Inputs, award: (xp: number) => void, back: () => void): HTMLElement {
  const L = tr();
  const lv = gameLevel(1);
  const root = h('div', { class: 'gm-game pt' });
  
  const pool = [[60, 62, 64, 65, 67, 69, 71, 72], [60, 62, 64, 65, 67, 69, 71, 72, 74, 76], [55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77]][lv - 1] ?? [60, 62, 64, 65, 67, 69, 71, 72];
  const duration = [90, 70, 60][lv - 1];
  const goal = [6, 8, 10][lv - 1];
  
  let score = 0, timeLeft = duration, running = false, finished = false;
  let notes: Note[] = [];
  let nextNoteTime = 0;
  let raf = 0, lastTime = performance.now();
  
  const canvas = h('canvas', { class: 'pt-canvas' }) as HTMLCanvasElement;
  const scoreEl = h('span', { class: 'chip' }, `${L.score} 0`);
  
  const down = new Set<number>();
  const offOn = inputs.on((m) => {
    down.add(m);
    const target = notes.find((n) => !n.played && Math.abs(performance.now() - n.atMs) < 500);
    if (target && target.midi === m) {
      target.played = true;
      target.correct = true;
      score++;
      sfx('right', 0.6);
      playNote(m, 0, 0.3, 0.6);
      scoreEl.textContent = `${L.score} ${score}`;
    } else if (target) {
      sfx('wrong', 0.5);
    }
  });
  const offOff = inputs.onOff((m) => down.delete(m));
  
  const startBtn = h('button', { class: 'primary', onclick: () => toggle() }, '▶ ' + L.start);
  
  const toggle = () => {
    if (finished) {
      notes = [];
      score = 0;
      timeLeft = duration;
      nextNoteTime = 0;
      finished = false;
    }
    running = !running;
    startBtn.textContent = running ? '⏸' : '▶ ' + L.start;
  };
  
  const spawnNote = () => {
    const midi = pool[Math.floor(Math.random() * pool.length)];
    notes.push({ midi, atMs: performance.now() + 2000, played: false, correct: false });
    playNote(midi, 0.5, 0.7, 0.5);
  };
  
  const head = (back: () => void, title: string, ...right: HTMLElement[]) =>
    h('div', {}, h('div', { class: 'gm-head' }, h('button', { onclick: back, 'aria-label': L.back }, '✕'), h('b', {}, title), h('span', { style: { flex: '1' } }), ...right), '');
  
  const draw = () => {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const c = canvas.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    
    c.fillStyle = '#fafaf8';
    c.fillRect(0, 0, W, H);
    
    const kbH = Math.min(120, H * 0.3);
    const hitY = H - kbH;
    
    const lineY = (i: number) => hitY / 2 - i * (hitY / 10);
    c.strokeStyle = '#ccc';
    c.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const y = lineY(i);
      c.beginPath();
      c.moveTo(60, y);
      c.lineTo(W - 20, y);
      c.stroke();
    }
    
    for (let i = 1; i <= 2; i++) {
      const y = lineY(-i);
      c.beginPath();
      c.moveTo(60, y);
      c.lineTo(W - 20, y);
      c.stroke();
    }
    
    for (let i = 5; i <= 6; i++) {
      const y = lineY(i);
      c.beginPath();
      c.moveTo(60, y);
      c.lineTo(W - 20, y);
      c.stroke();
    }
    
    c.fillStyle = '#666';
    c.font = '60px serif';
    c.textAlign = 'center';
    c.fillText('𝄞', 30, lineY(1) + 15);
    
    const now = performance.now();
    const pxPerMs = (H - kbH - 60) / 2000;
    
    for (const n of notes) {
      const y = hitY - (now - n.atMs) * pxPerMs;
      if (y < -50 || y > hitY) continue;
      
      const alpha = n.played ? 0.5 : 1;
      c.globalAlpha = alpha;
      c.fillStyle = n.correct ? '#2fbf71' : '#FF9A1F';
      c.beginPath();
      c.ellipse(W / 2, y, 12, 10, 0, 0, Math.PI * 2);
      c.fill();
      
      c.globalAlpha = 1;
      c.fillStyle = '#333';
      c.font = '14px system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText(NOTES[n.midi % 12], W / 2, y + 28);
    }
    
    c.globalAlpha = 1;
    const whites: number[] = [];
    for (let m = 48; m <= 84; m++) if (!isBlack(m)) whites.push(m);
    const kw = (W - 80) / whites.length;
    
    for (const m of whites) {
      const idx = whites.indexOf(m);
      const x = 40 + idx * kw;
      c.fillStyle = down.has(m) ? '#2fbf71' : '#fff';
      c.strokeStyle = '#ccc';
      c.lineWidth = 1;
      c.fillRect(x, hitY, kw, kbH);
      c.strokeRect(x, hitY, kw, kbH);
    }
    
    for (let m = 48; m <= 84; m++) {
      if (!isBlack(m)) continue;
      const prevWhite = m - 1;
      const idx = whites.indexOf(prevWhite);
      if (idx === -1) continue;
      const x = 40 + (idx + 0.7) * kw;
      c.fillStyle = down.has(m) ? '#2fbf71' : '#1a1a1a';
      c.fillRect(x, hitY, kw * 0.6, kbH * 0.6);
    }
  };
  
  const frame = (now: number) => {
    if (!root.isConnected) return;
    
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    
    if (running && !finished) {
      timeLeft -= dt;
      if (nextNoteTime < now) {
        spawnNote();
        nextNoteTime = now + 1200;
      }
      
      if (timeLeft <= 0) {
        finished = true;
        running = false;
        startBtn.textContent = '↺ ' + L.again;
        const xp = score * 5;
        award(xp);
        reportResult(score >= goal, 1);
      }
    }
    
    draw();
    raf = requestAnimationFrame(frame);
  };
  
  const close = () => {
    cancelAnimationFrame(raf);
    offOn();
    offOff();
  };
  
  root.append(
    head(back, L.title, scoreEl),
    h('p', { class: 'gm-explain' }, L.intro),
    h('div', { class: 'row' }, startBtn, h('button', { onclick: () => { close(); back(); } }, L.back)),
    canvas
  );
  
  raf = requestAnimationFrame(frame);
  
  return root;
}
