/** The valley: the landscape of a world. The road is a staff, the trees are notes, the roofs, the bridge and the stage are piano keys. */
import type { Look } from './looks';
const TAU = Math.PI * 2, INK = '#1F1B2E', HORIZON = 226;
const f = (n: number) => n.toFixed(1), soft = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Always the same draw for the same place, so the scenery never moves from one visit to the next. */
export const draw = (a: number, b: number, c: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
export const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const crest = (i: number, x: number) => HORIZON + 6 + i * 96 + (i > 1 ? (i - 1) * 8 : 0) + (9 + Math.min(i, 3) * 4) * Math.sin(x / (92 + (i % 3) * 21) + i * 2.1) + 6 * Math.sin(x / 41 + i);
/** A smooth line through points (start and end stay in place). */
const smooth = (p: number[][]) => `${f(p[0][0])} ${f(p[0][1])}${p.slice(1, -1).map((q, i) => `Q${f(q[0])} ${f(q[1])} ${f((q[0] + p[i + 2][0]) / 2)} ${f((q[1] + p[i + 2][1]) / 2)}`).join('')}L${p[p.length - 1].map(f).join(' ')}`;
interface Pt { x: number; y: number; k: number; nx: number; ny: number; s: number }
const bend = (y: number, m: number) => { const k = .46 + .54 * soft((y - HORIZON) / 125); return { x: 195 + m * (88 * k * Math.sin(TAU * (y - 150) / 430 + .5) + (1 - k) * 26), y, k }; };
/** The middle of the road, every 3 px, with the direction across it and the distance walked. */
function road(bottom: number, m: number): Pt[] {
  const out: Pt[] = []; let s = 0;
  let y = HORIZON - 12; while (y < crest(0, bend(y, m).x) + 1) y++;
  for (; y <= bottom; y += 3) { const p = bend(y, m), a = bend(y - 1.5, m), b = bend(y + 1.5, m), dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (out.length) s += Math.hypot(p.x - out[out.length - 1].x, 3); out.push({ ...p, nx: dy / l, ny: -dx / l, s }); }
  return out;
}
const side = (pts: Pt[], d: number, dy = 0) => pts.map((p) => `${f(p.x + p.nx * d * p.k)} ${f(p.y + p.ny * d * p.k + dy)}`);
const ribbon = (pts: Pt[], a: number, b: number, dy = 0) => `M${side(pts, a, dy).join('L')}L${side(pts, b, dy).reverse().join('L')}z`;
const GAP = 93, FIRST = 122, BRIDGE = 84;
/** Where each level stands on the road; the bridge sits between levels 4 and 5. */
const walked = (i: number) => FIRST + GAP * i + (i > 3 ? 62 : 0);

const tree = (c: string[], look: Look) => `<ellipse cx="10" cy="1" rx="27" ry="5.5" fill="${look.dark}" opacity=".2"/><path d="M-9 0V-46" stroke="${look.trunk}" stroke-width="7" stroke-linecap="round"/><ellipse cx="5" cy="-55" rx="32" ry="24.5" transform="rotate(-20 5 -55)" fill="${c[0]}"/><ellipse cx="3" cy="-60" rx="31" ry="23" transform="rotate(-20 3 -60)" fill="${c[1]}"/>${look.snow ? '<path d="M-26 -56C-21 -84 16 -92 31 -75C20 -77 14 -68 4 -71C-7 -74 -14 -60 -26 -56z" fill="#fff"/>' : `<ellipse cx="-7" cy="-69" rx="13" ry="6.5" transform="rotate(-28 -7 -69)" fill="${c[2]}" opacity=".85"/>`}`;
/** A plant on its own, its foot at 36, 88 of an 80 x 96 picture: the wind moves each of them (see breeze.ts). */
const picture = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -88 80 96" width="240" height="288">${body}</svg>`)}`;
const cloud = (x: number, y: number, s: number, o: number) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}"><path d="M-46 8c-13 0-15-18-1-20c0-15 21-20 28-8c6-15 32-13 34 4c14-6 26 4 22 14c10 1 9 10 0 10z" fill="#fff"/></g>`;
/** A house whose roof is one octave of piano keys. */
function house(x: number, y: number, s: number, wall: string, door: string, look: Look): string {
  const at = (i: number, t: number) => -30 + i * (60 / 7) + (i - 3.5) * 2.6 * t, top = -62, low = -32, key = (i: number) => `<path d="M${f(at(i, 0))} ${top}L${f(at(i + 1, 0))} ${top}L${f(at(i + 1, 1))} ${low}L${f(at(i, 1))} ${low}z" fill="#fff" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
  const black = (i: number) => `<path d="M${f(at(i, 0) - 2.6)} ${top}h5.200L${f(at(i, .58) + 2.9)} ${f(top + 17.5)}h-5.800z" fill="${INK}"/>`;
  const glass = look.night ? '#FFD466' : '#8C96F0';
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="6" cy="1" rx="44" ry="7" fill="${look.dark}" opacity=".2"/><path d="M14 -84h9v26h-9z" fill="${door}"/><path d="M-29 -34h58V0h-58z" fill="${wall}"/><path d="M12 -34h17V0h-17z" fill="${INK}" opacity=".06"/><path d="M-6 0v-15a7 7 0 0 1 14 0V0z" fill="${door}"/><circle cx="5" cy="-8" r="1.3" fill="#fff"/><rect x="-23" y="-23" width="11" height="12" rx="2" fill="${glass}"/><rect x="14" y="-23" width="11" height="12" rx="2" fill="${glass}"/><path d="M-17.5 -23v12M-23 -17h11M19.5 -23v12M14 -17h11" stroke="${wall}" stroke-width="1.5"/><path d="M-41 ${low}h82v4h-82z" fill="${INK}" opacity=".18"/>${[0, 1, 2, 3, 4, 5, 6].map(key).join('')}${[1, 2, 4, 5, 6].map(black).join('')}</g>`;
}
/** The village tower is a metronome. */
const metronome = (x: number, y: number, s: number, look: Look) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="6" cy="1" rx="36" ry="6.5" fill="${look.dark}" opacity=".2"/><path d="M-27 0L-13 -88Q0 -98 13 -88L27 0z" fill="#C96F16"/><path d="M-27 0L-13 -88Q0 -98 4 -94L8 0z" fill="#E98A22"/><path d="M-17 -12L-8 -80h16L17 -12z" fill="#FFF3DC"/><path d="M-4 -70h8M-5 -60h10M-6 -50h12M-7 -40h14M-8 -30h16" stroke="#D9B98A" stroke-width="2.2" stroke-linecap="round"/><g><path d="M0 -13L17 -77" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/><path d="M7.5 -61l11 3-3 12-11-3z" fill="#4C5BD4"/></g><path d="M-30 -10h60V0h-60z" fill="#A95A0E"/><circle cx="0" cy="-12" r="3.6" fill="${INK}"/></g>`;
/** Five rows of flowers, like a staff in the grass. */
const rows = (x: number, y: number, look: Look) => `<g transform="translate(${f(x)} ${f(y)})" fill="none" stroke-linecap="round">${[-2, -1, 0, 1, 2].map((r) => { const d = `M${-58 - r * 7} ${r * 17 + 5}Q0 ${r * 17 - 9} ${58 + r * 7} ${r * 17 + 3}`; return `<path d="${d}" stroke="${look.dark}" stroke-width="13" opacity=".16" transform="translate(2 6)"/><path d="${d}" stroke="${look.field[1]}" stroke-width="11" stroke-dasharray=".1 7.5"/><path d="${d}" stroke="${look.field[0]}" stroke-width="7" stroke-dasharray=".1 7.5" transform="translate(-1 -3)"/>`; }).join('')}</g>`;
/** The end of the world: a grand piano on a round stage. */
const stage = (x: number, y: number, s: number, look: Look) => `<g transform="translate(${x} ${y}) scale(${x < 195 ? -s : s} ${s})"><ellipse cx="0" cy="14" rx="86" ry="22" fill="${look.dark}" opacity=".22"/><ellipse cx="0" cy="8" rx="82" ry="21" fill="#B5651B"/><ellipse cx="0" cy="0" rx="82" ry="21" fill="#E9A052"/><path d="M-70 -7H70M-80 2H80M-62 11H62" stroke="#C97C2C" stroke-width="1.8"/><path d="M-44 -30V4M34 -30V-1M8 -30V9" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M-46 -46L40 -108Q58 -84 50 -46z" fill="#3A3470"/><path d="M-46 -46L40 -108" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M22 -46L30 -92" stroke="#FFC36B" stroke-width="3" stroke-linecap="round"/><path d="M-56 -46H50Q58 -46 56 -36Q54 -24 40 -24H-50Q-58 -24 -58 -34z" fill="${INK}"/><path d="M-62 -40H-24V-29H-62z" fill="#fff" stroke="${INK}" stroke-width="1.5"/><path d="M-54.5 -40v11M-47 -40v11M-39.5 -40v11M-32 -40v11" stroke="${INK}" stroke-width="1.3"/><path d="M-57 -40h4.500v6h-4.500zM-49.5 -40h4.500v6h-4.500zM-34.5 -40h4.500v6h-4.500z" fill="${INK}"/></g>`;

