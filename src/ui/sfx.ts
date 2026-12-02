/** Game sounds (user-supplied WAVs in public/sfx): right answer, wrong answer, level passed. */
const cache = new Map<string, HTMLAudioElement>();
export function sfx(name: 'right' | 'wrong' | 'level-passed', volume = 0.8): void {
  let a = cache.get(name);
  if (!a) { a = new Audio(`./sfx/${name}.wav`); cache.set(name, a); }
  try { a.pause(); a.currentTime = 0; a.volume = volume; void a.play().catch(() => undefined); } catch { /* no audio */ }
}
