/** Player avatars: eight original round characters (Noto's friends). Picked once at the welcome screen,
 *  changeable later in Settings. Colour is never the only signal: each has its own shape detail and name. */
const NS = 'http://www.w3.org/2000/svg';

export const AVATARS = ['noto', 'cat', 'bear', 'robot', 'fox', 'owl', 'panda', 'bunny'] as const;
export type AvatarId = (typeof AVATARS)[number];

export const AVATAR_NAMES: Record<'en' | 'fr' | 'es', Record<AvatarId, string>> = {
  en: { noto: 'Noto', cat: 'Cat', bear: 'Bear', robot: 'Robot', fox: 'Fox', owl: 'Owl', panda: 'Panda', bunny: 'Bunny' },
  fr: { noto: 'Noto', cat: 'Chat', bear: 'Ours', robot: 'Robot', fox: 'Renard', owl: 'Hibou', panda: 'Panda', bunny: 'Lapin' },
  es: { noto: 'Noto', cat: 'Gato', bear: 'Oso', robot: 'Robot', fox: 'Zorro', owl: 'Búho', panda: 'Panda', bunny: 'Conejo' },
};

const FACE = '<circle cx="38" cy="52" r="5.5" fill="#fff"/><circle cx="62" cy="52" r="5.5" fill="#fff"/><circle cx="39" cy="53" r="2.8" fill="#1F1B2E"/><circle cx="63" cy="53" r="2.8" fill="#1F1B2E"/><path d="M42 66 Q50 73 58 66" fill="none" stroke="#1F1B2E" stroke-width="3" stroke-linecap="round"/>';
const BLUSH = '<circle cx="30" cy="62" r="4" fill="#FF8A7A" opacity=".55"/><circle cx="70" cy="62" r="4" fill="#FF8A7A" opacity=".55"/>';