/** Every world has the same height, known before it is drawn. */
export const HEIGHT = 1412;
export interface Spot { x: number; y: number }
/** `k` is the size, 1 for a tree close by. */
export interface Tree extends Spot { k: number; bloom: boolean }
/** The pictures of the two kinds of plants of a place. */
export const pictures = (look: Look) => ({ leaf: picture(look.plants?.[0](look) ?? tree(look.leaf, look)), bloom: picture(look.plants?.[1](look) ?? tree(look.bloom, look)) });
export interface Land { svg: string; height: number; spots: Spot[]; /** Where Noto waits for a level. */ beside: (i: number) => Spot; /** From the back to the front. */ trees: Tree[]; /** The pictures of the two kinds of trees. */ leaf: string; bloom: string; /** The colour of the ground under the card. */ fade: string; /** The top of each chimney, with the size of its house. */ chimneys: { x: number; y: number; k: number }[] }
/** The whole landscape. `extra` is the width added on each side of the 390 px of the road, `turn` the number of the world: the road starts from the other side every other world, with other trees. */
export function valley(id: string, look: Look, { levels = 12, extra = 0, bass = false, turn = 0 } = {}): Land {
  const X0 = -extra - 30, X1 = 390 + extra + 30, m = turn % 2 ? -1 : 1, X = (x: number) => (m > 0 ? x : 390 - x), all = road(2400, m), near = (s: number) => all.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a)), spots = Array.from({ length: levels }, (_, i) => { const p = near(walked(i)); return { x: p.x, y: p.y }; });
  const last = spots[levels - 1], height = HEIGHT, pts = all.filter((p) => p.y <= height + 40);
  const hills: string[] = [], defs: string[] = [];
  for (let i = 0; crest(i, 0) < height + 60; i++) {
    const n = look.hills.length, tone = look.hills[i < n ? i : n - 1 - (i % 2)], line: number[][] = [], y = crest(i, 195);
    for (let x = X0; x <= X1 + 24; x += 24) line.push([x, crest(i, x)]);
    defs.push(`<linearGradient id="${id}h${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(y - 16)}" x2="0" y2="${f(y + 118)}"><stop stop-color="${mix(tone, '#ffffff', look.night ? .07 : .2)}"/><stop offset=".3" stop-color="${tone}"/><stop offset="1" stop-color="${mix(tone, look.dark, .16)}"/></linearGradient>`);
    hills.push(`<path d="M${smooth(line)}V${height + 60}H${X0}z" fill="url(#${id}h${i})"/>`);
  }
  // The river comes from behind the village, goes under the bridge and runs away to the left.
  const from = walked(3) + 38, deck = pts.filter((p) => p.s >= from && p.s <= from + BRIDGE), mid = deck[Math.floor(deck.length / 2)], { x: bx, y: by } = mid;
  const stream = (x: number) => { const t = (x - bx) * m; return by - (t > 0 ? 128 * Math.tanh(t / 250) : 92 * Math.tanh(t / 250)) + 7 * Math.sin(t / 60) - t * .03; }, line: number[][] = [];
  for (let x = X0 - 20; x <= X1 + 20; x += 26) line.push([x, stream(x)]);
  const flow = `M${smooth(line)}`;
  const river = `<path d="${flow}" fill="none" stroke="${look.bank}" stroke-width="62"/><path d="${flow}" fill="none" stroke="${look.water[0]}" stroke-width="50"/><g fill="none" stroke="${look.water[1]}" stroke-width="3" stroke-linecap="round"><path d="${flow}" stroke-dasharray="20 58" transform="translate(-6 -11)"/><path d="${flow}" stroke-dasharray="13 71" stroke-dashoffset="30" transform="translate(4 9)"/></g>`;
  const onWater = (x: number, y: number) => Math.abs(y - 4 - stream(x)) < 44;
  const clear = (x: number, y: number, r: number) => !pts.some((p) => Math.hypot(p.x - x, p.y - y) < 50 * p.k + r) && !onWater(x, y);
  // Things that stand on the ground, drawn from the back to the front.
  const v = { x: X(316), y: by - 116 }, tower = { x: X(60), y: HORIZON + 112 }, show = { x: last.x > 195 ? 66 : 324, y: last.y + 18 }, beds = { x: spots[8].x > 195 ? 60 : 322, y: spots[8].y - 14 };
  const things: { y: number; s: string }[] = [
    { y: v.y - 28, s: house(X(357), v.y - 28, .68, '#FFE9CF', '#4C5BD4', look) }, { y: v.y, s: house(v.x, v.y, 1, '#FFF8EA', '#E98A22', look) }, { y: tower.y, s: metronome(tower.x, tower.y, .78, look) }, { y: show.y, s: stage(show.x, show.y, .86, look) }];
  const busy = [[v.x, v.y - 20, 66], [X(357), v.y - 44, 42], [tower.x, tower.y - 42, 74], [show.x, show.y - 24, 104], [spots[2].x + 96 * m, spots[2].y + 6, 70], [beds.x, beds.y, 96]];
  const ground: string[] = [], trees: Tree[] = [];
  const cols = Math.ceil(extra / 45) + 1;
  for (let r = 0; HORIZON + 26 + r * 37 < height + 40; r++) for (let q = -cols; q * 45 < 390 + extra + 30; q++) {
    const d = (n: number) => draw(q + turn * 31, r, n), px = q * 45 + d(1) * 40, py = HORIZON + 26 + r * 37 + d(2) * 30, k = .34 + .56 * soft((py - HORIZON) / 330), wood = Math.sin(px / 57 + 1.3) + Math.cos(py / 71 - .4);
    const free = clear(px, py - 6, 16 * k + 4) && clear(px + 4, py - 58 * k, 22 * k) && !busy.some((b) => Math.hypot(b[0] - px, b[1] - py) < b[2] || Math.hypot(b[0] - px, b[1] - py + 56 * k) < b[2] * .95);
    if (free && d(3) < .27 + .27 * wood) trees.push({ x: px, y: py, k: k * (.86 + d(5) * .3), bloom: d(4) < .4 });
    else if (clear(px, py, 8) && !busy.some((b) => Math.hypot(b[0] - px, b[1] - py) < b[2] * .75)) {
      if (d(6) < .5) ground.push(look.ground === 'stone' ? `<ellipse cx="${f(px)}" cy="${f(py)}" rx="5" ry="2.8" fill="${look.dark}" opacity=".22"/><ellipse cx="${f(px + 8)}" cy="${f(py + 3)}" rx="3" ry="1.8" fill="${look.dark}" opacity=".16"/>` : look.ground === 'crater' ? `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(8 + d(9) * 8)}" ry="${f(3.6 + d(9) * 3)}" fill="${look.dark}" opacity=".3"/><ellipse cx="${f(px + 1)}" cy="${f(py + 1.6)}" rx="${f(6 + d(9) * 7)}" ry="${f(2 + d(9) * 2.4)}" fill="#fff" opacity=".1"/>`
        : `<path d="M${f(px - 5)} ${f(py - 6)}Q${f(px - 3)} ${f(py - 3)} ${f(px - 1)} ${f(py)}M${f(px)} ${f(py - 9)}V${f(py)}M${f(px + 6)} ${f(py - 6)}Q${f(px + 3)} ${f(py - 3)} ${f(px + 1)} ${f(py)}" stroke="${look.leaf[1]}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/>`);
      else { const c = look.petals[Math.floor(d(7) * look.petals.length)]; for (let j = 0; j < 4; j++) ground.push(`<circle cx="${f(px + d(8 + j) * 26 - 13)}" cy="${f(py + d(12 + j) * 14 - 7)}" r="${f(1.7 + d(16 + j) * 1.3)}" fill="${c}"/>`); }
    }
  }
  things.sort((a, b) => a.y - b.y);
  // The road: paper with a thick edge, five lines, the clef, bar lines, then the bridge.
  const across = (p: Pt, d: number, w: number) => `<path d="M${f(p.x + p.nx * -d * p.k)} ${f(p.y + p.ny * -d * p.k)}L${f(p.x + p.nx * d * p.k)} ${f(p.y + p.ny * d * p.k)}" stroke="${INK}" stroke-width="${w}" stroke-linecap="butt"/>`;
  const end = near(walked(levels - 1) + 66), end2 = near(walked(levels - 1) + 75), bar = near(walked(7) + 45), c = near(58), way = pts;
  let path = `<path d="${ribbon(way, -47, 47, 13)}" fill="${look.dark}" opacity=".2"/><path d="${ribbon(way, -47.5, 47.5, 6)}" fill="${look.edge}"/><path d="${ribbon(way, -47, 47)}" fill="${look.night ? '#EDEBFF' : '#FFFDF6'}"/>`;
  path += [-30, -15, 0, 15, 30].map((d) => `<path d="M${side(way, d).join('L')}" fill="none" stroke="#A79FC4" stroke-width="1.7"/>`).join('');
  path += `<text x="${f(c.x - (bass ? 17 : 15))}" y="${f(c.y + (bass ? -8 : 12))}" font-family="Bravura" font-size="${f(62 * c.k)}" fill="${INK}">${bass ? '&#xE062;' : '&#xE050;'}</text>${across(bar, 30, 2.5)}${across(end, 30, 2.5)}${across(end2, 30, 6)}`;
  const quad = (a: Pt, b: Pt, d0: number, d1: number, fill: string, dy = 0) => `<path d="M${f(a.x + a.nx * d0)} ${f(a.y + a.ny * d0 + dy)}L${f(a.x + a.nx * d1)} ${f(a.y + a.ny * d1 + dy)}L${f(b.x + b.nx * d1)} ${f(b.y + b.ny * d1 + dy)}L${f(b.x + b.nx * d0)} ${f(b.y + b.ny * d0 + dy)}z" fill="${fill}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`;
  let bridge = `<path d="${ribbon(deck, -52, 52, 10)}" fill="${INK}" opacity=".85"/>`;
  for (let i = 0; i < 7; i++) bridge += quad(near(from + i * 12), near(from + (i + 1) * 12), -52, 52, '#fff');
  for (const i of [1, 2, 4, 5, 6]) bridge += quad(near(from + i * 12 - 3.6), near(from + i * 12 + 3.6), 52, -8, INK);
  const sky = `<rect x="${X0}" y="0" width="${X1 - X0}" height="${HORIZON + 60}" fill="url(#${id}s)"/>`;
  const stars = look.night ? Array.from({ length: 26 + Math.round(extra / 12) }, (_, i) => `<circle cx="${f(X0 + draw(i, 1, 1) * (X1 - X0))}" cy="${f(62 + draw(i, 2, 1) * 124)}" r="${f(.8 + draw(i, 3, 1) * 1.2)}" fill="#fff" opacity="${f(.4 + draw(i, 4, 1) * .6)}"/>`).join('') : '';
  const orb = look.orb === 'moon' ? `<circle cx="312" cy="128" r="60" fill="${look.sun}" opacity=".12"/><path d="M320 98A31 31 0 1 0 343 140A25 25 0 0 1 320 98z" fill="${look.sun}"/>`
    : look.orb === 'planet' ? `<g transform="rotate(-18 306 158)"><circle cx="306" cy="158" r="62" fill="${look.sun}" opacity=".14"/><circle cx="306" cy="158" r="37" fill="${look.sun}"/><path d="M270 150a37 37 0 0 1 72-1q-36 9-72 1zM271 168q35 10 70-1a37 37 0 0 1-70 1z" fill="#FFC08A"/><path d="M271 163C236 172 228 182 252 182C286 182 366 166 382 150C390 141 372 139 342 145" fill="none" stroke="#FFE08A" stroke-width="6" stroke-linecap="round"/></g><circle cx="214" cy="112" r="8" fill="#C9B6FF"/>`
    : look.orb === 'rays' ? '' : `<circle cx="318" cy="172" r="150" fill="url(#${id}g)"/><circle cx="318" cy="172" r="58" fill="${look.sun}" opacity=".28"/><circle cx="318" cy="172" r="41" fill="${look.sun}"/>`;
  const rays = look.orb === 'rays' ? Array.from({ length: Math.ceil((X1 - X0) / 118) }, (_, i) => { const x = X0 + 60 + i * 118; return `<path d="M${x} 40L${x - 96} 640h${46 + (i % 3) * 26}L${x + 40 + (i % 2) * 16} 40z" fill="#fff" opacity=".08"/>`; }).join('') : '';
  const ridge = (y: number, high: number, a: number, fill: string) => { const l: number[][] = [], h = high * (look.ridge ?? 1); for (let x = X0; x <= X1 + 16; x += 16) l.push([x, y - h * (.5 + .5 * Math.sin(x / 58 + a)) - h * .35 * Math.sin(x / 31 + a * 2)]); return `<path d="M${smooth(l)}V${HORIZON + 80}H${X0}z" fill="${fill}"/>`; };
  const peaks = ridge(222, 46, 1.1, `url(#${id}f)`) + ridge(236, 22, 3.4, mix(look.far[1], look.hills[0], .55));
  defs.push(`<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stop-color="${look.sky[0]}"/><stop offset=".78" stop-color="${look.sky[1]}"/></linearGradient><radialGradient id="${id}g"><stop stop-color="${look.sun}" stop-opacity=".5"/><stop offset="1" stop-color="${look.sun}" stop-opacity="0"/></radialGradient><linearGradient id="${id}f" gradientUnits="userSpaceOnUse" x1="0" y1="155" x2="0" y2="262"><stop stop-color="${look.far[0]}"/><stop offset="1" stop-color="${look.far[1]}"/></linearGradient>`);
  const clouds = look.night || look.orb === 'rays' ? '' : cloud(34, 182, .62, .9) + cloud(246, 108, .72, .95) + cloud(372, 92, .5, .8) + (extra ? cloud(-160, 120, 1, .9) + cloud(560, 110, .9, .9) : '');
  // Where Noto waits for each level: as close as possible, without hiding a level, the bridge or a house.
  const over = (a: number[], b: number[]) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const solid = [[bx - 58, by - 56, bx + 58, by + 56], [Math.min(v.x - 44, X(388)), v.y - 84, Math.max(v.x + 44, X(388)), v.y + 6], [tower.x - 28, tower.y - 76, tower.x + 28, tower.y + 4], [show.x - 66, show.y - 92, show.x + 66, show.y + 18], [end2.x - 30, end2.y - 24, end2.x + 30, end2.y + 24]];
  const beside = (i: number): Spot => {
    const p = spots[i];
    let best = { x: p.x, y: p.y }, cost = Infinity;
    for (let dx = -124; dx <= 124; dx += 8) for (let dy = -56; dy <= 44; dy += 8) {
      const x = p.x + dx, y = p.y + dy, box = [x - 40, y - 56, x + 42, y + 44]; if (box[0] < 6 || box[2] > 384) continue;
      let c = Math.hypot(dx, dy) * 6 + Math.abs(dy) * 4 + (pts.some((q) => Math.hypot(q.x - x, q.y - y - 34) < 34) ? 160 : 0) + (onWater(x, y + 38) ? 900 : 0);
      spots.forEach((q, j) => { const m = j === i ? 7 : 0; c += (over(box, [q.x - 36 - m, q.y - 28 - m, q.x + 36 + m, q.y + 32 + m]) + over(box, [q.x + 20, q.y - 64, q.x + 36, q.y - 20])) * (j === i ? 4 : 3); });
      for (const z of solid) c += over(box, z) * 1.5;
      if (c < cost) { cost = c; best = { x, y }; }
    }
    return best;
  };
  return { height, spots, beside, trees: trees.sort((a, b) => a.y - b.y), ...pictures(look), fade: mix(look.hills[look.hills.length - 1], look.dark, .14), chimneys: [[X(357), v.y - 28, .68], [v.x, v.y, 1]].map(([x, y, k]) => ({ x: x + 18.5 * k, y: y - 86 * k, k })), svg: `<defs>${defs.join('')}</defs>${sky}${stars}${orb}${clouds}${peaks}${hills.join('')}${rays}${river}${rows(beds.x, beds.y, look)}${ground.join('')}${path}${bridge}${things.map((t) => t.s).join('')}` };
}
