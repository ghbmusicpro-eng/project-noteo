/**
 * Note Crossing: the mascot crosses a landscape of meadows and roads. Each correct theory answer
 * is one hop forward; on a road, cars keep coming, so think fast. A wrong answer explains the
 * theory and keeps you where you are. Options: topics (intervals, chords, scales, key
 * signatures) and difficulty (traffic speed + harder questions). 20 rows to win.
 */
import { h } from './dom';
import { getLang } from '../i18n/strings';
import { sfx } from './sfx';
import { drawMascot, isKid } from './scenery';
import { makeQuiz, type Lang, type Topic, type Quiz } from '../core/theory-quiz';
import { gameLevel, reportResult, tierText } from './tiers';

const C = {
  en: { title: 'Note Crossing', how: 'How to play: each right answer makes the note hop one row forward. Roads have traffic, so answer fast while you stand on one! A wrong answer shows the explanation and you stay put. Reach row 20 to win. Keys 1–4 also answer.', learn: 'You train: reading intervals, building chords, major scales and key signatures, with an explanation for every mistake.', topics: { intervals: 'Intervals', chords: 'Chords', scales: 'Scales', keys: 'Key signatures' }, diff: ['Easy', 'Intermediate', 'Hard'], start: '▶ Start', back: 'Back', row: 'Row', lives: 'Lives', won: 'You crossed!', over: 'Ouch! Try again', again: 'Play again', why: 'Why:' },
  fr: { title: 'Traversée des notes', how: 'Comment jouer : chaque bonne réponse fait avancer la note d’une rangée. Sur les routes il y a des voitures : réponds vite quand tu es dessus ! Une mauvaise réponse affiche l’explication et tu restes sur place. Atteins la rangée 20 pour gagner. Les touches 1 à 4 répondent aussi.', learn: 'Tu travailles : les intervalles, la construction des accords, les gammes majeures et les armures, avec une explication à chaque erreur.', topics: { intervals: 'Intervalles', chords: 'Accords', scales: 'Gammes', keys: 'Armures' }, diff: ['Facile', 'Intermédiaire', 'Difficile'], start: '▶ Commencer', back: 'Retour', row: 'Rangée', lives: 'Vies', won: 'Traversée réussie !', over: 'Aïe ! Réessaie', again: 'Rejouer', why: 'Pourquoi :' },
  es: { title: 'Cruce de notas', how: 'Cómo jugar: cada respuesta correcta hace avanzar la nota una fila. En las carreteras hay coches: ¡responde rápido cuando estés en una! Una respuesta incorrecta muestra la explicación y te quedas quieto. Llega a la fila 20 para ganar. Las teclas 1–4 también responden.', learn: 'Practicas: intervalos, construcción de acordes, escalas mayores y armaduras, con una explicación en cada error.', topics: { intervals: 'Intervalos', chords: 'Acordes', scales: 'Escalas', keys: 'Armaduras' }, diff: ['Fácil', 'Intermedio', 'Difícil'], start: '▶ Empezar', back: 'Volver', row: 'Fila', lives: 'Vidas', won: '¡Lo cruzaste!', over: '¡Ay! Inténtalo otra vez', again: 'Otra vez', why: 'Por qué:' },
};
const lang = (): Lang => (['en', 'fr', 'es'].includes(getLang()) ? getLang() : 'en') as Lang;