const ART: Record<AvatarId, { bg: string; body: string }> = {
  noto: { bg: '#FFE7C2', body: '<ellipse cx="50" cy="56" rx="30" ry="27" fill="#FF9A1F"/><path d="M72 46 V14 Q90 18 92 36" fill="none" stroke="#D9790A" stroke-width="7" stroke-linecap="round"/>' + FACE + BLUSH },
  cat: { bg: '#E3E0FF', body: '<path d="M22 40 L26 14 L44 30 Z M78 40 L74 14 L56 30 Z" fill="#8D93A8"/><circle cx="50" cy="56" r="30" fill="#A9AFC4"/><path d="M40 28 V36 M50 26 V35 M60 28 V36" stroke="#6B7088" stroke-width="3" stroke-linecap="round"/>' + FACE + BLUSH + '<path d="M18 62 H30 M18 68 H30 M70 62 H82 M70 68 H82" stroke="#6B7088" stroke-width="2" stroke-linecap="round"/>' },
  bear: { bg: '#F6E3D2', body: '<circle cx="26" cy="30" r="11" fill="#A9693A"/><circle cx="74" cy="30" r="11" fill="#A9693A"/><circle cx="50" cy="56" r="30" fill="#C98A52"/><ellipse cx="50" cy="66" rx="13" ry="10" fill="#F1D3B0"/>' + FACE.replace('M42 66 Q50 73 58 66', 'M45 69 Q50 74 55 69') + '<ellipse cx="50" cy="62" rx="4.5" ry="3.2" fill="#3B2A1E"/>' },
  robot: { bg: '#D9F0FF', body: '<line x1="50" y1="12" x2="50" y2="26" stroke="#4C5BD4" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="11" r="5" fill="#FFC800"/><rect x="20" y="26" width="60" height="56" rx="14" fill="#9FB2E8" stroke="#4C5BD4" stroke-width="3"/><rect x="28" y="38" width="44" height="24" rx="8" fill="#1F1B2E"/><circle cx="40" cy="50" r="5" fill="#6EE7B7"/><circle cx="60" cy="50" r="5" fill="#6EE7B7"/><path d="M38 72 H62" stroke="#4C5BD4" stroke-width="4" stroke-linecap="round" stroke-dasharray="4 5"/>' },
  fox: { bg: '#FFE0CF', body: '<path d="M20 40 L22 12 L42 28 Z M80 40 L78 12 L58 28 Z" fill="#E8641B"/><path d="M20 52 Q50 96 80 52 Q80 26 50 26 Q20 26 20 52 Z" fill="#F58A3D"/><path d="M34 70 Q50 96 66 70 Q50 78 34 70 Z" fill="#fff"/>' + FACE.replace('M42 66 Q50 73 58 66', 'M45 70 Q50 74 55 70') + '<circle cx="50" cy="64" r="3.4" fill="#3B2A1E"/>' },
  owl: { bg: '#EADCF7', body: '<path d="M24 34 L30 14 L42 28 Z M76 34 L70 14 L58 28 Z" fill="#7A4FA8"/><ellipse cx="50" cy="56" rx="30" ry="32" fill="#9A6BCB"/><circle cx="36" cy="50" r="13" fill="#fff"/><circle cx="64" cy="50" r="13" fill="#fff"/><circle cx="37" cy="51" r="6" fill="#1F1B2E"/><circle cx="63" cy="51" r="6" fill="#1F1B2E"/><path d="M45 62 L50 72 L55 62 Z" fill="#FFB020"/>' },
  panda: { bg: '#E7F5EA', body: '<circle cx="24" cy="30" r="11" fill="#1F1B2E"/><circle cx="76" cy="30" r="11" fill="#1F1B2E"/><circle cx="50" cy="56" r="30" fill="#fff" stroke="#D9D5E8" stroke-width="2"/><ellipse cx="38" cy="52" rx="9" ry="11" fill="#1F1B2E" transform="rotate(18 38 52)"/><ellipse cx="62" cy="52" rx="9" ry="11" fill="#1F1B2E" transform="rotate(-18 62 52)"/><circle cx="38" cy="52" r="3.5" fill="#fff"/><circle cx="62" cy="52" r="3.5" fill="#fff"/><ellipse cx="50" cy="63" rx="4.5" ry="3.2" fill="#1F1B2E"/><path d="M44 69 Q50 74 56 69" fill="none" stroke="#1F1B2E" stroke-width="3" stroke-linecap="round"/>' },
  bunny: { bg: '#FFE3EC', body: '<ellipse cx="38" cy="22" rx="8" ry="20" fill="#F4B6C9"/><ellipse cx="62" cy="22" rx="8" ry="20" fill="#F4B6C9"/><ellipse cx="38" cy="22" rx="3.5" ry="14" fill="#FF8FB1"/><ellipse cx="62" cy="22" rx="3.5" ry="14" fill="#FF8FB1"/><circle cx="50" cy="60" r="28" fill="#FBE3EA"/>' + FACE + BLUSH + '<circle cx="50" cy="62" r="3" fill="#FF8FB1"/>' },
};

export function avatarSvg(id: string, size = 64): SVGSVGElement {
  const a = ART[(AVATARS as readonly string[]).includes(id) ? (id as AvatarId) : 'noto'];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'avatar-svg');
  svg.innerHTML = `<circle cx="50" cy="50" r="50" fill="${a.bg}"/>${a.body}`;
  return svg;
}

/** Grid of avatar buttons (radio-style). Calls onPick with the chosen id. */
export function avatarPicker(current: string, lang: 'en' | 'fr' | 'es', onPick: (id: AvatarId) => void): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'avatar-grid';
  grid.setAttribute('role', 'radiogroup');
  for (const id of AVATARS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'avatar-opt' + (id === current ? ' on' : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === current));
    b.setAttribute('aria-label', AVATAR_NAMES[lang][id]);
    b.append(avatarSvg(id, 64));
    const name = document.createElement('span');
    name.textContent = AVATAR_NAMES[lang][id];
    b.append(name);
    b.addEventListener('click', () => {
      grid.querySelectorAll('.avatar-opt').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
      b.classList.add('on');
      b.setAttribute('aria-checked', 'true');
      onPick(id);
    });
    grid.append(b);
  }
  return grid;
}
