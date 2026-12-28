/** The pages around the games: the path of worlds, the player's progress, the first visit and the settings in folded menus. */
import './pages.css';
import { h } from './dom';
import { WORLDS, PER_WORLD, LAST, levelAt, loadProgress, type Level } from '../core/worlds';
import { EXERCISES } from '../core/exercises';
import { exerciseTitle } from './tiers';
import { songTitle } from './games';
import type { GameId } from '../core/journey';
import { tipTitle } from './tips';
import { avatarPicker } from './avatars';
import { checkBar, noto, slider } from './play';
import { say } from './stave';

const COLORS = ['#4C5BD4', '#0B7A4E', '#B45309', '#B83280', '#0E7490', '#6D4BD8', '#C2410C', '#2563EB', '#15803D', '#1F1B2E'];
const img = (n: string, w = 40, cls = '') => h('img', { src: `./noteo/${n}.svg`, alt: '', width: w, height: w, class: cls });
/** What a lesson is about, by its first kind of question. */
const TOPICS: Partial<Record<GameId, [string, string, string]>> = {
  feed: ['Read the notes', 'Lire les notes', 'Leer las notas'], pairs: ['Read the notes', 'Lire les notes', 'Leer las notas'], repeat: ['Play by ear', 'Jouer d’oreille', 'Tocar de oído'], dictation: ['Play by ear', 'Jouer d’oreille', 'Tocar de oído'],
  climb: ['Build the scale', 'Construire la gamme', 'Construir la escala'], measure: ['Count the beats', 'Compter les temps', 'Contar los tiempos'], dynamics: ['Soft or loud', 'Doux ou fort', 'Suave o fuerte'], intervals: ['Name the interval', 'Reconnaître les intervalles', 'Reconocer los intervalos'],
  chords: ['Name the chord', 'Reconnaître les accords', 'Reconocer los acordes'], build: ['Build the chord', 'Construire les accords', 'Construir los acordes'], inversions: ['Name the inversion', 'Reconnaître les renversements', 'Reconocer las inversiones'], progressions: ['Guess the next chord', 'Deviner l’accord', 'Adivinar el acorde'],
};
export const levelTitle = (l: Level): string => (l.kind === 'tip' ? tipTitle(l.tip) : l.kind === 'lesson' ? say(...TOPICS[l.games[0]]!) : l.kind === 'song' ? songTitle(l.game, l.level) : l.kind === 'note' ? say('Which note is this?', 'Quelle est cette note ?', '¿Qué nota es?') : l.kind === 'score' ? say('Import your score', 'Importe ta partition', 'Importa tu partitura') : exerciseTitle(EXERCISES.find((e) => e.id === l.ex)!));
const levelKind = (l: Level): string => (l.kind === 'tip' ? say('Noto’s trick', 'Le truc de Noto', 'El truco de Noto') : l.kind === 'song' || l.kind === 'exercise' ? (l.kind === 'song' && l.game === 'fall' ? 'Piano Tiles' : say('To play on the piano', 'À jouer au piano', 'Para tocar al piano')) : say('Lesson', 'Leçon', 'Lección'));
const worldTitle = (w: number) => (w < WORLDS.length ? say(...WORLDS[w].title) : say('Endless mode', 'Mode infini', 'Modo infinito'));
const SHIFT = [0, 48, 72, 48, 0, -48, -72, -48];

