import { h } from './dom';

import { Inputs } from '../io/inputs';
import { PianoView } from './keyboard';
import { playNote } from '../io/audio';

export function pianoTiles(
  inputs: Inputs,
  award: (xp: number) => void,
  back: () => void
) {
  const NOTE_NAMES = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  const MIDIS = [60, 62, 64, 65, 67, 69, 71, 72];
  const MELODY = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60, 64, 67, 64, 60, 62];

  let score = 0,
    hearts = 5,
    melIdx = 0,
    running = false,
    paused = false,
    slow = false;
  let elapsed = 0,
    lastFrame: number | null = null,
    lastSpawn = -99;
  let notes: Array<{
    midi: number;
    x: number;
    y: number;
    label: string;
    hit: boolean;
    miss: boolean;
  }> = [];

  const BASE_SPEED = 110,
    SLOW_SPEED = 65,
    BASE_INTERVAL = 1.7;

  const screen = h('div', { id: 'pt-screen', style: 'width:100%;height:100%;display:flex;flex-direction:column;background:#FBFAFF;color:#1F1B2E;font-family:Nunito,sans-serif' });

  const topbar = h('div', { style: 'display:flex;align-items:center;gap:14px;padding:10px 22px;flex-shrink:0' },
    h('button', { onclick: () => { leave(); back(); }, style: 'background:none;border:0;cursor:pointer;display:flex;align-items:center;gap:6px;color:#9C94AA;font-weight:800;font-size:15px;padding:6px 10px;border-radius:12px' }, '← Retour'),
    h('h1', { style: 'font-size:20px;font-weight:900;color:#4C5BD4;letter-spacing:-.01em;flex:1;text-align:center' }, 'Piano Tiles'),
    h('div', { style: 'display:flex;align-items:center;gap:10px;font-size:16px;font-weight:800;color:#9C94AA' },
      'Score ',
      h('span', { id: 'pt-score', style: 'color:#4C5BD4;font-size:22px' }, '0'),
      h('span', { id: 'pt-timer', style: 'font-size:22px;font-weight:900;color:#1F1B2E;margin-left:16px' }, '0:00')
    )
  );

  const canvas = h('canvas', { id: 'pt-canvas', style: 'width:100%;height:100%;display:block' }) as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;

  const overlay = h('div', { id: 'pt-overlay', style: 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(251,250,255,.88);z-index:20' },
    h('img', { src: 'noteo/mascot-happy.svg', alt: '', style: 'width:100px' }),
    h('h2', { style: 'font-size:30px;font-weight:900;color:#1F1B2E' }, 'Prêt à jouer ?'),
    h('p', { style: 'color:#9C94AA;font-size:16px;text-align:center;max-width:30ch' },
      'Une note descend, tu appuies sur la bonne touche. ',
      h('b', { style: 'color:#D97706' }, 'La première minute est facile.')
    ),
    h('button', {
      id: 'pt-play',
      onclick: startGame,
      style: 'min-width:200px;font-size:17px;background:#FF9A1F;border:0;color:#fff;border-radius:16px;padding:14px 24px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px'
    }, '▶ Jouer')
  );

  const gameover = h('div', { id: 'pt-gameover', style: 'display:none;position:absolute;inset:0;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(251,250,255,.92);z-index:30' },
    h('img', { id: 'pt-go-img', src: 'noteo/cheer-g.svg', alt: '', style: 'width:120px' }),
    h('h2', { id: 'pt-go-title', style: 'font-size:32px;font-weight:900;color:#D97706' }, 'Bravo !'),
    h('div', { id: 'pt-go-stats', style: 'font-size:17px;color:#9C94AA' }),
    h('button', {
      id: 'pt-replay',
      onclick: startGame,
      style: 'min-width:200px;font-size:17px;background:#FF9A1F;border:0;color:#fff;border-radius:16px;padding:14px 24px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px'
    }, '▶ Rejouer')
  );

  const middle = h('div', { style: 'flex:1;position:relative;overflow:hidden;background:#fff' },
    canvas,
    overlay,
    gameover
  );

  const holder = h('div', {});
  new PianoView(holder, 60, 72, (m) => { playNote(m, 0, 0.6, 0.7); inputs.emit(m); }, 13, (m) => inputs.release(m));
  const kbWrap = h('div', { style: 'flex-shrink:0;background:#fff;padding:8px 18px 10px;border-top:2px solid #E6E2F2' }, holder);

  const root = h('div', { style: 'width:100%;height:calc(100vh - 180px);min-height:520px;display:flex;flex-direction:column' },
    topbar,
    middle,
    kbWrap
  );

  function noteName(midi: number): string {
    const i = MIDIS.indexOf(midi);
    return NOTE_NAMES[i < 0 ? 0 : i];
  }

  function hitY(): number {
    return canvas.height * 0.94;
  }

  function staffY(i: number): number {
    return (canvas.height * 0.1) + (i * canvas.height * 0.045);
  }

  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }

  function draw() {
    const W = canvas.width,
      H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    ctx.strokeStyle = '#1F1B2E';
    ctx.lineWidth = 1.5;
    ctx.font = `${H * 0.045 * 5.5}px serif`;
    ctx.fillStyle = '#1F1B2E';
    ctx.textAlign = 'left';
    ctx.fillText('𝄞', 18, staffY(4) + H * 0.015);

    for (let i = 0; i < 5; i++) {
      const y = staffY(i);
      ctx.beginPath();
      ctx.moveTo(70, y);
      ctx.lineTo(W - 16, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#FFC800';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(70, hitY());
    ctx.lineTo(W - 16, hitY());
    ctx.stroke();
    ctx.setLineDash([]);

    notes.forEach((n) => {
      if (n.miss) return;
      const ny = n.y;
      const x = n.x;
      if (n.hit) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#0B7A4E';
        ctx.beginPath();
        ctx.arc(x, ny, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = '#1F1B2E';
      ctx.beginPath();
      ctx.ellipse(x, ny, 12, 9, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1F1B2E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 12, ny);
      ctx.lineTo(x + 12, ny - 34);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 12, ny - 34);
      ctx.quadraticCurveTo(x + 26, ny - 30, x + 24, ny - 18);
      ctx.stroke();
      ctx.fillStyle = '#5B5873';
      ctx.font = '800 13px Nunito,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.label, x, ny + 26);
    });
  }

  function spawn() {
    const midi = MELODY[melIdx % MELODY.length];
    melIdx++;
    const W = canvas.width;
    notes.push({
      midi,
      x: 100 + Math.random() * (W - 220),
      y: -30,
      label: noteName(midi),
      hit: false,
      miss: false
    });
  }

  function loseHeart() {
    hearts = Math.max(0, hearts - 1);
    renderHearts();
    if (hearts === 0) endGame(false);
  }

  function renderHearts() {
    const scoreEl = document.getElementById('pt-score');
    if (scoreEl) {
      scoreEl.textContent = score.toString();
    }
  }

  function loop(ts: number) {
    if (!running) return;
    if (!root.isConnected) { leave(); return; }
    if (lastFrame === null) lastFrame = ts;
    const dt = paused ? 0 : (ts - lastFrame) / 1000;
    lastFrame = ts;
    if (!paused) elapsed += dt;

    const speed = slow ? SLOW_SPEED : BASE_SPEED;
    const interval = slow ? BASE_INTERVAL * 1.5 : BASE_INTERVAL;
    if (elapsed - lastSpawn > interval) {
      lastSpawn = elapsed;
      spawn();
    }

    const hy = hitY();
    notes.forEach((n) => {
      if (n.hit || n.miss) return;
      n.y += speed * dt;
      if (n.y > hy + 30) {
        n.miss = true;
        loseHeart();
      }
    });
    notes = notes.filter((n) => n.y < canvas.height + 60);

    const m = Math.floor(elapsed / 60);
    const s = Math.floor(elapsed % 60);
    const timerEl = document.getElementById('pt-timer');
    if (timerEl) {
      timerEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
    }
    draw();
    requestAnimationFrame(loop);
  }

  function tryHit(midi: number) {
    if (!running || paused) return;
    const hy = hitY(),
      win = 70;
    let best = notes.find((n) => !n.hit && !n.miss && n.midi === midi && Math.abs(n.y - hitY()) < win) ?? null,
      bd = Infinity;
    notes.forEach((n) => {
      if (n.hit || n.miss || n.midi !== midi) return;
      const d = Math.abs(n.y - hy);
      if (d < win && d < bd) {
        if (!best || d < bd) {
          best = n;
          bd = d;
        }
      }
    });
    if (best) {
      best.hit = true;
      score += Math.max(10, Math.round(((win - bd) / win) * 100));
      renderHearts();
      setTimeout(() => {
        notes = notes.filter((x) => x !== best);
      }, 350);
    } else {
      loseHeart();
    }
  }

  function startGame() {
    score = 0;
    hearts = 5;
    melIdx = 0;
    notes = [];
    elapsed = 0;
    lastSpawn = -99;
    lastFrame = null;
    running = true;
    paused = false;
    slow = false;
    renderHearts();
    const overlayEl = document.getElementById('pt-overlay');
    const gameoverEl = document.getElementById('pt-gameover');
    if (overlayEl) overlayEl.style.display = 'none';
    if (gameoverEl) gameoverEl.style.display = 'none';
    resize();
    requestAnimationFrame(loop);
  }

  function endGame(won: boolean) {
    running = false;
    const goImg = document.getElementById('pt-go-img');
    const goTitle = document.getElementById('pt-go-title');
    const goStats = document.getElementById('pt-go-stats');
    const gameoverEl = document.getElementById('pt-gameover');
    if (goImg) goImg.setAttribute('src', won || hearts > 0 ? 'noteo/cheer-g.svg' : 'noteo/oops-g.svg');
    if (goTitle) goTitle.textContent = hearts > 0 ? 'Bravo !' : 'Pas de chance…';
    if (goStats) goStats.innerHTML = `Score final : <b>${score}</b> &nbsp;·&nbsp; Temps : <b>${(document.getElementById('pt-timer') as HTMLElement)?.textContent || '0:00'}</b>`;
    if (gameoverEl) gameoverEl.style.display = 'flex';
  }

  const off = inputs.on((midi) => {
    if (!root.isConnected) { leave(); return; }
    tryHit(midi);
  });

  function leave() {
    running = false;
    off();
    clearInterval(timeoutId);
  }

  const slowBtn = h('button', {
    id: 'pt-slow',
    style: 'margin:0 14px;background:#F3F1F8;border:2px solid #E6E2F2;color:#4C5BD4;border-radius:14px;padding:10px 14px;font-size:13px;font-weight:900;cursor:pointer;width:calc(100% - 28px)',
    onclick: () => {
      slow = !slow;
      slowBtn.classList.toggle('active', slow);
      slowBtn.textContent = slow ? 'Vitesse normale' : 'Ralentir le tempo';
    }
  }, 'Ralentir le tempo');

  const slowWrap = h('div', { style: 'display:flex;justify-content:center;padding:6px 0 10px' }, slowBtn);
  topbar.after(slowWrap);

  const pauseBtn = h('button', {
    style: 'background:none;border:0;cursor:pointer;padding:4px;display:flex;margin-left:auto',
    onclick: () => {
      if (!running) return;
      paused = !paused;
      if (paused) lastFrame = null;
    }
  }, '⏸');

  const scoreBox = topbar.querySelector('div:last-child');
  if (scoreBox) scoreBox.prepend(pauseBtn);

  const timeoutId = setInterval(() => {
    if (running && !paused && elapsed >= 120) endGame(true);
  }, 500);

  window.addEventListener('resize', () => {
    resize();
    if (!running) draw();
  });

  resize();
  renderHearts();
  draw();

  return root;
}
