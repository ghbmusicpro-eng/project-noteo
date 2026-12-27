/**
 * Entry menu (mockup pages 2-3): greeting, three stacked actions (Continue, Import, then
 * Games / My pieces / Warm-up), a stage card with the mascot on a keyboard, and three cards
 * (daily goal ring, streak week, resume piece). One column on phones. The import flow is a
 * centred dialog on PC and a bottom sheet on phones (PDF, MusicXML recommended, MIDI).
 */
import { h } from './dom';
import { homeMascot } from './mascot';
import { getLang } from '../i18n/strings';

const DAILY = 'noteo.daily.v1';
export const dailyXp = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(DAILY) || '{}'); } catch { return {}; } };
export function addDailyXp(day: string, xp: number) { const d = dailyXp(); d[day] = (d[day] ?? 0) + xp; try { localStorage.setItem(DAILY, JSON.stringify(d)); } catch { /* quota */ } }

const S = {
  en: { hi: 'Good evening', title: 'Ready to play a little?', streak: 'One more 3-minute lesson keeps your {n}-day streak.', first: 'Start with your very first note', cont: 'Continue', imp: 'Import a piece', fmt: 'PDF · MusicXML · MIDI', games: 'Games', pieces: 'My pieces', warm: 'Warm-up', bubble: 'Shall we play C D E tonight?', goal: 'Daily goal', goalSub: 'More than a short lesson', yourStreak: 'Your streak', days: '{n} days', week: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], resume: 'Resume your piece', resumeBtn: 'Resume ›', none: 'Import a piece to see it here', sheet: 'Import a piece', pdf: 'PDF', pdfSub: 'Recognised automatically, check the result', mxl: 'MusicXML / MXL', mxlSub: 'Recommended · most precise', midi: 'MIDI', midiSub: 'Notes and timing, no printed marks', drop: 'Drop your file here', cancel: 'Cancel' },
  fr: { hi: 'Bonsoir', title: 'Prêt à jouer un peu ?', streak: 'Encore une leçon de 3 minutes pour garder ta série de {n} jours.', first: 'Commence par ta première note', cont: 'Continuer', imp: 'Importer un morceau', fmt: 'PDF · MusicXML · MIDI', games: 'Jeux', pieces: 'Mes morceaux', warm: 'Échauffement', bubble: 'On joue Do Ré Mi ce soir ?', goal: 'Objectif du jour', goalSub: 'Plus qu’une petite leçon', yourStreak: 'Ta série', days: '{n} jours', week: ['L', 'M', 'M', 'J', 'V', 'S', 'D'], resume: 'Reprendre ton morceau', resumeBtn: 'Reprendre ›', none: 'Importe un morceau pour le voir ici', sheet: 'Importer un morceau', pdf: 'PDF', pdfSub: 'Reconnu automatiquement, à vérifier', mxl: 'MusicXML / MXL', mxlSub: 'Recommandé · le plus précis', midi: 'MIDI', midiSub: 'Notes et rythme, sans signes écrits', drop: 'Dépose ton fichier ici', cancel: 'Annuler' },
  es: { hi: 'Buenas noches', title: '¿Listo para tocar un poco?', streak: 'Una lección más de 3 minutos para mantener tu racha de {n} días.', first: 'Empieza con tu primera nota', cont: 'Continuar', imp: 'Importar una pieza', fmt: 'PDF · MusicXML · MIDI', games: 'Juegos', pieces: 'Mis piezas', warm: 'Calentamiento', bubble: '¿Tocamos Do Re Mi esta noche?', goal: 'Objetivo del día', goalSub: 'Más que una lección corta', yourStreak: 'Tu racha', days: '{n} días', week: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], resume: 'Retoma tu pieza', resumeBtn: 'Retomar ›', none: 'Importa una pieza para verla aquí', sheet: 'Importar una pieza', pdf: 'PDF', pdfSub: 'Reconocido automáticamente, revísalo', mxl: 'MusicXML / MXL', mxlSub: 'Recomendado · el más preciso', midi: 'MIDI', midiSub: 'Notas y ritmo, sin signos escritos', drop: 'Suelta tu archivo aquí', cancel: 'Cancelar' },
};
const tr = () => S[(getLang() as keyof typeof S) in S ? (getLang() as keyof typeof S) : 'en'];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

export interface HomeCtx {
  name: string; streak: number; today: string; goal: number;
  continueLabel: string | null; resume: { title: string; detail: string; pct: number } | null;
  onContinue: () => void; onGames: () => void; onPieces: () => void; onWarmup: () => void; onResume: () => void;
  onFile: (name: string, bytes: Uint8Array) => void;
}