/** Home: the path, one circle per lesson. A tap opens a bubble with the name of the lesson and its button. */
export function worldsPage(o: { open?: boolean; onLevel: (n: number) => void; onJump: (world: number) => void; onScores?: () => void }): HTMLElement {
  const at = loadProgress().at, page = h('div', { class: 'wd' });
  let bubble: HTMLElement | null = null, shownFor = -1;
  const close = () => { bubble?.remove(); bubble = null; shownFor = -1; };
  page.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.wd-node,.wd-pop')) close(); });
  const show = (n: number, l: Level, state: string, step: HTMLElement, shift: number) => {
    if (shownFor === n) return close();
    close(); shownFor = n;
    const free = state !== 'locked' || o.open;
    bubble = h('div', { class: `wd-pop ${free ? '' : 'locked'}`, style: { marginLeft: `${-shift}px`, '--tip': `${shift}px` } }, h('b', {}, levelTitle(l)), h('span', {}, free ? `${levelKind(l)} · ${say('level', 'niveau', 'nivel')} ${n + 1}` : say('Finish the lessons before this one to open it.', 'Termine les leçons d’avant pour ouvrir celle-ci.', 'Termina las lecciones anteriores para abrir esta.')),
      h('button', { disabled: !free, onclick: () => o.onLevel(n) }, !free ? say('Locked', 'Verrouillé', 'Bloqueado') : state === 'done' ? say('Do it again', 'Refaire', 'Repetir') : `${say('Start', 'Commencer', 'Empezar')} +${l.kind === 'tip' ? 10 : 15} XP`));
    step.append(bubble);
    bubble.scrollIntoView({ block: 'nearest' });
  };
  if (o.onScores) page.append(h('button', { class: 'wd-jump', onclick: o.onScores }, say('My scores', 'Mes partitions', 'Mis partituras')));
  const worlds = at >= LAST ? WORLDS.length + 1 : WORLDS.length;
  for (let w = 0; w < worlds; w++) {
    const endless = w === WORLDS.length, first = endless ? LAST + Math.floor((at - LAST) / PER_WORLD) * PER_WORLD : w * PER_WORLD, locked = at < first;
    const box = h('section', { class: `wd-world${locked ? ' locked' : ''}`, style: { '--wc': COLORS[w % COLORS.length] } });
    box.append(h('header', {}, h('div', {}, h('small', {}, endless ? '∞' : `${say('World', 'Monde', 'Mundo')} ${w + 1}`), h('b', {}, worldTitle(w))),
      locked ? h('button', { class: 'wd-jump', onclick: () => o.onJump(w) }, say('Jump here', 'Sauter ici', 'Saltar aquí')) : h('span', {}, `${Math.max(0, Math.min(PER_WORLD, at - first))} / ${PER_WORLD}`)));
    if (!locked || o.open || at >= first - PER_WORLD) {
      const list = h('div', { class: 'wd-list' });
      for (let i = 0; i < PER_WORLD; i++) {
        const n = first + i, l = levelAt(n), state = n < at ? 'done' : n === at ? 'current' : 'locked', boss = i === PER_WORLD - 1, shift = SHIFT[i % SHIFT.length];
        const icon = boss ? 'i-trophy' : l.kind === 'tip' ? 'noto-g' : l.kind === 'score' ? 'i-upload' : l.kind === 'song' || l.kind === 'exercise' ? 'i-note' : 'star-g';
        const step: HTMLElement = h('div', { class: `wd-step ${state}`, style: { marginLeft: `${shift * 2}px` } }, state === 'current' ? h('div', { class: 'wd-start' }, say('Start', 'Commencer', 'Empezar')) : '',
          h('button', { class: `wd-node ${state} ${l.kind}${boss ? ' boss' : ''}`, 'aria-label': `${n + 1}. ${levelTitle(l)}`, onclick: () => show(n, l, state, step, shift) }, img(icon, l.kind === 'tip' ? 56 : 38)), state === 'current' && l.kind !== 'tip' ? noto('mascot-wave', 84) : '');
        list.append(step);
      }
      box.append(list);
    }
    page.append(box);
  }
  requestAnimationFrame(() => { if (at) page.querySelector('.wd-step.current')?.scrollIntoView({ block: 'center' }); });
  return page;
}

