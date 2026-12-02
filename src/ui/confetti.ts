const COLORS = ['#FF9A1F', '#4C5BD4', '#FFC800', '#0B7A4E', '#FF6B6B', '#8E44C9'];

/** One-shot confetti rain from the top of the screen; removes itself when done. */
export function confetti(count = 90): void {
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  for (let n = 0; n < count; n++) {
    const piece = document.createElement('i');
    const dur = 2.2 + Math.random() * 1.8;
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = COLORS[n % COLORS.length];
    piece.style.animationDuration = dur + 's';
    piece.style.animationDelay = Math.random() * 0.6 + 's';
    piece.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    piece.style.setProperty('--rot', (360 + Math.random() * 720) + 'deg');
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 5000);
}
