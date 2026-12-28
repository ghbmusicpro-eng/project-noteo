/** Everything the wind moves in a world (plants, leaves, snow, bubbles, fireflies), on one single picture: hundreds of moving elements would make the page scroll in jerks. */
import type { Look } from './looks';
import { HEIGHT, draw, pictures, type Land } from './valley';

const WIDE = 80, HIGH = 96, FOOT_X = 36, FOOT_Y = 88, COUNT = { leaf: 20, snow: 44, bubble: 24, firefly: 26 };
export interface Breeze { el: HTMLCanvasElement; /** Draws the part of the world between two heights, `t` in seconds. */ paint: (t: number, from: number, to: number) => void }
type Pair = (HTMLCanvasElement | null)[];
const kept = new Map<Look, Pair>();
/** The two plants of a place as ready pictures, prepared once. */
export function plants(look: Look): Pair {
  let pair = kept.get(look); if (pair) return pair;
  pair = [null, null]; kept.set(look, pair);
  const size = 1.15 * Math.min(3, devicePixelRatio || 1), p = pictures(look);
  [p.leaf, p.bloom].forEach((src, i) => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = Math.ceil(WIDE * size); c.height = Math.ceil(HIGH * size); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); kept.get(look)![i] = c; }; img.src = src; });
  return pair;
}
/** `next` is the place that follows: its plants take over little by little from the height `blend` on. */
export function breeze(map: Land, look: Look, next: Look | null, blend: number, extra: number, turn: number): Breeze {
  const width = 390 + 2 * extra, scale = Math.min(width > 600 ? 2 : 3, devicePixelRatio || 1), el = document.createElement('canvas'), ctx = el.getContext('2d')!;
  el.width = Math.round(width * scale); el.height = Math.round(HEIGHT * scale); el.style.width = `${width}px`; el.style.height = `${HEIGHT}px`; el.style.left = `${-extra}px`; el.className = 'vw-wind'; el.setAttribute('aria-hidden', 'true');
  const here = plants(look), there = next ? plants(next) : here, strength = look.sway === 'current' ? 2 : look.sway === 'stiff' ? .4 : 1, pace = look.sway === 'current' ? .8 : 1.2;
  const trees = map.trees.map((t, i) => ({ ...t, set: next && draw(i, turn, 9) < (t.y - blend) / 520 ? there : here, late: draw(i, turn, 11) * .9 }));
  const bits = look.bits ? Array.from({ length: Math.round(COUNT[look.bits] * width / 390) }, (_, i) => { const d = (n: number) => draw(i, turn + 7, n); return { x: d(1) * width - extra, y: 70 + d(2) * (HEIGHT - 160), k: .6 + d(3) * .7, time: { leaf: 9, snow: 11, bubble: 8, firefly: 5 }[look.bits!] * (.8 + d(4) * .5), at: d(5) * 20, c: ['#DE6E2B', '#F2B52B', '#B4481F'][Math.floor(d(6) * 3)] }; }) : [];
  const paint = (t: number, from: number, to: number) => {
    const top = Math.max(0, from), bottom = Math.min(HEIGHT, to); if (bottom <= top) return;
    ctx.setTransform(scale, 0, 0, scale, extra * scale, 0); ctx.save(); ctx.beginPath(); ctx.rect(-extra, top, width, bottom - top); ctx.clip(); ctx.clearRect(-extra, top, width, bottom - top);
    for (const p of trees) {
      const pic = p.set[p.bloom ? 1 : 0]; if (!pic || p.y + 10 < top || p.y - 90 * p.k > bottom) continue;
      const a = t * pace - p.x * .011 + p.late, lean = -(1.7 + 2.3 * Math.sin(a) + 1.3 * Math.sin(2.1 * a + 1.7)) * strength * Math.PI / 180;
      ctx.setTransform(p.k * scale, 0, p.k * scale * Math.tan(lean), p.k * scale, (p.x + extra) * scale, p.y * scale); ctx.drawImage(pic, -FOOT_X, -FOOT_Y, WIDE, HIGH);
    }
    for (const b of bits) {
      const q = ((t + b.at) / b.time) % 1, rise = look.bits === 'bubble', lamp = look.bits === 'firefly', x = b.x + (lamp ? 14 * Math.sin(q * 6.3) : rise ? 8 * Math.sin(q * 9) : 58 * q + 20 * Math.sin(q * 8)), y = b.y + (lamp ? -14 * Math.sin(q * 12.6) : rise ? 60 - 250 * q : 310 * q - 60);
      if (y < top - 14 || y > bottom + 14) continue;
      ctx.setTransform(scale, 0, 0, scale, (x + extra) * scale, y * scale); ctx.globalAlpha = lamp ? Math.max(0, Math.sin(q * Math.PI)) * (.6 + .4 * Math.sin(q * 19)) : Math.min(1, q / .12, (1 - q) / .12); ctx.beginPath();
      if (look.bits === 'leaf') { ctx.rotate(q * 7); ctx.ellipse(0, 0, 7.5 * b.k, 3.8 * b.k, 0, 0, 7); ctx.fillStyle = b.c; ctx.fill(); }
      else if (rise) { ctx.arc(0, 0, 6.5 * b.k, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      else if (lamp) { ctx.fillStyle = 'rgba(255,224,110,.22)'; ctx.arc(0, 0, 11 * b.k, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 6.5 * b.k, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 3.4 * b.k, 0, 7); ctx.fillStyle = '#FFE98A'; ctx.fill(); }
      else { ctx.arc(0, 0, 3.8 * b.k, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = 'rgba(147,168,211,.35)'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  };
  return { el, paint };
}