const lastDays = (daily: Record<string, number>) => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { xp: daily[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] ?? 0, day: d.toLocaleDateString(say('en', 'fr', 'es'), { weekday: 'narrow' }) }; });
/** After the first lesson of the day: the flame, the number of days in a row and the week. */
export function streakPage(streak: number, daily: Record<string, number>, next: () => void): HTMLElement {
  return h('div', { class: 'tl pl' }, h('div', { class: 'tl-mid pl-stage' }, h('div', { class: 'pl-end' }, img('flame-g', 128), h('strong', { class: 'st-n' }, String(streak)), h('h2', {}, say(streak > 1 ? 'days in a row!' : 'day in a row!', streak > 1 ? 'jours d’affilée !' : 'premier jour !', streak > 1 ? '¡días seguidos!' : '¡primer día!')),
    h('div', { class: 'st-week' }, ...lastDays(daily).map((d) => h('div', { class: d.xp ? 'on' : '' }, h('small', {}, d.day), h('i', {}, d.xp ? '✓' : '')))), h('p', { class: 'pl-sub' }, say('Come back tomorrow to keep your streak.', 'Reviens demain pour garder ta série.', 'Vuelve mañana para mantener tu racha.')))),
  h('div', { class: 'pl-foot' }, checkBar(h('button', { class: 'pl-go', onclick: next }, say('Continue', 'Continuer', 'Continuar')))));
}

export function progressPage(o: { name: string; avatar: Element; streak: number; best: number; xp: number; daily: Record<string, number> }): HTMLElement {
  const at = loadProgress().at, tile = (icon: string, value: string, label: string) => h('div', { class: 'pg-tile' }, img(icon, 30), h('b', {}, value), h('span', {}, label)), days = lastDays(o.daily), most = Math.max(30, ...days.map((d) => d.xp));
  return h('div', { class: 'pg' }, h('div', { class: 'pg-me' }, o.avatar, h('div', {}, h('h2', {}, o.name), h('span', {}, `${say('Level', 'Niveau', 'Nivel')} ${at + 1} · ${worldTitle(Math.floor(Math.min(at, LAST) / PER_WORLD))}`))),
    h('div', { class: 'pg-tiles' }, tile('flame-g', String(o.streak), say(`days in a row, best ${o.best}`, `jours de suite, record ${o.best}`, `días seguidos, récord ${o.best}`)), tile('star-g', String(at), say('levels passed', 'niveaux réussis', 'niveles superados')), tile('gem-g', String(o.xp), 'XP')),
    h('section', { class: 'pg-card' }, h('h3', {}, say('This week', 'Cette semaine', 'Esta semana')), h('div', { class: 'pg-week' }, ...days.map((d) => h('div', {}, h('small', {}, d.xp ? String(d.xp) : ''), h('i', { style: { height: `${6 + (d.xp / most) * 84}px` }, class: d.xp ? 'on' : '' }), h('span', {}, d.day))))),
    h('section', { class: 'pg-card' }, h('h3', {}, say('Your worlds', 'Tes mondes', 'Tus mundos')), ...WORLDS.map((_, w) => { const n = Math.max(0, Math.min(PER_WORLD, at - w * PER_WORLD)); return h('div', { class: 'pg-world', style: { '--wc': COLORS[w] } }, h('span', {}, `${w + 1}. ${worldTitle(w)}`), h('b', {}, n === PER_WORLD ? '✓' : `${n}/${PER_WORLD}`), h('div', { class: 'pg-bar' }, h('i', { style: { width: `${(n / PER_WORLD) * 100}%` } }))); })));
}

export type AgeBand = '0-12' | '13-15' | '16-17' | '18+';
export const AGES: AgeBand[] = ['0-12', '13-15', '16-17', '18+'];
export const ageName = (a: AgeBand): string => ({ '0-12': say('12 and under', '12 ans et moins', '12 años o menos'), '13-15': say('13 to 15', '13 à 15 ans', '13 a 15 años'), '16-17': say('16 to 17', '16 à 17 ans', '16 a 17 años'), '18+': say('18 and over', '18 ans et plus', '18 años o más') })[a];
/** The age bar: one cursor, four bands. */
export function ageBar(value: AgeBand, onPick: (a: AgeBand) => void): HTMLElement {
  const word = h('b', {}, ageName(value));
  return h('div', { class: 'ag' }, word, slider(AGES.map((a) => (a === '0-12' ? '≤ 12' : a === '18+' ? '18 +' : a.replace('-', '–'))), AGES.indexOf(value), say('Your age', 'Ton âge', 'Tu edad'), (i) => { word.textContent = ageName(AGES[i]); onPick(AGES[i]); }));
}

