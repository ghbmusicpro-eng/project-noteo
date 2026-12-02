import { h } from './dom';
import { getLang } from '../i18n/strings';
import './videos.css';

type L3 = { en: string; fr: string; es: string };
const CATS: { id: string; icon: string; title: L3; lessons: L3[] }[] = [
  { id: 'theory', icon: '𝄞', title: { en: 'Fundamentals of music theory', fr: 'Fondamentaux de la théorie musicale', es: 'Fundamentos de teoría musical' },
    lessons: [{ en: 'Introduction to Piano', fr: 'Introduction au piano', es: 'Introducción al piano' }, { en: 'Rhythm and time signatures', fr: 'Rythme et mesures', es: 'Ritmo y compases' }, { en: 'Intervals', fr: 'Les intervalles', es: 'Intervalos' }, { en: 'Chords and keys', fr: 'Accords et tonalités', es: 'Acordes y tonalidades' }] },
  { id: 'classical', icon: '♪', title: { en: 'How to play classical', fr: 'Jouer du classique', es: 'Cómo tocar clásica' },
    lessons: [{ en: 'Posture and hand position', fr: 'Posture et position des mains', es: 'Postura y posición de manos' }, { en: 'Scales and arpeggios', fr: 'Gammes et arpèges', es: 'Escalas y arpegios' }, { en: 'Your first Bach minuet', fr: 'Votre premier menuet de Bach', es: 'Tu primer minueto de Bach' }] },
  { id: 'jazz', icon: '♯', title: { en: 'How to play jazz', fr: 'Jouer du jazz', es: 'Cómo tocar jazz' },
    lessons: [{ en: 'Seventh chords', fr: 'Accords de septième', es: 'Acordes de séptima' }, { en: 'The ii–V–I progression', fr: 'La progression ii–V–I', es: 'La progresión ii–V–I' }, { en: 'Swing rhythm', fr: 'Le rythme swing', es: 'Ritmo swing' }] },
  { id: 'rnb', icon: '♭', title: { en: 'How to play R&B / blues', fr: 'Jouer du R&B / blues', es: 'Cómo tocar R&B / blues' },
    lessons: [{ en: 'The 12-bar blues', fr: 'Le blues en 12 mesures', es: 'El blues de 12 compases' }, { en: 'Blues scale and licks', fr: 'Gamme blues et phrases', es: 'Escala blues y frases' }, { en: 'R&B chord voicings', fr: 'Voicings d’accords R&B', es: 'Voicings de acordes R&B' }] },
];
const SOON: L3 = { en: 'Coming soon', fr: 'Bientôt', es: 'Próximamente' };
const TITLE: L3 = { en: 'Video lessons', fr: 'Leçons vidéo', es: 'Lecciones en vídeo' };
const SUB: L3 = { en: 'Pick a category and learn at your pace.', fr: 'Choisis une catégorie et apprends à ton rythme.', es: 'Elige una categoría y aprende a tu ritmo.' };

const VIDEO_SRC: Record<string, Record<keyof L3, string>> = {
  'intro': {
    en: '/videos/noteo_intro_piano_EN_voice_music.mp4',
    fr: '/videos/noteo_intro_piano_fr.mp4',
    es: '/videos/noteo_intro_piano_es.mp4',
  },
  'sheet-music': {
    en: '/videos/noteo_video2_sheet_music_en.mp4',
    fr: '/videos/noteo_video2_sheet_music_en.mp4',
    es: '/videos/noteo_video2_sheet_music_en.mp4',
  },
};
const THUMB_AT = 8;

