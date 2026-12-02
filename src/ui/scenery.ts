/** Parallax landscape for canvas games: sky, sun, clouds, two hill ranges, trees, ground. Kid = bright, adult = sober. */
export const isKid = () => document.documentElement.classList.contains('kid');

export function drawScene(ctx: CanvasRenderingContext2D, W: number, H: number, ground: number, scroll: number) {
  const kid = isKid();
  const P = kid
    ? { sky0: '#7FD3FF', sky1: '#D7F4FF', sun: '#FFD23F', cloud: '#FFFFFF', hill0: '#8EDB7A', hill1: '#5CC26B', trunk: '#8B5A2B', leaf: '#2FAE5B', grass: '#7BD36A', dirt: '#E9C46A' }
    : { sky0: '#DCE3DD', sky1: '#F2F3EE', sun: '#F2B705', cloud: '#FFFFFF', hill0: '#C9D3C4', hill1: '#A9B8A6', trunk: '#5B4A3A', leaf: '#4E6B57', grass: '#B9C7B0', dirt: '#D9D2BF' };
  const g = ctx.createLinearGradient(0, 0, 0, ground);
  g.addColorStop(0, P.sky0); g.addColorStop(1, P.sky1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, ground);
  ctx.fillStyle = P.sun; ctx.beginPath(); ctx.arc(W * 0.82, ground * 0.28, kid ? 34 : 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = P.cloud; ctx.globalAlpha = kid ? 0.95 : 0.7;
  for (let k = 0; k < 4; k++) {
    const x = ((k * 280 - scroll * 0.15) % (W + 200) + W + 200) % (W + 200) - 100, y = 30 + (k % 2) * 34;
    ctx.beginPath(); ctx.ellipse(x, y, 40, 14, 0, 0, Math.PI * 2); ctx.ellipse(x + 26, y - 8, 26, 14, 0, 0, Math.PI * 2); ctx.ellipse(x - 24, y - 4, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const hills = (color: string, amp: number, base: number, speed: number, freq: number) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, ground);
    for (let x = 0; x <= W; x += 10) ctx.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin((x + scroll * speed) * freq)));
    ctx.lineTo(W, ground); ctx.closePath(); ctx.fill();
  };
  hills(P.hill0, 46, ground - 30, 0.25, 0.008);
  hills(P.hill1, 30, ground - 8, 0.45, 0.013);
  for (let k = 0; k < 7; k++) {
    const x = ((k * 170 - scroll * 0.7) % (W + 170) + W + 170) % (W + 170) - 60, s = 0.8 + (k % 3) * 0.2;
    ctx.fillStyle = P.trunk; ctx.fillRect(x - 3 * s, ground - 26 * s, 6 * s, 26 * s);
    ctx.fillStyle = P.leaf; ctx.beginPath(); ctx.arc(x, ground - 34 * s, 16 * s, 0, Math.PI * 2); ctx.arc(x - 10 * s, ground - 26 * s, 11 * s, 0, Math.PI * 2); ctx.arc(x + 10 * s, ground - 26 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = P.grass; ctx.fillRect(0, ground, W, H - ground);
  ctx.fillStyle = P.dirt; ctx.fillRect(0, ground, W, 6);
}

/** The mascot: a round note head with a stem and eyes. */
export function drawMascot(ctx: CanvasRenderingContext2D, x: number, y: number, r = 20, hurt = false) {
  ctx.fillStyle = hurt ? '#e5484d' : isKid() ? '#FF6B57' : '#C93C0E';
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.1, r * 0.85, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x + r * 0.85, y - r * 2.7, r * 0.24, r * 2.6);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.2, r * 0.26, 0, Math.PI * 2); ctx.arc(x + r * 0.35, y - r * 0.3, r * 0.26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#15171A'; ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.18, r * 0.12, 0, Math.PI * 2); ctx.arc(x + r * 0.4, y - r * 0.28, r * 0.12, 0, Math.PI * 2); ctx.fill();
}
