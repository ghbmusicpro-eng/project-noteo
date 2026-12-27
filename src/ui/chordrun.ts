/**
 * Chord Runner: a character runs along a staff; to jump over each obstacle, play the chord shown
 * (MIDI keyboard or computer keyboard), or click its notes (mouse fallback). Difficulty sets speed
 * and grows as you go; chord families are chosen by the player: triads, inversions, 7ths, 9ths.
 */
import { h } from './dom';
import { getLang } from '../i18n/strings';
import { sfx } from './sfx';
import { drawMascot } from './scenery';
import { gameLevel, reportResult } from './tiers';

import { Inputs } from '../io/inputs';
type Fam = 'triad' | 'inv' | 'sev' | 'nine';
const S = {
  en: { title: 'Chord Runner', intro: 'Play the chord to jump over each block. Use a MIDI keyboard, the computer keyboard, or click the right notes.', diff: ['Easy', 'Intermediate', 'Hard'], fams: { triad: 'Triads', inv: 'Inversions', sev: 'Sevenths', nine: 'Ninths' }, start: 'Start', play: 'Play', lives: 'Lives', score: 'Score', over: 'Game over', won: 'Level passed!', again: 'Play again', back: 'Back', bass: 'bass', names: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] },
  fr: { title: 'Chord Runner', intro: 'Joue l’accord pour sauter chaque obstacle. Clavier MIDI, clavier de l’ordinateur, ou clique les bonnes notes.', diff: ['Facile', 'Intermédiaire', 'Difficile'], fams: { triad: 'Triades', inv: 'Renversements', sev: 'Septièmes', nine: 'Neuvièmes' }, start: 'Commencer', play: 'Joue', lives: 'Vies', score: 'Score', over: 'Partie terminée', won: 'Niveau réussi !', again: 'Rejouer', back: 'Retour', bass: 'basse', names: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'] },
  es: { title: 'Chord Runner', intro: 'Toca el acorde para saltar cada obstáculo. Teclado MIDI, teclado del ordenador o haz clic en las notas.', diff: ['Fácil', 'Intermedio', 'Difícil'], fams: { triad: 'Tríadas', inv: 'Inversiones', sev: 'Séptimas', nine: 'Novenas' }, start: 'Empezar', play: 'Toca', lives: 'Vidas', score: 'Puntos', over: 'Fin de la partida', won: '¡Nivel superado!', again: 'Otra vez', back: 'Volver', bass: 'bajo', names: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'] },
};
const tr = () => S[(getLang() as keyof typeof S) in S ? (getLang() as keyof typeof S) : 'en'];

// pitch-class spelling: [letter index, accidental] for each pc, flats for black keys
const SPELL: [number, string][] = [[0, ''], [1, '♭'], [1, ''], [2, '♭'], [2, ''], [3, ''], [4, '♭'], [4, ''], [5, '♭'], [5, ''], [6, '♭'], [6, '']];
const pcName = (pc: number) => { const [l, a] = SPELL[((pc % 12) + 12) % 12]; return tr().names[l] + a; };
const QUAL: Record<Fam, [string, number[]][]> = {
  triad: [['', [0, 4, 7]], ['m', [0, 3, 7]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]]],
  inv: [['', [0, 4, 7]], ['m', [0, 3, 7]]],
  sev: [['maj7', [0, 4, 7, 11]], ['7', [0, 4, 7, 10]], ['m7', [0, 3, 7, 10]], ['m7♭5', [0, 3, 6, 10]]],
  nine: [['maj9', [0, 4, 7, 11, 14]], ['9', [0, 4, 7, 10, 14]], ['m9', [0, 3, 7, 10, 14]]],
};
interface Chord { label: string; pcs: number[]; need: number[]; bass?: number; notes: string }
function makeChord(fams: Fam[], diff: number): Chord {
  const fam = fams[Math.floor(Math.random() * fams.length)];
  const quals = QUAL[fam].slice(0, diff === 0 ? 2 : undefined);
  const [suf, iv] = quals[Math.floor(Math.random() * quals.length)];
  const roots = diff === 0 ? [0, 2, 4, 5, 7, 9, 11] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const root = roots[Math.floor(Math.random() * roots.length)];
  const pcs = iv.map((x) => (root + x) % 12);
  // a ninth chord may leave out its fifth
  const need = fam === 'nine' ? pcs.filter((_, k) => k !== 2) : pcs;
  let label = pcName(root) + suf, bass: number | undefined, order = pcs;
  if (fam === 'inv') { const k = 1 + Math.floor(Math.random() * 2); bass = pcs[k]; label += '/' + pcName(bass); order = [...pcs.slice(k), ...pcs.slice(0, k)]; }
  return { label, pcs, need, bass, notes: order.map(pcName).join(' – ') };
}

