/** Home: the worlds one below the other, from place to place through the clouds. A tap on a note puts its lesson on the card, and the card starts it. */
import './worldmap.css';
import { h } from './dom';
import { LAST, PER_WORLD, WORLDS, levelAt, loadProgress } from '../core/worlds';
import { levelKind, levelTitle, worldTitle } from './pages';
import { noto } from './play';
import { say } from './stave';
import { PLACES, type Look } from './looks';
import { HEIGHT, draw, mix, pictures, valley, type Land } from './valley';

/** The part of the sky that the drawing keeps above the page. */
const TOP = 58, ROAD = 390, WIDEST = 1050;
const BASS_WORLD = 2;
const TONES = { done: ['#37348A', '#1F1D57', '#37348A', '#fff'], current: ['#FF9A1F', '#D9790A', '#D9790A', '#2A1A06'], locked: ['#fff', '#BDB5D6', '#BDB5D6', '#6F6993'] } as const;
type State = keyof typeof TONES;
/** A level is a note: filled when passed, orange when it is the next one, empty before. Pieces to play have a flag. */
function noteSvg(n: number, state: State, flag: boolean): string {
  const [fill, edge, stem, ink] = TONES[state], tilt = 'transform="rotate(-18)"';
  return `${state === 'current' ? '<i class="glow"></i>' : ''}<svg viewBox="-48 -76 100 116" width="100" height="116" aria-hidden="true"><ellipse cx="3" cy="12" rx="34" ry="24" ${tilt} fill="#1F1B2E" opacity=".17"/><ellipse class="ring" cy="2" rx="40.5" ry="32" ${tilt} fill="#fff" stroke="${state === 'current' ? '#FFC36B' : '#4C5BD4'}" stroke-width="3"/>`
    + `<path d="M28.5 -7V-59" stroke="${stem}" stroke-width="6.5" stroke-linecap="round"/>${flag ? `<path d="M28 -60c3 16 23 17 18 39c-3-12-10-14-18-15z" fill="${stem}" stroke="${stem}" stroke-width="2.5" stroke-linejoin="round"/>` : ''}<g class="head"><ellipse cy="5.5" rx="33.5" ry="25.5" ${tilt} fill="${edge}"/><g class="top"><ellipse rx="33.5" ry="25.5" ${tilt} fill="${fill}"${state === 'locked' ? ` stroke="${edge}" stroke-width="3"` : ''}/>${state === 'locked' ? '' : `<ellipse cx="-12" cy="-10" rx="13" ry="5.5" transform="rotate(-30 -12 -10)" fill="#fff" opacity="${state === 'done' ? .2 : .45}"/>`}<text y="8.5" font-size="24" font-weight="900" text-anchor="middle" fill="${ink}">${n}</text></g></g></svg>`;
}

