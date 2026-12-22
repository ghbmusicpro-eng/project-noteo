/** Home mascot: reuses the supplied SVG artwork with independently animated eyes and smile. */
import artwork from '../../public/noteo/mascot-happy.svg?raw';
import './mascot.css';

export function homeMascot(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const source = new DOMParser().parseFromString(artwork, 'image/svg+xml');
  const body = source.getElementById('noto-g')!.cloneNode(true) as SVGGElement;
  body.removeAttribute('id');
  body.setAttribute('class', 'nt-mascot-body');
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 145');
  svg.setAttribute('class', 'nt-noto nt-mascot');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const shadow = body.firstElementChild!;
  shadow.setAttribute('class', 'nt-mascot-shadow');
  svg.append(shadow);
  const circles = Array.from(body.querySelectorAll('circle'));
  for (let eye = 0; eye < 2; eye++) {
    const group = document.createElementNS(ns, 'g');
    group.setAttribute('class', 'nt-mascot-eye');
    group.append(circles[eye], circles[eye + 2], circles[eye + 4]);
    body.append(group);
  }
  const smile = body.querySelector('path[stroke="#1F1B2E"]')!;
  smile.setAttribute('class', 'nt-mascot-smile');
  const frown = smile.cloneNode(true) as SVGPathElement;
  frown.setAttribute('class', 'nt-mascot-frown');
  frown.setAttribute('d', 'M48 104 Q56 96 66 103');
  frown.setAttribute('style', 'display:none');
  smile.after(frown);
  svg.append(body);
  return svg;
}

/** Settings mascot: the same animated Noto, holding a wrench that wiggles. */
export function settingsMascot(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = homeMascot();
  const holder = document.createElementNS(ns, 'g');
  holder.setAttribute('transform', 'translate(100 100) rotate(28)');
  holder.innerHTML = '<g class="nt-wrench"><rect x="-3.5" y="-2" width="7" height="36" rx="3.5" fill="#8D93A8" stroke="#6B7088" stroke-width="1"/><circle cx="0" cy="-5" r="10" fill="#8D93A8" stroke="#6B7088" stroke-width="1"/><rect x="-4" y="-18" width="8" height="12" fill="#F6F4FC"/><circle cx="0" cy="22" r="6" fill="#FF9A1F"/></g>';
  svg.querySelector('.nt-mascot-body')!.append(holder);
  svg.setAttribute('class', 'nt-noto nt-mascot nt-settings-mascot');
  return svg;
}