export function chordRunner(inputs: Inputs, award: (xp: number) => void, back: () => void): HTMLElement {
  const L = tr();
  let diff = [0, 0, 1, 1, 2, 2][gameLevel(4) - 1];
  const fams = new Set<Fam>((['triad', 'inv', 'sev', 'nine'] as Fam[]).slice(0, Math.max(1, gameLevel(4) - 2)));
  const root = h('div', { class: 'cr page' });
  const setup = () => {
    const famBtns = (Object.keys(L.fams) as Fam[]).map((f) => h('button', { class: 'pill' + (fams.has(f) ? ' on' : ''), 'aria-pressed': String(fams.has(f)), onclick: (e: Event) => { if (fams.has(f) && fams.size > 1) fams.delete(f); else fams.add(f); (e.currentTarget as HTMLElement).classList.toggle('on', fams.has(f)); } }, L.fams[f]));
    const diffBtns = L.diff.map((d, i) => h('button', { class: 'pill' + (i === diff ? ' on' : ''), onclick: () => { diff = i; setup(); } }, d));
    root.replaceChildren(h('h2', {}, L.title), h('p', { class: 'dim' }, L.intro), h('div', { class: 'row' }, ...diffBtns), h('div', { class: 'row' }, ...famBtns),
      h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: game }, '▶ ' + L.start), h('button', { onclick: back }, L.back)));
  };
  const game = () => {
    const W = 900, H = 260, GROUND = 210, RX = 120;
    const cv = h('canvas', { class: 'cr-canvas', width: W, height: H, 'aria-label': L.title }) as HTMLCanvasElement;
    const ctx = cv.getContext('2d')!;
    const target = h('div', { class: 'cr-target' }), hud = h('div', { class: 'cr-hud' }), opts = h('div', { class: 'cr-opts' });
    root.replaceChildren(h('div', { class: 'cr-top' }, hud, target), cv, opts);
    const kid = document.documentElement.classList.contains('kid');
    const col = kid ? { bg: '#D9F5C9', ink: '#1e1b2e', run: '#FF6B57', block: '#4D8DFF' } : { bg: '#F4F5F1', ink: '#15171A', run: '#C93C0E', block: '#15171A' };
    const lv = gameLevel(4), MAX = [5, 4, 3, 3, 3, 2][lv - 1];
    let dist = 0, speed = [90, 110, 150, 180, 200, 260][lv - 1] * [0.85, 1, 1.15][diff], lives = MAX, score = 0, jumpT = -1, last = performance.now(), raf = 0, ended = false, flash = 0;
    const GOAL = [6, 8, 10, 12, 15, 15][lv - 1];
    const obs: { x: number; chord: Chord; done: boolean; hit: boolean }[] = [];
    const spawn = (x: number) => obs.push({ x, chord: makeChord([...fams], diff), done: false, hit: false });
    spawn(W + 80); spawn(W + 80 + 380);
    const held = new Set<number>();
    const next = () => obs.find((o) => !o.done);
    const showTarget = () => {
      const o = next();
      target.replaceChildren(h('small', {}, L.play), h('b', {}, o ? o.chord.label : ''));
      hud.textContent = `${L.score} ${score}/${GOAL}   ${L.lives} ${'♥'.repeat(lives)}${'♡'.repeat(MAX - lives)}`;
      if (!o) return;
      const wrongs = [makeChord([...fams], diff), makeChord([...fams], diff)].filter((c) => c.notes !== o.chord.notes);
      opts.replaceChildren(...[o.chord, ...wrongs].sort(() => Math.random() - 0.5).map((c) => h('button', { class: 'cr-opt', onclick: () => (c === o.chord ? clear(o) : miss()) }, c.notes)));
    };
    const clear = (o: (typeof obs)[number]) => { if (o.done || ended) return; o.done = true; score++; jumpT = 0; sfx('right', 0.6); speed *= 1.04; showTarget(); };
    const miss = () => {
      if (ended) return;
      flash = 0.3; sfx('wrong', 0.6);
      // no trying every answer in a row
      const buttons = opts.querySelectorAll('button');
      buttons.forEach((b) => (b.disabled = true));
      setTimeout(() => buttons.forEach((b) => (b.disabled = false)), 1500);
    };
    const tryChord = () => {
      const o = next(); if (!o || o.x - RX > 520) return;
      const pcs = new Set([...held].map((m) => m % 12));
      const ok = o.chord.need.every((p) => pcs.has(p)) && (o.chord.bass === undefined || Math.min(...held) % 12 === o.chord.bass);
      if (ok) clear(o);
    };
    const offOn = inputs.on((m) => { held.add(m); tryChord(); });
    const offOff = inputs.onOff((m) => held.delete(m));
    const stop = () => { ended = true; cancelAnimationFrame(raf); offOn(); offOff(); };
    const end = () => {
      stop();
      const won = score >= GOAL;
      if (won) sfx('level-passed'); else sfx('wrong');
      award(score * 5 + (won ? 30 : 0));
      reportResult(won, 4);
      root.replaceChildren(h('div', { class: 'lv-end' }, h('div', { class: 'lv-stars' }, won ? '★★★' : score >= 8 ? '★★☆' : score >= 4 ? '★☆☆' : '☆☆☆'), h('h2', {}, won ? L.won : L.over), h('p', {}, `${L.score} ${score}/${GOAL}`), h('div', { class: 'lv-xp big' }, `+${score * 5 + (won ? 30 : 0)} XP`),
        h('div', { class: 'row' }, h('button', { class: 'primary big', onclick: game }, L.again), h('button', { onclick: setup }, L.back))));
    };
    const frame = (now: number) => {
      if (!root.isConnected) return stop();
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (const o of obs) o.x -= speed * dt;
      dist += speed * dt;
      for (const o of obs) if (!o.done && o.x < RX + 10) { o.done = true; o.hit = true; lives--; flash = 0.4; sfx('wrong', 0.6); showTarget(); }
      if (obs.length && obs[0].x < -60) obs.shift();
      const lastO = obs[obs.length - 1];
      if (score + obs.filter((o) => !o.done).length < GOAL && (!lastO || lastO.x < W - 300)) spawn(W + 60);
      if (lives <= 0 || score >= GOAL) return end();
      if (jumpT >= 0) { jumpT += dt / 0.7; if (jumpT >= 1) jumpT = -1; }
      flash = Math.max(0, flash - dt);
      // draw: background staff, ground, runner (a note-head character), blocks with chord labels
      ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(21,23,26,.2)'; ctx.lineWidth = 1;
      for (let k = 0; k < 5; k++) { const y = GROUND - 64 + k * 14; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(21,23,26,.35)';
      for (let x = -((dist * 0.6) % 160); x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, GROUND - 64); ctx.lineTo(x, GROUND - 8); ctx.stroke(); }
      if (flash > 0) { ctx.fillStyle = 'rgba(229,72,77,.25)'; ctx.fillRect(0, 0, W, H); }
      const y = GROUND - 26 - (jumpT >= 0 ? Math.sin(jumpT * Math.PI) * 110 : 0), bob = jumpT < 0 ? Math.sin(now / 90) * 2 : 0;
      drawMascot(ctx, RX, y + bob, 20, flash > 0);
      for (const o of obs) {
        ctx.fillStyle = o.hit ? '#e5484d' : o.done ? 'rgba(21,23,26,.25)' : col.block;
        ctx.fillRect(o.x - 14, GROUND - 46, 28, 46);
        if (!o.done) { ctx.fillStyle = col.ink; ctx.font = '700 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(o.chord.label, o.x, GROUND - 58); }
      }
      raf = requestAnimationFrame(frame);
    };
    showTarget();
    raf = requestAnimationFrame(frame);
  };
  setup();
  return root;
}