/** Smoke: notes come out of the chimney one after the other, rise with the wind, grow and vanish. */
const NOTES = ['<ellipse cx="7" cy="25" rx="6.5" ry="5" transform="rotate(-18 7 25)"/><path d="M11 24V3h2.300c.6 6 8 6.5 5.6 14c-1-4-3-5.5-5.6-5.800V24z"/>', '<ellipse cx="6" cy="25" rx="5.5" ry="4.3" transform="rotate(-18 6 25)"/><ellipse cx="21" cy="22" rx="5.5" ry="4.3" transform="rotate(-18 21 22)"/><path d="M9 25V6l17-4v20h-2.300V9L11.3 12v13z"/>', '<ellipse cx="7" cy="25" rx="6.5" ry="5" transform="rotate(-18 7 25)"/><path d="M11 24V3h2.500v21z"/>'];
const RISE = 7.2;
const smoke = (x: number, y: number, k: number, from: number, puffs: number, look: Look) => Array.from({ length: puffs }, (_, i) => `<b class="vw-puff${look.air === 'fish' ? ' wet' : ''}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--k:${k};--s:${[1, -.6, .4, -1, .8, -.3][i]};color:${(look.notes ?? ['#4C5BD4', '#7567DB'])[i % 2]};animation-delay:${(-RISE * (i + from) / puffs).toFixed(2)}s"><svg viewBox="0 0 28 32" width="20" height="23" fill="currentColor">${NOTES[(i + (from ? 1 : 0)) % NOTES.length]}</svg></b>`).join('');
/** Leaves, snow, bubbles or fireflies, all over the place. */
const COUNT = { leaf: 20, snow: 44, bubble: 24, firefly: 26 };
const floating = (kind: keyof typeof COUNT, extra: number, height: number) => Array.from({ length: Math.round(COUNT[kind] * (390 + 2 * extra) / 390) }, () => { const r = Math.random, time = { leaf: 9, snow: 11, bubble: 8, firefly: 5 }[kind] * (.8 + r() * .5); return `<u class="vw-bit ${kind}" style="left:${Math.round(r() * (390 + 2 * extra) - extra)}px;top:${Math.round(70 + r() * (height - 160))}px;--k:${(.6 + r() * .7).toFixed(2)};--c:${['#DE6E2B', '#F2B52B', '#B4481F'][Math.floor(r() * 3)]};animation-duration:${time.toFixed(1)}s;animation-delay:${(-r() * time).toFixed(1)}s"></u>`; }).join('');
/** Birds (or fish, or shooting stars) cross the place, fade away far off, then others come: another height, another side, not the same number. */
const FLOCK = [[0, 10, 1], [32, 0, .82], [38, 24, .74], [66, 10, .64], [-28, 2, .7]], FISH = ['#FFC22E', '#FF8A6B', '#D9CBFF', '#FFE9A8', '#FF9CC2'];
const SHAPES = {
  bird: (_: number, c: string) => `<svg viewBox="0 0 22 12"><path d="M0 3.600C3.4 -1.4 8.6 -.8 11 4C13.4 -.8 18.6 -1.4 22 3.600C18.4 2.8 14.4 5 12.4 9.200C11.8 10.6 10.2 10.6 9.6 9.200C7.6 5 3.6 2.8 0 3.600z" fill="${c}"/></svg>`,
  fish: (i: number) => `<svg viewBox="-38 -42 64 60"><path d="M4 -10V-39c2 8 13 8 11 20" stroke="${FISH[i]}" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-17 2l-19-13c3 9 3 17 0 26z" fill="${FISH[i]}"/><ellipse rx="22" ry="14.5" transform="rotate(-10)" fill="${FISH[i]}"/><ellipse cx="-4" cy="-6" rx="9" ry="3.5" transform="rotate(-16 -4 -6)" fill="#fff" opacity=".45"/><circle cx="11" cy="-4" r="3.6" fill="#1F1B2E"/></svg>`,
  comet: () => '<svg viewBox="0 0 96 24"><path d="M4 12L78 6v12z" fill="#fff" opacity=".35"/><path d="M34 12L80 7.500v9z" fill="#FFE08A" opacity=".7"/><path d="M84 1l3 7.5 8 .6-6 5.2 1.8 7.800L84 18l-6.8 4.1 1.8-7.8-6-5.2 8-.6z" fill="#FFF1C4"/></svg>',
};
const SIZE = { bird: [30, 16], fish: [46, 43], comet: [84, 21] };
function flock(look: Look, delay: number): HTMLElement {
  const kind = look.air ?? 'bird', many = kind === 'comet' ? 1 : FLOCK.length, step = kind === 'fish' ? 1.5 : 1;
  const crew = FLOCK.slice(0, many).map(([x, y, k], i) => { const b = h('i', { style: { left: `${x * step}px`, top: `${y * step}px`, width: `${SIZE[kind][0] * k}px`, height: `${SIZE[kind][1] * k}px`, animationDelay: `${-i * .17}s`, animationDuration: `${(kind === 'fish' ? 1.2 : .46) + i * .05}s` } }); b.innerHTML = SHAPES[kind](i, look.wing ?? '#3B3560'); return b; });
  const fly = h('div', { class: `vw-fly ${kind}`, style: { animationDelay: `${delay}s` } }, ...crew), way = h('div', { class: 'vw-way' }, fly);
  const next = () => {
    // fish swim in the part of the page on screen, the others stay in the sky
    const seen = kind === 'fish' && way.isConnected ? Math.max(0, -way.parentElement!.getBoundingClientRect().top) : 0;
    way.style.top = `${Math.round(kind === 'fish' ? seen + 90 + Math.random() * Math.max(200, innerHeight - 460) : (kind === 'comet' ? 6 : 38) + Math.random() * 34)}px`; way.style.transform = Math.random() < .5 ? 'scaleX(-1)' : '';
    const n = kind === 'comet' ? 1 : 2 + Math.floor(Math.random() * 4); crew.forEach((b, i) => { b.hidden = i >= n; });
  };
  fly.addEventListener('animationiteration', (e) => { if (e.target === fly) next(); });
  next();
  return way;
}