/** Import: centred dialog on PC, bottom sheet on phones (same markup, CSS decides). */
export function importSheet(onFile: HomeCtx['onFile']) {
  const L = tr();
  const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const pickFile = (accept: string) => {
    const input = h('input', { type: 'file', accept, style: { display: 'none' }, onchange: async (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; close(); onFile(f.name, new Uint8Array(await f.arrayBuffer()));
    } }) as HTMLInputElement;
    input.click();
  };
  const opt = (icon: string, title: string, sub: string, accept: string, rec = false) => h('button', { class: 'nt-opt' + (rec ? ' rec' : ''), onclick: () => pickFile(accept) },
    h('img', { src: `./noteo/${icon}.svg`, alt: '' }), h('span', {}, h('b', {}, title), h('small', {}, sub)));
  const drop = h('div', { class: 'nt-drop' }, L.drop);
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) { close(); onFile(f.name, new Uint8Array(await f.arrayBuffer())); } });
  const wrap = h('div', { class: 'nt-scrim', onclick: (e: Event) => { if (e.target === wrap) close(); } },
    h('div', { class: 'nt-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': L.sheet },
      h('h2', {}, L.sheet), drop,
      opt('i-score', L.mxl, L.mxlSub, '.mxl,.xml,.musicxml', true), opt('i-upload', L.pdf, (window as unknown as { noteoDesktop?: { omr?: unknown } }).noteoDesktop?.omr ? L.pdfSub : { en: 'On the web: display only, it will not become a piece to learn', fr: 'Sur le web : affichage seul, il ne devient pas un morceau à apprendre', es: 'En la web: solo se muestra, no se convierte en una pieza para aprender' }[(getLang() as 'en' | 'fr' | 'es')], '.pdf'), opt('i-midi', L.midi, L.midiSub, '.mid,.midi'),
      h('button', { class: 'nt-btn white', onclick: close }, L.cancel)));
  document.addEventListener('keydown', esc);
  document.body.append(wrap);
  (wrap.querySelector('.nt-opt') as HTMLElement)?.focus();
}

export function homeScreen(c: HomeCtx): HTMLElement {
  const L = tr();
  const xp = dailyXp()[c.today] ?? 0, pct = Math.min(1, xp / c.goal);
  const R = 34, CIRC = 2 * Math.PI * R;
  const ring = h('div', { class: 'nt-ring', role: 'img', 'aria-label': `${xp} / ${c.goal} XP` });
  ring.innerHTML = `<svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${R}" fill="none" stroke="var(--line)" stroke-width="10"/><circle cx="42" cy="42" r="${R}" fill="none" stroke="var(--sun)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC * (1 - pct)}" transform="rotate(-90 42 42)"/></svg><img src="./noteo/gem-g.svg" alt="">`;
  // week dots, Monday first; today = orange, practised days = sun with a check
  const d = dailyXp(), now = new Date(c.today + 'T12:00:00'), dow = (now.getDay() + 6) % 7;
  const week = L.week.map((lbl, i) => {
    const day = new Date(now); day.setDate(now.getDate() - dow + i);
    const key = day.toISOString().slice(0, 10), done = (d[key] ?? 0) > 0;
    return h('div', { class: 'nt-day' }, h('small', {}, lbl), h('i', { class: i === dow ? 'today' : done ? 'done' : '' }, done && i !== dow ? '✓' : ''));
  });
  const bigBtn = (cls: string, label: string, sub: string, fn: () => void) => h('button', { class: `nt-btn ${cls} big`, onclick: fn }, h('span', {}, label), sub ? h('small', {}, sub + ' ›') : '');
  const stage = h('div', { class: 'nt-stage' }, h('div', { class: 'nt-bubble' }, L.bubble), homeMascot(), h('div', { class: 'nt-keys', 'aria-hidden': 'true' }, ...Array.from({ length: 6 }, () => h('i'))));
  return h('div', { class: 'nt-home' },
    h('div', { class: 'nt-hero' },
      h('div', { class: 'nt-left' },
        h('p', { class: 'nt-kicker' }, `${L.hi} ${c.name}`),
        h('h1', {}, L.title),
        h('p', { class: 'nt-lead' }, fill(L.streak, { n: c.streak })),
        h('div', { class: 'nt-actions' },
          bigBtn('orange', c.continueLabel ? L.cont : L.first, c.continueLabel ?? '', c.onContinue),
          bigBtn('indigo', L.imp, L.fmt, () => importSheet(c.onFile)),
          h('div', { class: 'nt-row3' }, h('button', { class: 'nt-btn white', onclick: c.onGames }, L.games), h('button', { class: 'nt-btn white', onclick: c.onPieces }, L.pieces), h('button', { class: 'nt-btn white', onclick: c.onWarmup }, L.warm)))),
      stage),
    h('div', { class: 'nt-cards' },
      h('section', { class: 'nt-card goal' }, ring, h('div', {}, h('p', { class: 'nt-kicker' }, L.goal), h('b', { class: 'nt-big' }, `${xp} / ${c.goal} XP`), h('small', {}, L.goalSub))),
      h('section', { class: 'nt-card' }, h('div', { class: 'nt-cardhead' }, h('p', { class: 'nt-kicker' }, L.yourStreak), h('span', { class: 'nt-pill sun' }, h('img', { src: './noteo/flame-g.svg', alt: '' }), fill(L.days, { n: c.streak }))), h('div', { class: 'nt-week' }, ...week)),
      h('section', { class: 'nt-card' }, h('p', { class: 'nt-kicker' }, L.resume),
        c.resume ? h('div', {}, h('div', { class: 'nt-cardhead' }, h('b', { class: 'nt-title' }, c.resume.title), h('small', {}, c.resume.detail)), h('div', { class: 'nt-bar' }, h('i', { style: { width: Math.round(c.resume.pct * 100) + '%' } })), h('div', { class: 'nt-cardhead' }, h('small', { class: 'nt-indigo' }, `${Math.round(c.resume.pct * 100)} %`), h('button', { class: 'nt-link', onclick: c.onResume }, L.resumeBtn)))
          : h('p', { class: 'nt-muted' }, L.none))));
}