const buildPlayer = (lg: keyof L3, lessonTitle: L3, videoKey: string) => {
  const src = VIDEO_SRC[videoKey]?.[lg] ?? VIDEO_SRC[videoKey]?.en ?? '';
  const video = h('video', { class: 'vid-video', playsinline: true, preload: 'metadata', controlslist: 'nodownload', disablepictureinpicture: true },
    h('source', { src, type: 'video/mp4' }));
  const icon = (path: string) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '22'); svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', path); svg.append(p); return svg;
  };
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const play = h('button', { class: 'vid-control', type: 'button', 'aria-label': 'Play', title: 'Play' }, icon('M8 5v14l11-7Z'));
  const mute = h('button', { class: 'vid-control', type: 'button', 'aria-label': 'Mute', title: 'Mute' }, icon('M11 5 6 9H3v6h3l5 4V5Zm4 3a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14'));
  const volume = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '1', 'aria-label': 'Volume', class: 'vid-volume' });
  const seek = h('input', { type: 'range', min: '0', max: '100', step: '0.1', value: '0', 'aria-label': 'Seek', class: 'vid-seek' });
  const timing = h('span', { class: 'vid-timing', 'aria-live': 'off' }, `0:00 / 0:00`);
  const speed = h('select', { class: 'vid-speed', 'aria-label': 'Playback speed' },
    ...[0.5, 0.75, 1, 1.25, 1.5, 2].map((x) => h('option', { value: String(x), ...(x === 1 ? { selected: true } : {}) }, `${x}×`)));
  const menu = h('button', { class: 'vid-control', type: 'button', 'aria-label': 'Video options', title: 'Video options' }, icon('M5 12h.01M12 12h.01M19 12h.01'));
  const menuPanel = h('div', { class: 'vid-menu' }, h('span', {}, 'Speed'), speed);
  const close = h('button', { class: 'vid-control', type: 'button', 'aria-label': 'Close video', title: 'Close video' }, icon('m6 6 12 12M6 18 18 6'));
  const bottom = h('div', { class: 'vid-bottom' }, h('div', { class: 'vid-left' }, play, mute, volume), h('div', { class: 'vid-seekwrap' }, seek), h('div', { class: 'vid-right' }, timing, speed, menu, close));
  const bar = h('div', { class: 'vid-bar' }, bottom, menuPanel);
  const player = h('div', { class: 'vid-player' }, video, bar);
  const thumb = h('div', { class: 'vid-thumb', 'aria-hidden': 'true' }, h('video', { src, preload: 'metadata', muted: true, playsinline: true }));
  const stop = () => { video.pause(); player.classList.remove('vid-expanded'); menu.setAttribute('aria-expanded', 'false'); };
  const open = h('button', { class: 'vid-ready', type: 'button' }, '▶ Play');
  const status = h('span', { role: 'status', class: 'dim' });
  thumb.querySelector('video')?.addEventListener('loadedmetadata', (e) => { (e.currentTarget as HTMLVideoElement).currentTime = THUMB_AT; }, { once: true });
  open.addEventListener('click', () => {
    player.classList.add('vid-expanded');
    if (player.requestFullscreen) void player.requestFullscreen().catch(() => {});
    video.play().catch(() => { status.textContent = 'Playback unavailable. Please try again.'; stop(); });
  });
  video.addEventListener('click', () => { if (video.paused) void video.play().catch(() => {}); else video.pause(); });
  play.addEventListener('click', () => { if (video.paused) void video.play().catch(() => {}); else video.pause(); });
  video.addEventListener('play', () => { play.setAttribute('aria-label', 'Pause'); play.title = 'Pause'; });
  video.addEventListener('pause', () => { play.setAttribute('aria-label', 'Play'); play.title = 'Play'; });
  video.addEventListener('ended', () => { if (document.fullscreenElement === player) void document.exitFullscreen(); stop(); });
  mute.addEventListener('click', () => {
    video.muted = !video.muted; mute.setAttribute('aria-pressed', String(video.muted));
    mute.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute'); mute.title = video.muted ? 'Unmute' : 'Mute'; volume.value = String(video.muted ? 0 : video.volume);
  });
  volume.addEventListener('input', () => {
    video.volume = Number(volume.value); video.muted = video.volume === 0; mute.setAttribute('aria-pressed', String(video.muted));
    mute.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute'); mute.title = video.muted ? 'Unmute' : 'Mute';
  });
  seek.addEventListener('input', () => {
    const d = Number(seek.max); if (d > 0 && Number.isFinite(video.duration)) video.currentTime = (Number(seek.value) / d) * video.duration;
  });
  video.addEventListener('timeupdate', () => {
    const d = Number.isFinite(video.duration) ? video.duration : 0; seek.max = String(d); seek.value = String(video.currentTime);
    timing.textContent = `${fmt(video.currentTime)} / ${fmt(d)}`;
  });
  video.addEventListener('loadedmetadata', () => { seek.max = String(video.duration); timing.textContent = `0:00 / ${fmt(video.duration)}`; });
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') === 'true';
    menu.setAttribute('aria-expanded', String(!open)); menuPanel.classList.toggle('open', !open);
    if (!open) speed.focus();
  });
  speed.addEventListener('change', () => { video.playbackRate = Number(speed.value); menuPanel.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.focus(); });
  close.addEventListener('click', () => { if (document.fullscreenElement === player) void document.exitFullscreen(); stop(); open.focus(); });
  player.addEventListener('fullscreenchange', () => { if (document.fullscreenElement !== player) stop(); });
  player.addEventListener('keydown', (e) => { if (e.key === 'Escape') stop(); });
  video.addEventListener('contextmenu', (e) => e.preventDefault());
  video.addEventListener('dragstart', (e) => e.preventDefault());
  return h('div', { class: 'vid-lesson' }, player, thumb, h('b', {}, lessonTitle[lg]), open, status);
};

export function videosScreen(): HTMLElement {
  const lg = (getLang() as keyof L3) ?? 'en';
  let active = CATS[0].id;
  const root = h('div', { class: 'page videos' });
  const draw = () => {
    const cat = CATS.find((c) => c.id === active)!;
    root.replaceChildren(
      h('h2', {}, TITLE[lg]), h('p', { class: 'dim' }, SUB[lg]),
      h('div', { class: 'vid-cats', role: 'tablist' }, ...CATS.map((c) => h('button', { class: 'pill vid-cat' + (c.id === active ? ' on' : ''), role: 'tab', 'aria-selected': String(c.id === active), onclick: () => { active = c.id; draw(); } }, h('span', { 'aria-hidden': 'true' }, c.icon + ' '), c.title[lg]))),
      h('div', { class: 'vid-grid' }, ...cat.lessons.map((l, i) => {
        const videoKey = cat.id === 'theory' && i === 0 ? 'intro' : cat.id === 'theory' && i === 1 ? 'sheet-music' : '';
        const hasVideo = videoKey !== '';
        return h('div', { class: 'vid-card' },
          ...(hasVideo ? [buildPlayer(lg, l, videoKey)] : [h('div', { class: 'vid-thumb', 'aria-hidden': 'true' }, h('span', {}, '▶')),
            h('b', {}, `${i + 1}. ${l[lg]}`),
            h('span', { class: 'chip vid-soon' }, SOON[lg])]));
      })));
  };
  draw();
  return root;
}
