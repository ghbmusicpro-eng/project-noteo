import { chordMatches } from './chords';

export interface Obstacle { id: number; chord: number[]; label: string; atMs: number; hit: boolean; cleared: boolean }
export class RunnerGame {
  obstacles: Obstacle[];
  lives = 3; score = 0; combo = 0; paused = false;
  private held = new Map<number, number>();
  constructor(chords: { chord: number[]; label: string }[], public windowMs = 900, public requireInversion = false) {
    this.obstacles = chords.map((c, id) => ({ ...c, id, atMs: 3000 + id * 2600, hit: false, cleared: false }));
  }
  press(midi: number, timeMs: number): boolean {
    if (this.paused) return false;
    this.held.set(midi, timeMs);
    const recent = [...this.held.entries()].filter(([, t]) => timeMs - t <= 180).map(([m]) => m);
    const target = this.obstacles.find((o) => !o.hit && !o.cleared && Math.abs(o.atMs - timeMs) <= this.windowMs);
    if (!target || !chordMatches(recent, target.chord, this.requireInversion)) return false;
    target.cleared = true; this.combo++; this.score += 100 + Math.min(100, this.combo * 10); this.held.clear();
    return true;
  }
  release(midi: number) { this.held.delete(midi); }
  update(timeMs: number): 'running' | 'finished' | 'gameover' {
    if (this.paused) return 'running';
    for (const o of this.obstacles) if (!o.cleared && !o.hit && timeMs > o.atMs + this.windowMs) { o.hit = true; this.lives--; this.combo = 0; this.held.clear(); }
    return this.lives <= 0 ? 'gameover' : this.obstacles.every((o) => o.hit || o.cleared) ? 'finished' : 'running';
  }
  speed(score = this.score): number { return Math.min(2, 1 + score / 1500); }
  missed(): Obstacle[] { return this.obstacles.filter((o) => o.hit); }
  togglePause() { this.paused = !this.paused; }
}
