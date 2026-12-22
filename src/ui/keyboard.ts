import { HandStage } from './hand3d';
/** On-screen piano (SVG-less, DOM based) with highlight, pressed and mistake states. */
const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** One colour per pitch class so pressed keys show which note they are. */
const PC_COLORS = ['#ff6b57', '#ff8a4c', '#ffb020', '#d7c200', '#2fbf71', '#20b2aa', '#2aa6d6', '#4d8dff', '#7a6bff', '#a259e6', '#ff6fa8', '#ff5c8a'];
const LETTER = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FINGER_LEN = [0, 46, 64, 72, 64, 50];
const NS = 'http://www.w3.org/2000/svg';
export interface HandPress { midi: number; finger: number }

export class PianoView {
  el: HTMLElement;
  wrap: HTMLElement;
  private vp: HTMLElement;
  private offIdx = 0;
  private get offset() { return this.offIdx * this.wpxFull(); }
  private visWhites = 21;
  private stage: HandStage | null = null;
  private badgeEls: HTMLElement[] = [];
  private keys = new Map<number, HTMLElement>();
  private whites: number[] = [];
  private overlay: HTMLElement | null = null;
  private hands: Record<'R' | 'L', SVGSVGElement | null> = { R: null, L: null };
  handsOn = false;
  private sig: Record<string, string> = {};
  private pointerDown = new Set<number>();
  constructor(parent: HTMLElement, public low = 21, public high = 108, private onPress?: (midi: number) => void, private windowSemis = 88, private onRelease?: (midi: number) => void) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'pianowrap';
    this.vp = document.createElement('div');
    this.vp.className = 'pianovp';
    this.el = document.createElement('div');
    this.el.className = 'piano';
    const whites: number[] = [];
    for (let m = low; m <= high; m++) if (!BLACK.has(m % 12)) whites.push(m);
    this.whites = whites;
    let vis = 0; for (let m = low; m < low + windowSemis; m++) if (!BLACK.has(m % 12)) vis++;
    this.visWhites = Math.min(whites.length, Math.max(8, vis));
    this.el.style.width = (whites.length / this.visWhites) * 100 + '%';
    const ww = 100 / whites.length;
    whites.forEach((m, i) => {
      const k = document.createElement('div');
      k.className = 'key white';
      k.style.left = i * ww + '%'; k.style.width = ww + '%';
      if (m % 12 === 0) k.innerHTML = `<span>C${Math.floor(m / 12) - 1}</span>`;
      this.bind(k, m);
      this.el.appendChild(k); this.keys.set(m, k);
    });
    for (let m = low; m <= high; m++) {
      if (!BLACK.has(m % 12)) continue;
      const i = whites.indexOf(m - 1);
      if (i < 0) continue;
      const k = document.createElement('div');
      k.className = 'key black';
      k.style.left = (i + 1) * ww - ww * 0.3 + '%'; k.style.width = ww * 0.6 + '%';
      this.bind(k, m);
      this.el.appendChild(k); this.keys.set(m, k);
    }
    this.vp.appendChild(this.el);
    this.wrap.appendChild(this.vp);
    parent.appendChild(this.wrap);
  }
  private wpxFull() { return (this.el.clientWidth || 800) / this.whites.length; }
  /** Slides the keyboard so the given pitch range is centred (the full 88 keys stay available). */
  private startMidi = -1;
  focus(minMidi: number, maxMidi: number) {
    const wpx = this.wpxFull();
    if (this.startMidi >= 0 && minMidi >= this.startMidi && maxMidi <= this.startMidi + this.windowSemis - 1) return;
    const center = (minMidi + maxMidi) / 2;
    let startMidi = Math.round(center - this.windowSemis / 2);
    startMidi = Math.max(this.low, Math.min(this.high - this.windowSemis, startMidi));
    this.startMidi = startMidi;
    let idx = this.whites.findIndex((w) => w >= startMidi); if (idx < 0) idx = 0;
    idx = Math.min(idx, this.whites.length - this.visWhites);
    this.offIdx = idx;
    this.el.style.transform = `translateX(${(-idx / this.whites.length) * 100}%)`;
    this.sig = {};
  }
  private bind(k: HTMLElement, m: number) {
    k.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pointerDown.add(m); this.onPress?.(m); });
    const up = () => { if (this.pointerDown.delete(m)) { this.onRelease?.(m); this.release(m); } };
    k.addEventListener('pointerup', up);
    k.addEventListener('pointerleave', up);
    k.addEventListener('pointercancel', up);
    window.addEventListener('pointerup', up);
  }
  static name(m: number) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  mark(midis: Iterable<number>, cls: 'expect' | 'demo' | 'ok' | 'bad' | 'down') {
    const set = new Set(midis);
    for (const [m, k] of this.keys) k.classList.toggle(cls, set.has(m));
  }
  flash(m: number, cls: 'ok' | 'bad' | 'down', ms = 250) {
    const k = this.keys.get(m);
    if (!k) return;
    k.classList.add(cls);
    setTimeout(() => k.classList.remove(cls), ms);
  }
  /** Key goes down: coloured by pitch class and labelled with the note name, until `release`. */
  press(m: number) {
    const k = this.keys.get(m);
    if (!k) return;
    k.style.setProperty('--kc', PC_COLORS[m % 12]);
    k.classList.add('held');
    let lab = k.querySelector('.klabel') as HTMLElement | null;
    if (!lab) { lab = document.createElement('i'); lab.className = 'klabel'; k.appendChild(lab); }
    lab.textContent = LETTER[m % 12];
  }
  release(m: number) {
    const k = this.keys.get(m);
    if (!k) return;
    k.classList.remove('held');
    k.querySelector('.klabel')?.remove();
  }
  releaseAll() { for (const m of this.keys.keys()) this.release(m); }

  // ---- hands overlay -------------------------------------------------------
  setHandsEnabled(on: boolean) {
    this.handsOn = on;
    this.wrap.parentElement?.classList.toggle('withhands', on);
    if (!on) this.hideHands();
  }
  private xOf(m: number, wpx: number): number {
    if (!BLACK.has(m % 12)) return (this.whites.indexOf(m) + 0.5) * wpx;
    return (this.whites.indexOf(m - 1) + 1) * wpx;
  }
  private ensureHand(h: 'R' | 'L', wpx: number): SVGSVGElement {
    if (!this.overlay) { this.overlay = document.createElement('div'); this.overlay.className = 'handsov'; this.wrap.appendChild(this.overlay); }
    let svg = this.hands[h];
    if (svg && svg.dataset.wpx === String(Math.round(wpx))) return svg;
    svg?.remove();
    svg = document.createElementNS(NS, 'svg') as SVGSVGElement;
    svg.setAttribute('class', 'hand ' + h);
    svg.dataset.wpx = String(Math.round(wpx));
    const pad = wpx * 0.9, fw = Math.min(40, wpx * 0.8), W = pad * 2 + 4 * wpx, H = 290;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.width = W + 'px'; svg.style.height = H + 'px';
    const dir = h === 'R' ? 1 : -1;
    const fx = (f: number) => (h === 'R' ? pad + (f - 1) * wpx : pad + (5 - f) * wpx);
    const REST = [0, 150, 96, 82, 94, 112]; // resting fingertip y (thumb, index … little)
    const BASE = 205;
    let o = `<defs><linearGradient id="sk${h}" x1="0" x2="1"><stop offset="0" stop-color="#e2ad86"/><stop offset=".5" stop-color="#f6d3b4"/><stop offset="1" stop-color="#e0aa82"/></linearGradient></defs>`;
    // forearm + palm
    o += `<path d="M${pad - wpx * 0.35} ${BASE - 6} Q${pad - wpx * 0.7} ${BASE + 40} ${pad + wpx * 0.2} ${H} L${pad + 4 * wpx - wpx * 0.2} ${H} Q${pad + 4 * wpx + wpx * 0.7} ${BASE + 40} ${pad + 4 * wpx + wpx * 0.35} ${BASE - 6} Z" fill="url(#sk${h})" stroke="#b9825a" stroke-width="2"/>`;
    for (let f = 5; f >= 1; f--) {
      const x = fx(f);
      const bx = f === 1 ? x + dir * wpx * 0.9 : x, by = f === 1 ? 252 : BASE;
      const tipY = REST[f];
      const rot = 0; void rot;
      o += `<g class="fg" data-f="${f}" data-rest="${tipY}">`
        + `<line x1="${bx}" y1="${by}" x2="${x}" y2="${tipY}" stroke="#b9825a" stroke-width="${fw + 3}" stroke-linecap="round"/>`
        + `<line class="skin" x1="${bx}" y1="${by}" x2="${x}" y2="${tipY}" stroke="#f4cfae" stroke-width="${fw}" stroke-linecap="round"/>`
        + `<line x1="${bx - dir * fw * 0.12}" y1="${by}" x2="${x - dir * fw * 0.12}" y2="${tipY + 6}" stroke="#fff" stroke-opacity=".35" stroke-width="${fw * 0.22}" stroke-linecap="round"/>`
        + [0.38, 0.68].map((q) => { const jx = bx + (x - bx) * q, jy = by + (tipY - by) * q; return `<path d="M${jx - fw * 0.3} ${jy} q${fw * 0.3} ${fw * 0.12} ${fw * 0.6} 0" stroke="#b9825a" stroke-opacity=".7" stroke-width="1.6" fill="none"/>`; }).join('')
        + `<ellipse cx="${x}" cy="${tipY + fw * 0.42}" rx="${fw * 0.3}" ry="${fw * 0.34}" fill="#fbe3cf" stroke="#d9a982" stroke-width="1"/>`
        + `<circle class="badge" cx="${x}" cy="${tipY + fw * 1.15}" r="${fw * 0.34}" fill="#8a5a3a" fill-opacity=".55"/>`
        + `<text x="${x}" y="${tipY + fw * 1.15 + fw * 0.13}" text-anchor="middle" font-size="${fw * 0.4}" font-weight="800" fill="#fff" font-family="system-ui">${f}</text>`
        + `</g>`;
    }
    svg.innerHTML = o;
    this.overlay.appendChild(svg);
    this.hands[h] = svg;
    return svg;
  }
  private badgeCols = new Map<number, number>();
  private stageState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
  private last: Partial<Record<'R' | 'L', [HandPress[], boolean]>> = {};
  private pendingClip: string | null = null;
  /** Plays a recorded real-pianist hand movement on the 3D hands (null = hands follow the notes). */
  playHandClip(name: string | null) {
    this.pendingClip = name;
    if (!this.handsOn) return;
    if (this.stageState === 'idle') this.startStage();
    if (this.stage) void this.stage.playClip(name);
  }
  private stageW = 0;
  private ro: ResizeObserver | null = null;
  /** the hand canvas must always be as wide as the keyboard: rebuild it when the window (and so the keyboard) changes size */
  private checkStageSize() {
    const w = this.vp.clientWidth;
    if (!this.ro && typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.checkStageSize()); this.ro.observe(this.vp); }
    if (this.stage && w && Math.abs(w - this.stageW) > 2) {
      this.stage.dispose(); this.stage = null; this.stageState = 'idle'; this.sig = {};
      this.startStage();
    }
  }
  private startStage() {
    const vpW = this.vp.clientWidth;
    if (!vpW) { this.stageState = 'idle'; return; } // not laid out yet: try again on the next call (a wrong width clips the hands)
    this.stageState = 'loading'; this.stageW = vpW;
    void HandStage.create(this.wrap, vpW, 260, vpW / this.visWhites).then((st) => {
      this.stage = st;
      this.stageState = st ? 'ready' : 'failed';
      if (st) st.onFrame = () => this.drawBadges();
      if (st && this.pendingClip) void st.playClip(this.pendingClip);
      this.sig = {};
      for (const h of ['R', 'L'] as const) { const l = this.last[h]; if (l) this.setHand(h, l[0], l[1]); }
    });
  }
  private drawBadges() {
    const st = this.stage; if (!st) return;
    const entries = [...st.badges.entries()];
    while (this.badgeEls.length < entries.length) { const d = document.createElement('div'); d.className = 'fbadge'; this.wrap.appendChild(d); this.badgeEls.push(d); }
    this.badgeEls.forEach((d, i) => {
      const e = entries[i]; if (!e) { d.style.display = 'none'; return; }
      const [key, pos] = e; const f = key % 100;
      d.style.display = 'block'; d.style.left = pos.x + 'px'; d.style.top = pos.y + 'px';
      d.textContent = String(f);
      const m = this.badgeCols.get(key); d.style.background = m !== undefined ? PC_COLORS[m % 12] : '#8a5a3a';
    });
  }
  hideHands() { this.sig = {}; this.stage?.setHand('L', null); this.stage?.setHand('R', null); for (const h of ['R', 'L'] as const) { this.hands[h]?.remove(); this.hands[h] = null; } }
  /** Draws one hand (fingers pointing away from the player, like on a real keyboard); `pressed` lowers the active fingers. */
  setHand(h: 'R' | 'L', presses: HandPress[], pressed: boolean) {
    if (!this.handsOn) return;
    this.last[h] = [presses, pressed];
    const sg = presses.map((q) => q.midi + ':' + q.finger).join(',') + (pressed ? '!' : '');
    if (this.sig[h] === sg && this.hands[h]) return;
    this.sig[h] = sg;
    if (!presses.length) { this.hands[h]?.remove(); this.hands[h] = null; this.stage?.setHand(h, null); return; }
    const wpx = this.wpxFull();
    const a = presses[0];
    const xa = this.xOf(Math.min(this.high, Math.max(this.low, a.midi)), wpx) - this.offset;
    this.checkStageSize();
    if (this.stageState === 'idle') this.startStage();
    if (this.stageState === 'loading' || this.stageState === 'idle') return;
    if (this.stage) {
      const black = (mm: number) => BLACK.has(mm % 12);
      const keys = new Map<number, { x: number; y: number }>();
      for (const q of presses) keys.set(q.finger, { x: this.xOf(Math.min(this.high, Math.max(this.low, q.midi)), wpx) - this.offset, y: (black(q.midi) ? (q.finger === 1 ? 74 : 64) : 98) });
      this.stage.setHand(h, { keys, pressed });
      this.badgeCols = new Map(presses.map((q) => [q.finger + (h === 'L' ? 100 : 0), q.midi]));
      return;
    }
    const svg = this.ensureHand(h, wpx);
    const pad = wpx * 0.9;
    const off = h === 'R' ? pad + (a.finger - 1) * wpx : pad + (5 - a.finger) * wpx;
    svg.style.left = Math.round(xa - off) + 'px';
    const act = new Map(presses.map((q) => [q.finger, q]));
    svg.querySelectorAll<SVGGElement>('.fg').forEach((g) => {
      const f = +g.dataset.f!; const p = act.get(f);
      let dy = 0;
      if (p) dy = BLACK.has(p.midi % 12) ? -34 : (pressed ? 14 : 0);
      g.style.transform = `translateY(${dy}px)`;
      const skin = g.querySelector('.skin') as SVGLineElement; const badge = g.querySelector('.badge') as SVGCircleElement;
      badge.setAttribute('fill', p ? PC_COLORS[p.midi % 12] : '#8a5a3a'); badge.setAttribute('fill-opacity', p ? '1' : '.55');
      badge.setAttribute('r', String(p ? Math.min(40, wpx * 0.8) * 0.46 : Math.min(40, wpx * 0.8) * 0.34));
      void skin;
    });
  }
  clear() { for (const k of this.keys.values()) k.className = k.className.replace(/\b(expect|demo|ok|bad|down)\b/g, '').trim(); }
}
