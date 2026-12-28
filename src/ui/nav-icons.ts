const NS = 'http://www.w3.org/2000/svg';

const PATHS: Record<string, string> = {
  days: 'M5.5 5h13A2 2 0 0 1 20.5 7v11.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.5 10h17M8 3v4M16 3v4M9 15.2l2.2 2.2 4-4.2',
  notes: 'M9 18V5l10-2v12M9 18a2.7 2.7 0 1 1-5.4 0A2.7 2.7 0 0 1 9 18zM19 15a2.7 2.7 0 1 1-5.4 0A2.7 2.7 0 0 1 19 15z',
  home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6',
  library: 'M5 4v16M10 4v16M15 5l4 .8-2.6 14.4-4-.8z',
  levels: 'M12 3 2 8l10 5 10-5-10-5zM6 10.5V15c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5',
  games: 'M7 8h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.2 2L14.5 14h-5l-1.3 1A3 3 0 0 1 3 13v-1a4 4 0 0 1 4-4zM8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01',
  videos: 'M4 6h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM17 10.5l5-3v9l-5-3',
  rank: 'M7 4h10v4a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4',
  settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 12l2-1.2-2-3.4-2.3.7a7 7 0 0 0-1.7-1L14.5 4h-5L9 7.1a7 7 0 0 0-1.7 1L5 7.4 3 10.8 5 12v0l-2 1.2 2 3.4 2.3-.7a7 7 0 0 0 1.7 1l.5 2.7h5l.5-2.7a7 7 0 0 0 1.7-1l2.3.7 2-3.4z',
};

export function navIcon(id: string): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '24');
  svg.setAttribute('height', '24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[id] ?? PATHS.home);
  svg.append(path);
  return svg;
}

export const PALETTE_NAMES: Record<'en' | 'fr' | 'es', Record<string, string>> = {
  en: { violet: 'Violet', ocean: 'Ocean', forest: 'Forest', sunset: 'Sunset', rose: 'Rose' },
  fr: { violet: 'Violet', ocean: 'Océan', forest: 'Forêt', sunset: 'Coucher de soleil', rose: 'Rose' },
  es: { violet: 'Violeta', ocean: 'Océano', forest: 'Bosque', sunset: 'Atardecer', rose: 'Rosa' },
};
