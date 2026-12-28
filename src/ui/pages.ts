/** The pages around the games: the days in a row, the player's progress, the first visit and the settings in folded menus. */
import './pages.css';
import { h } from './dom';
import { WORLDS, PER_WORLD, LAST, loadProgress, type Level } from '../core/worlds';
import { EXERCISES } from '../core/exercises';
import { exerciseTitle } from './tiers';
import { songTitle } from './games';
import type { GameId } from '../core/journey';
import { tipTitle } from './tips';
import { avatarPicker } from './avatars';
import { navIcon } from './nav-icons';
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
export const levelKind = (l: Level): string => (l.kind === 'tip' ? say('Noto’s trick', 'Le truc de Noto', 'El truco de Noto') : l.kind === 'song' || l.kind === 'exercise' ? (l.kind === 'song' && l.game === 'fall' ? say('Note rain', 'Pluie de notes', 'Lluvia de notas') : say('To play on the piano', 'À jouer au piano', 'Para tocar al piano')) : say('Lesson', 'Leçon', 'Lección'));
export const worldTitle = (w: number) => (w < WORLDS.length ? say(...WORLDS[w].title) : say('Endless mode', 'Mode infini', 'Modo infinito'));

const lastDays = (daily: Record<string, number>) => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { xp: daily[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] ?? 0, day: d.toLocaleDateString(say('en', 'fr', 'es'), { weekday: 'narrow' }) }; });
/** The days in a row on a calendar sheet, with Noto beside it. */
const calendar = (n: number): string => `<svg viewBox="0 0 176 172" width="176" height="172" aria-hidden="true"><ellipse cx="88" cy="164" rx="74" ry="7" fill="#1F1B2E" opacity=".12"/><rect x="14" y="22" width="148" height="138" rx="22" fill="#D9D4EA"/><rect x="14" y="16" width="148" height="138" rx="22" fill="#fff"/><path d="M14 58V38a22 22 0 0 1 22-22h104a22 22 0 0 1 22 22v20z" fill="#FF9A1F"/><path d="M14 58h148v6H14z" fill="#D9790A"/><rect x="14" y="16" width="148" height="138" rx="22" fill="none" stroke="#1F1B2E" stroke-width="4"/><path d="M52 6v24M124 6v24" stroke="#1F1B2E" stroke-width="10" stroke-linecap="round"/><path d="M52 8v20M124 8v20" stroke="#fff" stroke-width="4" stroke-linecap="round"/><text x="88" y="${n > 99 ? 128 : 134}" font-size="${n > 99 ? 56 : 74}" font-weight="900" text-anchor="middle" fill="#1F1B2E">${n}</text></svg>`;
/** After the first lesson of the day: the number of days in a row, and the week as a line of music (a day played is a note, a day without piano a rest). */
export function streakPage(streak: number, daily: Record<string, number>, next: () => void): HTMLElement {
  const sheet = h('div', { class: 'st-cal' }), week = h('div', { class: 'st-week' }), X = (i: number) => 24 + i * 44, count = Math.max(1, streak);
  sheet.innerHTML = calendar(count); sheet.append(noto('mascot-happy', 84));
  week.innerHTML = `<svg viewBox="0 0 316 106" role="img" aria-label="${lastDays(daily).filter((d) => d.xp).length} / 7"><path d="M4 52H312" stroke="#A79FC4" stroke-width="2"/><path d="M312 30V74" stroke="#1F1B2E" stroke-width="3"/>${lastDays(daily).map((d, i) => `${d.xp ? `<path d="M${X(i) + 9} 49V10" stroke="${i === 6 ? '#D9790A' : '#1F1B2E'}" stroke-width="2.6"/><text x="${X(i) - 9.5}" y="52" font-family="Bravura" font-size="64" fill="${i === 6 ? '#D9790A' : '#1F1B2E'}">&#xE0A4;</text>` : `<text x="${X(i) - 8}" y="52" font-family="Bravura" font-size="54" fill="#A9A3C0">&#xE4E5;</text>`}<text x="${X(i)}" y="99" font-size="16" font-weight="900" text-anchor="middle" fill="${d.xp ? '#1F1B2E' : '#7C76A0'}">${d.day}</text>`).join('')}</svg>`;
  return h('div', { class: 'tl pl' }, h('div', { class: 'tl-mid pl-stage' }, h('div', { class: 'pl-end' }, sheet, h('h2', { class: 'st-t' }, count > 1 ? say(`${count} days in a row!`, `${count} jours de suite !`, `¡${count} días seguidos!`) : say('First day!', 'Premier jour !', '¡Primer día!')),
    week, h('p', { class: 'pl-sub' }, say('A day played, a note. A day without piano, a rest.', 'Un jour joué, une note. Un jour sans piano, un silence.', 'Un día tocado, una nota. Un día sin piano, un silencio.')))),
  h('div', { class: 'pl-foot' }, checkBar(h('button', { class: 'pl-go', onclick: next }, say('Continue', 'Continuer', 'Continuar')))));
}