export function noteCrossing(award: (xp: number) => void, back: () => void): HTMLElement {
  const L = C[lang()];
  let diff = [0, 0, 1, 1, 2, 2][gameLevel(0) - 1];
  const goalOf = () => [8, 12, 16, 20, 20, 24][gameLevel(0) - 1];
  const topics = new Set<Topic>(['intervals', 'chords']);
  const root = h('div', { class: 'gm-game xc' });
  const setup = () => {
    root.replaceChildren(h('div', { class: 'gm-head' }, h('button', { onclick: back, 'aria-label': L.back }, '✕'), h('b', {}, L.title)),
      h('div', { class: 'gm-explain' }, h('p', {}, L.how.replace('20', String(goalOf()))), h('p', {}, L.learn)),
      h('div', { class: 'row' }, ...L.diff.map((d, i) => h('button', { class: 'pill' + (i === diff ? ' on' : ''), onclick: () => { diff = i; setup(); } }, d))),
      h('div', { class: 'row' }, ...(Object.keys(L.topics) as Topic[]).map((tp) => h('button', { class: 'pill' + (topics.has(tp) ? ' on' : ''), 'aria-pressed': String(topics.has(tp)), onclick: () => { if (topics.has(tp) && topics.size > 1) topics.delete(tp); else topics.add(tp); setup(); } }, L.topics[tp]))),
      h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: game }, L.start), h('button', { onclick: back }, L.back)));
  };
  const game = () => {
    const lv = gameLevel(0), MAX = [5, 4, 3, 3, 3, 2][lv - 1];
    const W = 900, H = 480, LANE = 64, GOAL = goalOf();
    const cv = h('canvas', { class: 'cr-canvas', width: W, height: H, 'aria-label': L.title }) as HTMLCanvasElement;
    const ctx = cv.getContext('2d')!;
    const hud = h('div', { class: 'cr-hud' }), prompt = h('div', { class: 'xc-q' }), opts = h('div', { class: 'cr-opts' }), why = h('div', { class: 'xc-why', role: 'status' });
    root.replaceChildren(h('div', { class: 'cr-top' }, h('button', { onclick: () => { stop(); setup(); }, 'aria-label': L.back }, '✕'), hud), cv, prompt, opts, why);
    const speed = [55, 85, 120][diff], density = [0.5, 0.62, 0.72][diff];
    // lane 0 and every few lanes are meadows (safe); others are roads
    const lanes = Array.from({ length: GOAL + 8 }, (_, i) => i === 0 || i % 4 === 0 || i >= GOAL ? { road: false, cars: [] as { x: number; w: number; c: string }[], v: 0 } : { road: true, cars: [] as { x: number; w: number; c: string }[], v: (i % 2 ? 1 : -1) * speed * (0.8 + Math.random() * 0.6) });
    const CAR = isKid() ? ['#4D8DFF', '#FFB020', '#9B5DE5', '#2FBF71'] : ['#15171A', '#C93C0E', '#1E5A4C', '#5B6067'];
    for (const ln of lanes) if (ln.road) for (let x = 0; x < W + 400; x += 230 + Math.random() * 150) if (Math.random() < density) ln.cars.push({ x, w: 70 + Math.random() * 50, c: CAR[Math.floor(Math.random() * CAR.length)] });
    let row = 0, shown = 0, lives = MAX, safeT = 0, hop = 0, last = performance.now(), raf = 0, ended = false, q: Quiz;
    const PX = W / 2;
    const ask = () => {
      q = makeQuiz([...topics][Math.floor(Math.random() * topics.size)], lang(), diff);
      prompt.textContent = q.prompt;
      opts.replaceChildren(...q.options.map((o, i) => h('button', { class: 'cr-opt', onclick: () => answer(o) }, `${i + 1}. ${o}`)));
      hud.textContent = `${L.row} ${row}/${GOAL}   ${L.lives} ${'♥'.repeat(lives)}${'♡'.repeat(MAX - lives)}   ${tierText().level} ${lv}/6`;
    };
    const answer = (o: string) => {
      if (ended) return;
      if (o === q.answer) { sfx('right', 0.55); why.textContent = ''; row++; hop = 1; if (row >= GOAL) return end(true); }
      else { sfx('wrong', 0.55); why.replaceChildren(h('b', {}, L.why + ' '), q.explain); }
      ask();
    };
    const key = (e: KeyboardEvent) => { const n = +e.key; if (n >= 1 && n <= q.options.length) answer(q.options[n - 1]); };
    window.addEventListener('keydown', key);
    const stop = () => { ended = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', key); };
    const end = (won: boolean) => {
      stop();
      if (won) sfx('level-passed');
      const xp = row * 5 + (won ? 40 : 0);
      award(xp);
      reportResult(won, 0);
      root.replaceChildren(h('div', { class: 'lv-end' }, h('div', { class: 'lv-stars' }, won ? (lives === MAX ? '★★★' : lives === MAX - 1 ? '★★☆' : '★☆☆') : '☆☆☆'), h('h2', {}, won ? L.won : L.over), h('p', {}, `${L.row} ${row}/${GOAL}`), h('div', { class: 'lv-xp big' }, `+${xp} XP`),
        h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: game }, L.again), h('button', { onclick: setup }, L.back))));
    };
    const kid = isKid();
    const P = kid ? { grass: '#8EDB7A', grass2: '#7BD36A', road: '#5B6170', line: '#FFE08A', tree: '#2FAE5B', flower: '#FF6B57' } : { grass: '#C5D1BE', grass2: '#B9C7B0', road: '#4A4F57', line: '#E9E4D6', tree: '#4E6B57', flower: '#C93C0E' };
    const frame = (now: number) => {
      if (!root.isConnected) return stop();
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (const ln of lanes) for (const c of ln.cars) { c.x += ln.v * dt; if (ln.v > 0 && c.x > W + 120) c.x -= W + 360; if (ln.v < 0 && c.x < -240) c.x += W + 360; }
      shown += (row - shown) * Math.min(1, dt * 10);
      hop = Math.max(0, hop - dt * 4);
      safeT = Math.max(0, safeT - dt);
      // collision on the current row
      const ln = lanes[row];
      if (ln.road && safeT <= 0 && ln.cars.some((c) => PX > c.x - 14 && PX < c.x + c.w + 14)) {
        lives--; sfx('wrong', 0.6); safeT = 1.6;
        while (row > 0 && lanes[row].road) row--; // back to the last meadow
        ask();
        if (lives <= 0) return end(false);
      }
      // draw lanes from the camera: the player sits near the bottom
      const base = H - 90 + shown * LANE;
      for (let i = 0; i < lanes.length; i++) {
        const y = base - i * LANE; if (y < -LANE || y > H) continue;
        const l = lanes[i];
        ctx.fillStyle = l.road ? P.road : i % 2 ? P.grass : P.grass2; ctx.fillRect(0, y - LANE / 2, W, LANE);
        if (l.road) { ctx.strokeStyle = P.line; ctx.setLineDash([22, 18]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
          for (const c of l.cars) { ctx.fillStyle = c.c; ctx.beginPath(); ctx.roundRect(c.x, y - 20, c.w, 40, 10); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.75)'; const fx = l.v > 0 ? c.x + c.w - 22 : c.x + 8; ctx.fillRect(fx, y - 14, 14, 28); } }
        else { for (let k = 0; k < 5; k++) { const tx = (k * 211 + i * 97) % W; if (Math.abs(tx - PX) < 60) continue; ctx.fillStyle = P.tree; ctx.beginPath(); ctx.arc(tx, y - 4, 14, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = P.flower; ctx.beginPath(); ctx.arc(tx + 24, y + 12, 4, 0, Math.PI * 2); ctx.fill(); } }
        if (i === GOAL) { ctx.fillStyle = '#F2B705'; ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★ ' + L.row + ' ' + GOAL + ' ★', PX, y + 8); }
      }
      const py = H - 90 - Math.sin(hop * Math.PI) * 18;
      if (!(safeT > 0 && Math.floor(now / 120) % 2)) drawMascot(ctx, PX, py + 6, 16, safeT > 1.2);
      raf = requestAnimationFrame(frame);
    };
    ask();
    raf = requestAnimationFrame(frame);
  };
  setup();
  return root;
}
