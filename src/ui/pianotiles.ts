import { h } from './dom';

import { Inputs } from '../io/inputs';
import { PianoView } from './keyboard';
import { playNote } from '../io/audio';

export function pianoTiles(
  inputs: Inputs,
  award: (xp: number) => void,
  back: () => void
) {
  const NAME: Record<number, string> = { 60: 'Do', 62: 'Ré', 64: 'Mi', 65: 'Fa', 67: 'Sol', 69: 'La', 71: 'Si', 72: 'Do' };
  const MELODY = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60];
  // hauteur en interlignes sous la ligne du haut (clé de sol)
  const STAFF_POS: Record<number, number> = { 60: 5, 62: 4.5, 64: 4, 65: 3.5, 67: 3, 69: 2.5, 71: 2, 72: 1.5 };
  const LINE_PX = 76;
  const SPEED0 = 120;

  let score = 0,
    hearts = 5,
    melIdx = 0,
    running = false,
    paused = false;
  let elapsed = 0,
    lastFrame: number | null = null,
    scrollX = 0,
    spawnTimer = 0,
    slow = false;
  let notes: Array<{ midi: number; x: number; hit: boolean; dead: boolean }> = [];
  let rhythmTimer: ReturnType<typeof setInterval> | null = null;
  const icon = (name: string, width: number) => h('img', { src: `noteo/${name}.svg`, alt: '', style: `width:${width}px` }) as HTMLImageElement;

  const btnBack = h('button', {
    onclick: () => { leave(); back(); },
    style: 'background:none;border:0;cursor:pointer;display:flex;align-items:center;gap:6px;white-space:nowrap;color:#9C94AA;font-weight:800;font-size:15px;padding:6px 0;border-radius:12px'
  }, icon('i-back', 24), 'Retour');

  const tempoVal = h('b', {}, '80');
  const tempoBox = h('span', { style: 'display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:900;color:#4C5BD4;background:#EEF0FF;border-radius:99px;padding:4px 10px' }, icon('i-metro', 18), tempoVal);

  const pauseIcon = icon('i-pause', 22);
  const btnPause = h('button', {
    onclick: () => {
      if (!running) return;
      paused = !paused;
      if (paused) lastFrame = null;
      pauseIcon.src = paused ? 'noteo/i-play.svg' : 'noteo/i-pause.svg';
    },
    style: 'background:none;border:0;cursor:pointer;padding:4px;display:flex;align-items:center;position:relative;z-index:9;scale:1.218'
  }, pauseIcon);

  const heartRow = h('span', { style: 'display:inline-flex;gap:2px' });
  const timerEl = h('span', { style: 'font-size:21px;font-weight:900;color:#1F1B2E' }, '0:00');
  const scoreVal = h('span', { style: 'color:#4C5BD4;font-size:22px;font-weight:900;position:relative;z-index:9;translate:-51.4px 45.2px' }, '0');

  const scoreBox = h('div', { style: 'margin-left:auto;display:flex;align-items:center;gap:5px;font-size:15px;font-weight:800;color:#9C94AA;white-space:nowrap' },
    tempoBox, btnPause, heartRow, timerEl, scoreVal
  );

  const topbar = h('div', { style: 'display:flex;align-items:center;gap:4px;padding:10px 8px;flex-shrink:0;background:#fff' },
    btnBack, scoreBox
  );

  const canvas = h('canvas', { style: 'position:absolute;inset:0;width:100%;height:100%' }) as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;

  const rhythmText = h('span', { style: 'display:inline-block;background:rgba(255,255,255,.85);border:2px solid #E6E2F2;border-radius:99px;padding:4px 12px;font-weight:900;font-size:13px;color:#9C94AA' }, 'Do majeur');
  const rhythmBox = h('div', { style: 'position:absolute;top:10px;left:12px;z-index:10;pointer-events:none' }, rhythmText);

  const btnPlay = h('button', {
    onclick: startGame,
    style: 'min-width:200px;font-size:16px;background:#FF9A1F;border:0;color:#fff;border-radius:16px;padding:14px 24px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px'
  }, icon('i-play', 24), 'Jouer');

  const overlay = h('div', { style: 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(251,250,255,.9);z-index:20' },
    h('img', { src: 'noteo/mascot-happy.svg', alt: '', style: 'width:96px' }),
    h('h2', { style: 'font-size:28px;font-weight:900' }, 'Prêt à jouer ?'),
    h('p', { style: 'color:#9C94AA;font-size:15px;text-align:center;max-width:30ch;padding:0 20px' },
      'Les notes glissent sur la portée. Quand une note croise la ligne orange, joue la bonne touche. ',
      h('b', { style: 'color:#D9790A' }, 'La première minute est facile.')
    ),
    btnPlay
  );

  const goImg = h('img', { src: 'noteo/cheer-g.svg', alt: '', style: 'width:120px' }) as HTMLImageElement;
  const goTitle = h('h2', { style: 'font-size:28px;font-weight:900;color:#D9790A' }, 'Bravo !');
  const goStats = h('div', { style: 'font-size:16px;color:#9C94AA' });
  const btnReplay = h('button', {
    onclick: startGame,
    style: 'min-width:200px;font-size:16px;background:#FF9A1F;border:0;color:#fff;border-radius:16px;padding:14px 24px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px'
  }, icon('i-play', 24), 'Rejouer');
  const gameover = h('div', { style: 'display:none;position:absolute;inset:0;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(251,250,255,.92);z-index:30' },
    goImg, goTitle, goStats, btnReplay
  );

  const middle = h('div', { style: 'flex:1;position:relative;overflow:hidden;background:linear-gradient(160deg,#ECEBFB 0%,#FDF3E7 100%)' },
    canvas, rhythmBox, overlay, gameover
  );

  const slowBtn = h('button', {
    onclick: () => {
      slow = !slow;
      slowBtn.textContent = slow ? 'Vitesse normale' : 'Ralentir le tempo';
    },
    style: 'position:absolute;bottom:10px;left:50%;transform:translateX(-50%);z-index:10;white-space:nowrap;background:#fff;border:2px solid #E6E2F2;color:#4C5BD4;border-radius:99px;padding:6px 14px;font-size:13px;font-weight:900;cursor:pointer'
  }, 'Ralentir le tempo');
  middle.insertBefore(slowBtn, overlay);

  const holder = h('div', { class: 'pt-kb' });
  const kbStyle = h('style', {}, '.pt-kb *{font-size:0!important;line-height:0!important}');
  new PianoView(holder, 60, 72, (m) => { playNote(m, 0, 0.6, 0.7); inputs.emit(m); }, 13, (m) => inputs.release(m));
  const kbWrap = h('div', { style: 'flex-shrink:0;background:#fff;padding:6px 14px 8px;border-top:2px solid #E6E2F2' }, kbStyle, holder);

  const root = h('div', { style: 'width:100%;height:calc(100vh - 180px);min-height:520px;display:flex;flex-direction:column' },
    topbar, middle, kbWrap
  );

  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }
  function hitX() { return canvas.width * 0.5; }
  function staffTop() { return canvas.height * 0.30; }
  function lineGap() { return Math.min(canvas.height * 0.062, 46); }
  function yOf(midi: number) { return staffTop() + (4 - STAFF_POS[midi]) * lineGap(); }

  function drawStaff() {
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const top = staffTop(), gap = lineGap(), left = 58;
    ctx.strokeStyle = '#1F1B2E';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(left, top + i * gap);
      ctx.lineTo(W - 14, top + i * gap);
      ctx.stroke();
    }
    const clefSize = gap * 6.4 * 0.895;
    ctx.fillStyle = '#1F1B2E';
    ctx.font = `900 ${clefSize}px serif`;
    ctx.textAlign = 'left';
    ctx.fillText('𝄞', left - 13, top + 3.4 * gap + 17);

    ctx.strokeStyle = '#FF9A1F';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hitX(), top - gap * 0.8);
    ctx.lineTo(hitX(), top + 5.6 * gap);
    ctx.stroke();
    ctx.fillStyle = '#D9790A';
    ctx.beginPath(); ctx.arc(hitX(), top - gap * 0.8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hitX(), top + 5.6 * gap, 5, 0, Math.PI * 2); ctx.fill();

    notes.forEach((n) => {
      if (n.dead) return;
      const sx = n.x - scrollX;
      if (sx < -70 || sx > W + 70) return;
      const y = yOf(n.midi);
      if (n.midi === 60) {
        ctx.strokeStyle = '#1F1B2E';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx - 26, y); ctx.lineTo(sx + 26, y); ctx.stroke();
      }
      if (n.hit) {
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = '#0B7A4E';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(sx, y, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = '#1F1B2E';
      ctx.save();
      ctx.translate(sx, y);
      ctx.rotate(-0.35);
      ctx.beginPath(); ctx.ellipse(0, 0, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1F1B2E';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(17, -42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(17, -42); ctx.quadraticCurveTo(33, -36, 31, -20); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#5B5873';
      ctx.font = '800 12px Nunito,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(NAME[n.midi], sx, y + 26);
    });
  }

  function renderHearts() {
    heartRow.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const dot = h('span', { style: `font-size:14px;color:${i < hearts ? '#D92D3F' : '#E6E2F2'}` }, '♥');
      heartRow.appendChild(dot);
    }
  }

  function startRhythm() {
    stopRhythm();
    rhythmTimer = setInterval(() => {
      if (running && !paused) rhythmText.textContent = 'Do majeur';
    }, 1400);
  }
  function stopRhythm() {
    if (rhythmTimer) clearInterval(rhythmTimer);
    rhythmTimer = null;
  }

  function speed() { return (SPEED0 + Math.min(90, elapsed * 1.4)) * (slow ? 0.6 : 1); }
  function spawnGap() { return Math.max(1.5, 2.1 - elapsed * 0.008) * (slow ? 1.5 : 1); }
  function tempoNow() { return Math.round(80 + Math.min(50, elapsed * 0.7)); }

  function loop(ts: number) {
    if (!running) return;
    if (!root.isConnected) { leave(); return; }
    if (lastFrame === null) lastFrame = ts;
    const dt = paused ? 0 : (ts - lastFrame) / 1000;
    lastFrame = ts;
    if (!paused) {
      elapsed += dt;
      scrollX += speed() * dt;
      spawnTimer += dt;
      if (spawnTimer >= spawnGap()) {
        spawnTimer = 0;
        notes.push({ midi: MELODY[melIdx % MELODY.length], x: scrollX + canvas.width + 40, hit: false, dead: false });
        melIdx++;
      }
      const hx = hitX();
      notes.forEach((n) => {
        if (!n.hit && !n.dead && n.x - scrollX < hx - LINE_PX) {
          n.dead = true;
          loseHeart();
        }
      });
      notes = notes.filter((n) => !n.dead);
      const m = Math.floor(elapsed / 60), s = Math.floor(elapsed % 60);
      timerEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
      tempoVal.textContent = String(tempoNow());
      if (running && elapsed >= 120) endGame();
    }
    drawStaff();
    requestAnimationFrame(loop);
  }

  function loseHeart() {
    hearts = Math.max(0, hearts - 1);
    renderHearts();
    if (hearts === 0) endGame();
  }

  function tryHit(midi: number) {
    if (!running || paused) return;
    const hx = hitX();
    let best: (typeof notes)[number] | null = null;
    let bd = Infinity;
    notes.forEach((n) => {
      if (n.hit || n.dead || n.midi !== midi) return;
      const d = Math.abs(n.x - scrollX - hx);
      if (d < LINE_PX && d < bd) {
        best = n;
        bd = d;
      }
    });
    if (best) {
      const won = best as (typeof notes)[number];
      won.hit = true;
      score += Math.max(10, Math.round(((LINE_PX - bd) / LINE_PX) * 100));
      scoreVal.textContent = String(score);
      setTimeout(() => {
        notes = notes.filter((x) => x !== won);
      }, 400);
    } else {
      loseHeart();
    }
  }

  const off = inputs.on((midi) => {
    if (!root.isConnected) { leave(); return; }
    tryHit(midi);
  });

  function startGame() {
    score = 0; hearts = 5; melIdx = 1; notes = [{ midi: MELODY[0], x: canvas.width * 0.5 + 60, hit: false, dead: false }]; elapsed = 0; lastFrame = null; scrollX = 0; spawnTimer = 0;
    running = true; paused = false;
    scoreVal.textContent = '0'; timerEl.textContent = '0:00'; tempoVal.textContent = '80';
    pauseIcon.src = 'noteo/i-pause.svg';
    renderHearts(); startRhythm();
    overlay.style.display = 'none';
    gameover.style.display = 'none';
    resize();
    requestAnimationFrame(loop);
  }

  function endGame() {
    running = false;
    stopRhythm();
    if (hearts > 0) award(15);
    goImg.src = hearts > 0 ? 'noteo/cheer-g.svg' : 'noteo/oops-g.svg';
    goTitle.textContent = hearts > 0 ? 'Bravo !' : 'Pas de chance…';
    goStats.innerHTML = `Score : <b>${score}</b> &nbsp;·&nbsp; Temps : <b>${timerEl.textContent}</b>`;
    gameover.style.display = 'flex';
  }

  function leave() {
    running = false;
    stopRhythm();
    off();
  }

  window.addEventListener('resize', () => {
    resize();
    if (!running) drawStaff();
  });

  resize();
  renderHearts();
  drawStaff();
  window.setTimeout(() => { resize(); drawStaff(); }, 0);

  return root;
}