export interface Welcome { kid: boolean; name: string; avatar: string; age: AgeBand }
/** First visit: child or grown-up, first name and icon, then the age bar. */
export function welcomePage(o: { langs: () => HTMLElement; lang: () => 'en' | 'fr' | 'es'; start: (w: Welcome) => void }): HTMLElement {
  const w: Welcome = { kid: false, name: '', avatar: 'noto', age: '18+' }, page = h('div', { class: 'wl' });
  let step = 0;
  const draw = () => {
    const next = (label = say('Continue', 'Continuer', 'Continuar')) => h('button', { class: 'wd-go one', onclick: () => { if (step === 2) o.start(w); else { step++; draw(); } } }, h('b', {}, label));
    const choice = (kid: boolean, mood: 'mascot-happy' | 'mascot-crown', title: string) => h('button', { class: 'wl-choice', onclick: () => { w.kid = kid; w.age = kid ? '0-12' : '18+'; step = 1; draw(); } }, noto(mood, 104), h('b', {}, title));
    const dots = h('div', { class: 'wl-dots' }, ...[0, 1, 2].map((i) => h('i', { class: i <= step ? 'on' : '' })));
    const back = step ? h('button', { class: 'wl-back', 'aria-label': say('Back', 'Retour', 'Volver'), onclick: () => { step--; draw(); } }, img('i-back', 24)) : h('span', {});
    const parts = step === 0
      ? [noto('mascot-wave', 132), h('h1', {}, say('Hi, I’m Noto!', 'Salut, moi c’est Noto !', '¡Hola, soy Noto!')), h('p', {}, say('Who is going to play?', 'Qui va jouer ?', '¿Quién va a tocar?')), h('div', { class: 'wl-two' }, choice(true, 'mascot-happy', say('A child', 'Un enfant', 'Un niño o una niña')), choice(false, 'mascot-crown', say('A teen or adult', 'Un ado ou un adulte', 'Joven o adulto')))]
      : step === 1
        ? [h('h1', {}, say('What’s your name?', 'Comment tu t’appelles ?', '¿Cómo te llamas?')), h('input', { type: 'text', class: 'wl-name', value: w.name, maxlength: '24', autocomplete: 'given-name', placeholder: say('Your first name', 'Ton prénom', 'Tu nombre'), oninput: (e: Event) => { w.name = (e.target as HTMLInputElement).value; } }), h('p', {}, say('Pick your icon', 'Choisis ton icône', 'Elige tu icono')), avatarPicker(w.avatar, o.lang(), (id) => { w.avatar = id; }), next()]
        : [noto('mascot-think', 110), h('h1', {}, say('How old are you?', 'Tu as quel âge ?', '¿Cuántos años tienes?')), h('p', {}, say('It stays on this device.', 'Ça reste sur cet appareil.', 'Se queda en este dispositivo.')), ageBar(w.age, (a) => { w.age = a; }), next(say('Let’s go!', 'C’est parti !', '¡Vamos!'))];
    page.replaceChildren(h('div', { class: 'wl-top' }, back, dots, step ? h('span', {}) : o.langs()), h('div', { class: 'wl-mid' }, ...parts));
  };
  draw();
  return page;
}

let opened = '';
export const closeMenus = () => { opened = ''; };
/** One folded menu of the settings. It stays open when a choice inside draws the page again. */
export const menu = (id: string, title: string, hint: string, ...content: (Node | string | null)[]): HTMLElement => {
  const el = h('details', { class: 'sm', name: 'settings', open: opened === id }, h('summary', {}, h('span', {}, h('b', {}, title), h('small', {}, hint))), h('div', {}, ...content.filter((c): c is Node | string => c !== null)));
  el.addEventListener('toggle', () => { if (el.open) opened = id; else if (opened === id && el.isConnected) opened = ''; });
  return el;
};