export function progressPage(o: { name: string; avatar: Element; streak: number; best: number; xp: number; daily: Record<string, number> }): HTMLElement {
  const at = loadProgress().at, tile = (icon: Element, value: string, label: string) => h('div', { class: 'pg-tile' }, icon, h('b', {}, value), h('span', {}, label)), days = lastDays(o.daily), most = Math.max(30, ...days.map((d) => d.xp));
  return h('div', { class: 'pg' }, h('div', { class: 'pg-me' }, o.avatar, h('div', {}, h('h2', {}, o.name), h('span', {}, at >= LAST ? worldTitle(WORLDS.length) : `${say('World', 'Monde', 'Mundo')} ${Math.floor(at / PER_WORLD) + 1}, ${say('level', 'niveau', 'nivel')} ${(at % PER_WORLD) + 1} : ${worldTitle(Math.floor(at / PER_WORLD))}`))),
    h('div', { class: 'pg-tiles' }, tile(navIcon('days'), String(o.streak), say(`days in a row, best ${o.best}`, `jours de suite, record ${o.best}`, `días seguidos, récord ${o.best}`)), tile(img('star-g', 30), String(at), say('levels passed', 'niveaux réussis', 'niveles superados')), tile(navIcon('notes'), String(o.xp), 'XP')),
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

export interface Welcome { name: string; avatar: string; age: AgeBand }
/** First visit: first name and icon, then the age bar. */
export function welcomePage(o: { langs: () => HTMLElement; lang: () => 'en' | 'fr' | 'es'; start: (w: Welcome) => void }): HTMLElement {
  const w: Welcome = { name: '', avatar: 'noto', age: '18+' }, page = h('div', { class: 'wl' });
  let step = 0;
  const draw = () => {
    const next = (label: string) => h('button', { class: 'wd-go', onclick: () => { if (step) o.start(w); else { step = 1; draw(); } } }, h('b', {}, label));
    const dots = h('div', { class: 'wl-dots' }, ...[0, 1].map((i) => h('i', { class: i <= step ? 'on' : '' })));
    const back = step ? h('button', { class: 'wl-back', 'aria-label': say('Back', 'Retour', 'Volver'), onclick: () => { step = 0; draw(); } }, img('i-back', 24)) : h('span', {});
    const parts = step === 0
      ? [noto('mascot-wave', 116), h('h1', {}, say('Hi, I’m Noto! And you?', 'Salut, moi c’est Noto ! Et toi ?', '¡Hola, soy Noto! ¿Y tú?')), h('input', { type: 'text', class: 'wl-name', value: w.name, maxlength: '24', autocomplete: 'given-name', 'aria-label': say('Your first name', 'Ton prénom', 'Tu nombre'), placeholder: say('Your first name', 'Ton prénom', 'Tu nombre'), oninput: (e: Event) => { w.name = (e.target as HTMLInputElement).value; } }), h('p', {}, say('Pick your icon', 'Choisis ton icône', 'Elige tu icono')), avatarPicker(w.avatar, o.lang(), (id) => { w.avatar = id; }), next(say('Continue', 'Continuer', 'Continuar'))]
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