/** The way into the next place, over the foot of the one before: three rows of clouds, or of waves to go into the sea. */
const CLOUDS = 170;
const edge = (look: Look) => mix(look.sky[0], look.mist ?? '#ffffff', .3);
function clouds(look: Look, id: string, width: number, turn: number): string {
  const white = look.mist ?? '#ffffff', sea = look.air === 'fish', w = width + 80;
  const tint = `<defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="76" x2="0" y2="${CLOUDS}"><stop stop-color="${mix(look.sky[0], white, .9)}"/><stop offset="1" stop-color="${edge(look)}"/></linearGradient></defs>`;
  const row = (r: number, y: number, fill: string, opacity: number) => {
    let d = '';
    if (sea) { d = `M-60 ${CLOUDS + 30}V${y}`; for (let x = -60; x < w; x += 78) d += `q19.5 -17 39 0t39 0`; d += `V${CLOUDS + 30}z`; }
    else { d = `M-60 ${CLOUDS}V${y}H${w}V${CLOUDS}z`; for (let x = -50, k = 0; x < w; k++) { const c = 24 + 26 * draw(k, r, turn + 1); d += `M${(x - c).toFixed(1)} ${y + 6}a${c.toFixed(1)} ${c.toFixed(1)} 0 1 1 ${(2 * c).toFixed(1)} 0a${c.toFixed(1)} ${c.toFixed(1)} 0 1 1 ${(-2 * c).toFixed(1)} 0`; x += c * 1.250; } }
    return `<div class="r${r}"><svg viewBox="0 0 ${width} ${CLOUDS}" width="${width}" height="${CLOUDS}" aria-hidden="true">${r === 2 ? tint : ''}<path d="${d}" fill="${fill}" opacity="${opacity}"${sea ? ` stroke="#fff" stroke-width="${r + 2.5}"` : ''}/></svg></div>`;
  };
  return row(0, 58, mix(look.sky[0], white, .45), .6) + row(1, 84, mix(look.sky[0], white, .7), .85) + row(2, 114, `url(#${id}g)`, 1);
}

/** Loose clouds before and after the passage. They follow the finger: the further one scrolls, the more they open (--p goes from 1 to -1, see `follow`). */
const loose = (look: Look, width: number, turn: number, after: boolean) => (look.air === 'fish' ? '' : Array.from({ length: Math.round(width / (after ? 105 : 62)) }, (_, i) => {
  const r = (n: number) => draw(i, turn + 3, n + (after ? 50 : 0)), step = after ? 105 : 62, k = .6 + r(1) * .8, x = (i + r(2)) * step, y = after ? 20 + r(3) * 120 : 40 + r(3) * 190, solid = after ? .9 - y / 200 : .25 + y / 330;
  return `<div class="vw-loose" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;opacity:${solid.toFixed(2)};--x:${((x - width / 2) * -.5).toFixed(0)}px;--y:${((after ? 90 : 70) * (.5 + r(4))).toFixed(0)}px"><svg viewBox="-50 -34 86 44" width="${(120 * k).toFixed(0)}" height="${(61 * k).toFixed(0)}"><path d="M-36 8c-13 0-15-18-1-20c0-15 21-20 28-8c6-15 32-13 34 4c14-6 14 16 0 24z" fill="${mix(look.sky[0], look.mist ?? '#ffffff', .8)}"/></svg></div>`;
}).join(''));

