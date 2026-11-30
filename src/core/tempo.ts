/** Tempo curve (rit., rall., allargando, accel., a tempo) as a beat <-> time warp. */
export interface TempoPt { beat: number; mult: number }
export interface Warp { w: (beat: number) => number; beatAt: (w: number) => number }
const STEP = 1 / 32;

/** w(beat) = time in "beats at normal speed" (integral of 1/mult). Identity when there is no tempo map. */
export function makeWarp(map?: TempoPt[]): Warp {
  if (!map || !map.length) return { w: (b) => b, beatAt: (w) => w };
  const pts = [...map].sort((a, b) => a.beat - b.beat);
  const multAt = (b: number) => {
    if (b <= pts[0].beat) return pts[0].mult;
    for (let i = 1; i < pts.length; i++) if (b <= pts[i].beat) {
      const a = pts[i - 1], c = pts[i];
      return c.beat === a.beat ? c.mult : a.mult + (c.mult - a.mult) * (b - a.beat) / (c.beat - a.beat);
    }
    return pts[pts.length - 1].mult;
  };
  const last = pts[pts.length - 1].beat;
  const n = Math.ceil(last / STEP) + 1;
  const tab = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) tab[i] = tab[i - 1] + STEP / Math.max(0.2, multAt((i - 0.5) * STEP));
  const tailMult = pts[pts.length - 1].mult;
  const w = (b: number) => {
    if (b <= 0) return b;
    const x = b / STEP;
    if (x >= n) return tab[n] + (b - n * STEP) / tailMult;
    const i = Math.floor(x);
    return tab[i] + (tab[i + 1] - tab[i]) * (x - i);
  };
  const beatAt = (t: number) => {
    if (t <= 0) return t;
    if (t >= tab[n]) return n * STEP + (t - tab[n]) * tailMult;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tab[mid] <= t) lo = mid; else hi = mid; }
    return (lo + (t - tab[lo]) / (tab[hi] - tab[lo])) * STEP;
  };
  return { w, beatAt };
}

export type TempoEvent = { beat: number; kind: 'slow' | 'fast' | 'reset'; target: number };

/** Classifies a direction word. */
export function tempoWord(txt: string): { kind: 'slow' | 'fast' | 'reset'; target: number } | null {
  if (/a tempo|tempo primo|tempo i\b|l'istesso/i.test(txt) && !/rit|rall|allarg/i.test(txt)) return { kind: 'reset', target: 1 };
  if (/rall|rallent/i.test(txt)) return { kind: 'slow', target: 0.7 };
  if (/allarg/i.test(txt)) return { kind: 'slow', target: 0.8 };
  if (/rit|ritard|ritenuto|morendo|calando/i.test(txt)) return { kind: 'slow', target: 0.75 };
  if (/accel|stringendo|pi[uù] mosso/i.test(txt)) return { kind: 'fast', target: 1.2 };
  return null;
}

/** Builds the curve: a slowing/quickening ramps toward its target until the next tempo word (or `defLen` beats), then holds. */
export function buildTempoMap(events: TempoEvent[], defLen: number): TempoPt[] {
  const ev = [...events].sort((a, b) => a.beat - b.beat);
  const out: TempoPt[] = [];
  let cur = 1;
  ev.forEach((e, i) => {
    if (e.kind === 'reset') { if (cur !== 1) { out.push({ beat: e.beat - 0.001, mult: cur }, { beat: e.beat, mult: 1 }); cur = 1; } return; }
    const next = ev[i + 1];
    const end = Math.min(e.beat + defLen, next ? next.beat - 0.002 : Infinity);
    if (end <= e.beat) return;
    out.push({ beat: e.beat, mult: cur }, { beat: end, mult: e.target });
    cur = e.target;
    if (e.kind === 'slow' && next && next.beat - end > 8) { out.push({ beat: end + 2, mult: cur }, { beat: end + 5, mult: 1 }); cur = 1; }
  });
  return out;
}
