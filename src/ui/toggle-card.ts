const NS = 'http://www.w3.org/2000/svg';

const ICONS: Record<string, string> = {
  metronome: 'M8 21h8l-2.2-16h-3.6zM12 15l5-8M17.3 6.6h.01',
  hands: 'M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 12V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4.5 14a1.6 1.6 0 0 1 2.6-1.8L7 13',
  slow: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2',
};

function icon(id: string): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '26', height: '26', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[id] ?? ICONS.metronome);
  svg.append(path);
  return svg;
}

/** A big tappable card that works as an on/off switch (role="switch"), with an icon and a state label. */
export function toggleCard(iconId: keyof typeof ICONS, title: string, checked: boolean, onChange: (on: boolean) => void, labels: { on: string; off: string }): HTMLButtonElement {
  const state = document.createElement('small');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toggle-card';
  btn.setAttribute('role', 'switch');
  const paint = (on: boolean) => {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-checked', String(on));
    state.textContent = on ? labels.on : labels.off;
  };
  const ico = document.createElement('span');
  ico.className = 'tc-ico';
  ico.append(icon(iconId));
  const text = document.createElement('span');
  text.className = 'tc-text';
  const b = document.createElement('b');
  b.textContent = title;
  text.append(b, state);
  const knob = document.createElement('span');
  knob.className = 'tc-knob';
  knob.setAttribute('aria-hidden', 'true');
  btn.append(ico, text, knob);
  paint(checked);
  btn.addEventListener('click', () => { const on = !btn.classList.contains('on'); paint(on); onChange(on); });
  return btn;
}