export interface MapOptions { open?: boolean; onLevel: (n: number) => void; onJump: (world: number) => void; onScores?: () => void }
export function worldsPage(o: MapOptions): HTMLElement {
  const at = loadProgress().at, worlds = at >= LAST ? WORLDS.length + 1 : WORLDS.length, mine = Math.min(worlds - 1, Math.floor(at / PER_WORLD)), round = Math.floor((at - LAST) / PER_WORLD);
  const endless = (w: number) => w === WORLDS.length, firstOf = (w: number) => (endless(w) ? LAST + round * PER_WORLD : w * PER_WORLD), lookOf = (w: number) => PLACES[(endless(w) ? round : w) % PLACES.length], name = (w: number) => (endless(w) ? '∞' : `${say('World', 'Monde', 'Mundo')} ${w + 1}`);
  const page = h('div', { class: 'vw' }), card = h('div', { class: 'vw-card' }), notes = new Map<number, HTMLElement>();
  const boxes: HTMLElement[] = [];
  let picked = at, extra = 0, home = 0;

  /** The card at the foot of the page: the level that was tapped, or the next one. */
  const pick = (n: number) => {
    notes.get(picked)?.classList.remove('on'); picked = n; if (n !== at) notes.get(n)?.classList.add('on');
    const l = levelAt(n), kind = levelKind(l), i = n % PER_WORLD + 1, free = n <= at || !!o.open, level = `${say('Level', 'Niveau', 'Nivel')} ${i}`;
    card.replaceChildren(h('div', { 'aria-live': 'polite' }, h('small', {}, !free ? `${level} : ${say('pass the ones before first', 'réussis d’abord ceux d’avant', 'supera antes los anteriores')}` : l.kind === 'lesson' || l.kind === 'note' ? `${level} ${say('of', 'sur', 'de')} ${PER_WORLD}` : `${level} : ${kind[0].toLowerCase()}${kind.slice(1)}`), h('b', {}, levelTitle(l))),
      h('button', { class: 'vw-play', disabled: !free, onclick: () => o.onLevel(n) }, !free ? say('Locked', 'Fermé', 'Cerrado') : n < at ? say('Again', 'Rejouer', 'Repetir') : say('Play', 'Jouer', 'Jugar')));
  };

  /** The landscape of a world is worked out once, ahead of time when the page has nothing else to do. */
  const lands = new Map<number, Land>(), landOf = (w: number): Land => { const known = lands.get(w); if (known) return known; const land = valley(`w${w}`, lookOf(w), { levels: PER_WORLD, extra, bass: w === BASS_WORLD, turn: w }); lands.set(w, land); return land; };
  const ahead = () => { const w = [...Array(worlds).keys()].sort((a, b) => Math.abs(a - mine) - Math.abs(b - mine)).find((x) => !lands.has(x)); if (w === undefined || !page.isConnected) return; landOf(w); setTimeout(ahead, 120); };
  /** The passages follow the finger: what they show depends only on where the page is, so one can stop half way or go back. */
  const outs: HTMLElement[][] = [], ins: HTMLElement[] = [];
  const follow = () => boxes.forEach((b, w) => { if (!b.firstChild && !boxes[w + 1]?.firstChild) return; const p = Math.max(-1, Math.min(1, (b.getBoundingClientRect().bottom - innerHeight * .48) / (innerHeight * .75))).toFixed(3); if (b.firstChild) outs[w]?.forEach((e) => e.style.setProperty('--p', p)); if (boxes[w + 1]?.firstChild) ins[w + 1]?.style.setProperty('--p', p); });
  /** Draws one world in its place. Only the worlds near the screen are drawn. */
  const build = (w: number, box: HTMLElement) => {
    const look = lookOf(w), first = firstOf(w), map = landOf(w), width = ROAD + 2 * extra;
    const sky = h('div', { class: 'vw-sky', style: { left: `${-extra}px` } }), live = h('div', { class: `vw-live ${look.sway ?? ''}`, 'aria-hidden': 'true', style: { '--leaf': map.leaf, '--bloom': map.bloom } }), field = h('div', { class: 'vw-in' }, sky, live);
    sky.innerHTML = `<svg viewBox="${-extra} 0 ${width} ${map.height}" width="${width}" height="${map.height}" aria-hidden="true">${map.svg}</svg>`;
    // the same gust for all, a little later for the plants further along the wind
    // towards the end of the world, the plants of the next one take over little by little
    const next = w + 1 < worlds ? lookOf(w + 1) : null, blend = HEIGHT - 640;
    if (next) { const p = pictures(next); live.style.setProperty('--leaf2', p.leaf); live.style.setProperty('--bloom2', p.bloom); }
    live.innerHTML = map.trees.map((t, i) => `<i class="vw-tree${t.bloom ? ' b' : ''}${next && draw(i, w, 9) < (t.y - blend) / 520 ? ' next' : ''}" style="left:${(t.x - 36 * t.k).toFixed(1)}px;top:${(t.y - 88 * t.k).toFixed(1)}px;width:${(80 * t.k).toFixed(1)}px;height:${(96 * t.k).toFixed(1)}px;animation-delay:${(t.x / 260 - 6 - (i * 37 % 10) / 14).toFixed(2)}s"></i>`).join('') + map.chimneys.map((c, i) => smoke(c.x, c.y, c.k, i ? .5 : 0, i ? 6 : 4, look)).join('') + (look.bits ? floating(look.bits, extra, map.height) : '');
    map.spots.forEach((p, i) => {
      const n = first + i, l = levelAt(n), state: State = n < at ? 'done' : n === at ? 'current' : 'locked';
      const b = h('button', { class: `vw-note ${state}${n === picked && n !== at ? ' on' : ''}`, style: { left: `${p.x}px`, top: `${p.y}px` }, 'aria-label': `${name(w)}, ${say('level', 'niveau', 'nivel')} ${i + 1}, ${levelTitle(l)}, ${state === 'done' ? say('passed', 'réussi', 'superado') : state === 'current' ? say('to play', 'à jouer', 'por jugar') : say('closed', 'fermé', 'cerrado')}`, onclick: (e: Event) => { e.stopPropagation(); pick(n); } });
      b.innerHTML = noteSvg(i + 1, state, l.kind === 'song' || l.kind === 'exercise' || l.kind === 'score'); notes.set(n, b); field.append(b);
    });
    if (w === mine) { const p = map.beside(at - first), pal = h('div', { class: `vw-noto${look.helmet ? ' glass' : ''}`, style: { left: `${p.x - 43}px`, top: `${p.y - 63}px` } }, noto(at - first === PER_WORLD - 1 ? 'mascot-happy' : 'mascot-wave', 88)); field.append(pal); home = map.spots[at - first].y - TOP; }
    const sign = h('div', { class: `vw-sign${w ? ' far' : ''}` }, h('div', { class: 'vw-board' }, h('small', {}, name(w)), h('h2', {}, worldTitle(w))), at < first && !o.open ? h('button', { class: 'vw-tag', onclick: (e: Event) => { e.stopPropagation(); o.onJump(w); } }, say('Open with a challenge', 'Ouvrir avec un défi', 'Abrir con un reto')) : w === mine && o.onScores ? h('button', { class: 'vw-tag', onclick: (e: Event) => { e.stopPropagation(); o.onScores!(); } }, say('My scores', 'Mes partitions', 'Mis partituras')) : '');
    const way = h('div', { class: `vw-clouds${w + 1 < worlds && lookOf(w + 1).air === 'fish' ? ' waves' : ''}`, style: { width: `${width}px` } });
    const haze = (c: string, stops: [string, number][]) => `linear-gradient(${stops.map(([a, at]) => `${c}${a} ${at}%`).join(',')})`, fog = h('div', { class: 'vw-fog' }), puffs = h('div', { class: 'vw-before', style: { width: `${width}px` } }), mist = h('div', { class: 'vw-mist', style: { width: `${width}px` } });
    if (next) { fog.style.background = haze(edge(next), [['00', 0], ['14', 25], ['47', 50], ['99', 72], ['ff', 100]]); way.innerHTML = clouds(next, `c${w}`, width, w); puffs.innerHTML = loose(next, width, w, false); }
    if (w) { mist.style.background = haze(edge(look), [['ff', 0], ['c8', 22], ['73', 48], ['2b', 74], ['00', 100]]); mist.innerHTML = loose(look, width, w, true); }
    outs[w] = [way, puffs]; ins[w] = mist;
    box.replaceChildren(field, next ? fog : '', next ? puffs : '', flock(look, 0), flock(look, -9.5), w ? mist : '', way, sign);
    follow();
  };
  boxes.push(...Array.from({ length: worlds }, (_, w) => h('section', { class: 'vw-world', 'aria-label': `${name(w)}, ${worldTitle(w)}`, style: { height: `${HEIGHT - TOP}px`, background: lookOf(w).hills[3] }, onclick: () => pick(at) })));
  const mount = (w: number, on: boolean) => { const box = boxes[w]; if (on === !!box.firstChild) return; if (on) build(w, box); else { for (let i = 0; i < PER_WORLD; i++) notes.delete(firstOf(w) + i); box.replaceChildren(); } };
  const measure = () => { const need = Math.max(12, Math.ceil((Math.min(WIDEST, innerWidth) - ROAD) / 2)); if (need <= extra) return; extra = need; lands.clear(); boxes.forEach((b, w) => { if (b.firstChild) { b.replaceChildren(); mount(w, true); } }); };

  // back to Noto, when the next level is off the screen
  const back = h('button', { class: 'vw-home', hidden: true, 'aria-label': say('Back to my level', 'Revenir à mon niveau', 'Volver a mi nivel'), onclick: () => { pick(at); scrollTo({ top: place(), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }, h('img', { src: './noteo/noto-g.svg', alt: '', width: 34, height: 34 }));
  const place = () => Math.max(0, boxes[mine].getBoundingClientRect().top + scrollY + home - innerHeight * .58);
  const look = () => { const y = boxes[mine].getBoundingClientRect().top + home; back.hidden = y > 40 && y < innerHeight - 120; back.classList.toggle('up', y <= 40); follow(); };
  const near = new IntersectionObserver((list) => list.forEach((e) => mount(boxes.indexOf(e.target as HTMLElement), e.isIntersecting)), { rootMargin: '900px 0px' }), seen = new IntersectionObserver((list) => list.forEach((e) => e.target.classList.toggle('rest', !e.isIntersecting)));
  const alive = (then: () => void) => () => { if (page.isConnected) return then(); removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); near.disconnect(); seen.disconnect(); };
  const onScroll = alive(look), onResize = alive(() => { measure(); look(); });
  page.append(...boxes, h('div', { class: 'vw-dock' }, back, card));
  measure(); mount(mine, true); pick(at);
  requestAnimationFrame(() => { if (!page.isConnected) return; scrollTo(0, place()); boxes.forEach((b) => { near.observe(b); seen.observe(b); }); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onResize); look(); setTimeout(ahead, 600); });
  return page;
}
