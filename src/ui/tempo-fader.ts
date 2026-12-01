/**
 * Vertical tempo fader. The piece's original tempo sits at the centre; slide up to speed up (to 2x),
 * down to slow down (to 0.25x). Logarithmic travel so equal distances feel like equal tempo ratios.
 * Snaps to the original tempo near the centre; double-click, Home or the "Original" mark resets it.
 * Mouse/touch drag, wheel and arrow keys (role=slider for screen readers).
 */
export interface TempoFaderOpts {
  original: number;            // original tempo, BPM
  value: number;               // current tempo, BPM
  label?: (bpm: number, pct: number) => string;
  originalText?: string;
  onInput?: (bpm: number) => void;   // while moving
  onChange?: (bpm: number) => void;  // on release / key / wheel
}

const MAX_UP = 1;    // log2(2)   -> 2x at the top
const MAX_DOWN = 2;  // log2(4)   -> 0.25x at the bottom
const SNAP = 0.04;   // within 4% of the original, stick to it

/** position in [-1, 1] -> tempo factor */
export const factorAt = (p: number) => (p >= 0 ? 2 ** (p * MAX_UP) : 2 ** (p * MAX_DOWN));
/** tempo factor -> position in [-1, 1] */
export const positionOf = (f: number) => {
  const l = Math.log2(Math.max(1e-3, f));
  return Math.max(-1, Math.min(1, l >= 0 ? l / MAX_UP : l / MAX_DOWN));
};

export function tempoFader(o: TempoFaderOpts): { el: HTMLElement; set: (bpm: number) => void } {
  let bpm = o.value;
  const el = document.createElement('div');
  el.className = 'tfader';
  el.innerHTML = '<div class="tf-read"></div><div class="tf-body"><div class="tf-scale"><span>×2</span><span>×1.5</span><span class="tf-orig"></span><span>×0.5</span><span>×0.25</span></div><div class="tf-track" tabindex="0" role="slider"><div class="tf-fill"></div><div class="tf-centre"></div><div class="tf-thumb"></div></div></div>';
  const read = el.querySelector<HTMLElement>('.tf-read')!;
  const track = el.querySelector<HTMLElement>('.tf-track')!;
  const thumb = el.querySelector<HTMLElement>('.tf-thumb')!;
  const fill = el.querySelector<HTMLElement>('.tf-fill')!;
  const orig = el.querySelector<HTMLElement>('.tf-orig')!;
  orig.textContent = o.originalText ?? 'Original';
  orig.title = `${o.original} BPM`;
  // scale labels sit at their real positions
  const labels = el.querySelectorAll<HTMLElement>('.tf-scale span');
  [2, 1.5, 1, 0.5, 0.25].forEach((f, i) => { labels[i].style.top = `${(1 - (positionOf(f) + 1) / 2) * 100}%`; });
  track.setAttribute('aria-valuemin', String(Math.round(o.original * 0.25)));
  track.setAttribute('aria-valuemax', String(Math.round(o.original * 2)));

  const clampBpm = (b: number) => Math.max(Math.round(o.original * 0.25), Math.min(Math.round(o.original * 2), Math.round(b)));
  const draw = () => {
    const f = bpm / o.original;
    const p = positionOf(f);
    const y = (1 - (p + 1) / 2) * 100;
    thumb.style.top = `${y}%`;
    fill.style.top = `${Math.min(y, 50)}%`;
    fill.style.height = `${Math.abs(y - 50)}%`;
    fill.classList.toggle('down', y > 50);
    const pct = Math.round(f * 100);
    read.textContent = o.label ? o.label(bpm, pct) : `${bpm} BPM · ${pct}%`;
    el.classList.toggle('at-orig', bpm === o.original);
    track.setAttribute('aria-valuenow', String(bpm));
    track.setAttribute('aria-valuetext', `${bpm} BPM, ${pct}%`);
  };
  const fromFactor = (f: number) => (Math.abs(f - 1) < SNAP ? o.original : clampBpm(o.original * f));
  const setFromY = (clientY: number) => {
    const r = track.getBoundingClientRect();
    const p = 1 - ((clientY - r.top) / r.height) * 2;
    bpm = fromFactor(factorAt(Math.max(-1, Math.min(1, p))));
    draw();
    o.onInput?.(bpm);
  };
  const commit = () => o.onChange?.(bpm);

  track.addEventListener('pointerdown', (e) => {
    track.setPointerCapture(e.pointerId);
    setFromY(e.clientY);
    const move = (ev: PointerEvent) => setFromY(ev.clientY);
    const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up); commit(); };
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', up);
    track.addEventListener('pointercancel', up);
  });
  const reset = () => { bpm = o.original; draw(); o.onInput?.(bpm); commit(); };
  track.addEventListener('dblclick', reset);
  orig.addEventListener('click', reset);
  const nudge = (dir: number, big = false) => {
    const step = big ? 0.1 : 0.02; // in fader travel
    bpm = fromFactor(factorAt(Math.max(-1, Math.min(1, positionOf(bpm / o.original) + dir * step))));
    if (bpm === o.original && dir !== 0) bpm = clampBpm(o.original * factorAt(dir * step)); // step off the snap
    draw(); o.onInput?.(bpm); commit();
  };
  track.addEventListener('wheel', (e) => { e.preventDefault(); nudge(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); nudge(1); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); }
    else if (e.key === 'PageUp') { e.preventDefault(); nudge(1, true); }
    else if (e.key === 'PageDown') { e.preventDefault(); nudge(-1, true); }
    else if (e.key === 'Home') { e.preventDefault(); reset(); }
  });
  draw();
  return { el, set: (b: number) => { bpm = clampBpm(b); draw(); } };
}
