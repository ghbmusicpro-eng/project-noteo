import { audio, masterNode } from './audio';

interface SampleRef { midi: number; file: string }
interface Layer { vel: number; samples: SampleRef[] }
export interface InstrumentInfo { id: string; name: string; credit: string; url: string; release: number; layers: Layer[] }

interface Voice { src: AudioBufferSourceNode[]; gain: GainNode; midi: number; released: boolean; sustained: boolean; t: number }

const MAX_VOICES = 48;
/** per-instrument level trim (the electric piano samples are recorded much hotter) */
const TRIM: Record<string, number> = { piano: 0.9, rhodes: 0.5, guitar: 0.8 };

function xhrBuffer(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => ((x.status === 200 || x.status === 0) && x.response && (x.response as ArrayBuffer).byteLength ? resolve(x.response as ArrayBuffer) : reject(new Error(`${url}: ${x.status}`)));
    x.onerror = () => reject(new Error(`${url}: network error`));
    x.send();
  });
}

/** Velocity-layered sample player with sustain-pedal support. */
export class Sampler {
  manifest: Record<string, InstrumentInfo> | null = null;
  current: InstrumentInfo | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private voices: Voice[] = [];
  private pedalDown = false;
  loading = false;

  get ready() { return !!this.current && !this.loading; }

  async catalog(): Promise<InstrumentInfo[]> {
    if (!this.manifest) {
      const data = JSON.parse(new TextDecoder().decode(await xhrBuffer('./instruments/manifest.json')));
      this.manifest = {};
      for (const [id, v] of Object.entries<Record<string, unknown>>(data.instruments)) this.manifest[id] = { id, ...(v as object) } as InstrumentInfo;
    }
    return Object.values(this.manifest);
  }

  /** Loads and decodes every sample of an instrument. Resolves when playable. */
  async load(id: string, onProgress?: (done: number, total: number) => void): Promise<void> {
    await this.catalog();
    const inst = this.manifest![id];
    if (!inst) throw new Error('Unknown instrument ' + id);
    this.loading = true;
    try {
      const files = [...new Set(inst.layers.flatMap((l) => l.samples.map((s) => s.file)))];
      let done = 0;
      const ctx = audio();
      let next = 0;
      const worker = async () => {
        while (next < files.length) {
          const f = files[next++];
          if (!this.buffers.has(f)) this.buffers.set(f, await ctx.decodeAudioData(await xhrBuffer('./instruments/' + f)));
          onProgress?.(++done, files.length);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      this.current = inst;
    } finally { this.loading = false; }
  }

  unload() { this.current = null; this.allOff(); }

  private nearest(layer: Layer, midi: number): SampleRef {
    let best = layer.samples[0];
    for (const s of layer.samples) if (Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
    return best;
  }

  /** Starts a note. `when` is seconds from now; `dur` (seconds) auto-releases it (used for playback). */
  noteOn(midi: number, velocity01 = 0.7, when = 0, dur?: number): void {
    const inst = this.current;
    if (!inst) return;
    const ctx = audio();
    const t = ctx.currentTime + Math.max(0, when);
    const v = Math.max(1, Math.min(127, Math.round(velocity01 * 127)));
    // neighbouring layers cross-fade (equal power) so the timbre changes smoothly with velocity
    const L = inst.layers;
    let lo = 0;
    while (lo < L.length - 1 && L[lo + 1].vel <= v) lo++;
    const hi = Math.min(L.length - 1, lo + 1);
    const frac = hi === lo ? 0 : Math.max(0, Math.min(1, (v - L[lo].vel) / (L[hi].vel - L[lo].vel)));
    const mix: [Layer, number][] = [[L[lo], Math.cos(frac * Math.PI / 2)]];
    if (hi !== lo && frac > 0.02) mix.push([L[hi], Math.sin(frac * Math.PI / 2)]);
    const g = ctx.createGain();
    // quiet playing is a bit softer than the recorded layer, loud a bit louder
    g.gain.value = (0.18 + 0.82 * Math.pow(v / 127, 1.4)) * (TRIM[this.current?.id ?? ''] ?? 1);
    g.connect(masterNode());
    const srcs: AudioBufferSourceNode[] = [];
    for (const [layer, w] of mix) {
      const ref = this.nearest(layer, midi);
      const buf = this.buffers.get(ref.file);
      if (!buf) continue;
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.playbackRate.value = Math.pow(2, (midi - ref.midi) / 12);
      const lg = ctx.createGain();
      lg.gain.value = w;
      s.connect(lg).connect(g);
      s.start(t);
      srcs.push(s);
    }
    if (!srcs.length) { g.disconnect(); return; }
    const voice: Voice = { src: srcs, gain: g, midi, released: false, sustained: false, t };
    srcs[0].onended = () => { g.disconnect(); this.voices = this.voices.filter((x) => x !== voice); };
    this.voices.push(voice);
    if (this.voices.length > MAX_VOICES) this.release(this.voices.find((x) => !x.released) ?? this.voices[0], 0.05);
    if (dur !== undefined) setTimeout(() => this.release(voice), Math.max(0, (when + dur) * 1000));
  }

  noteOff(midi: number): void {
    for (const v of this.voices) {
      if (v.midi !== midi || v.released) continue;
      if (this.pedalDown) v.sustained = true;
      else this.release(v);
    }
  }

  pedal(down: boolean): void {
    this.pedalDown = down;
    if (!down) for (const v of this.voices) if (v.sustained && !v.released) { v.sustained = false; this.release(v); }
  }

  private release(v: Voice, time = this.current?.release ?? 0.3): void {
    if (v.released) return;
    v.released = true;
    const ctx = audio();
    const now = Math.max(ctx.currentTime, v.t);
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(v.gain.gain.value, now);
    v.gain.gain.linearRampToValueAtTime(0, now + time);
    for (const s of v.src) { try { s.stop(now + time + 0.02); } catch { /* already stopped */ } }
  }

  allOff() { for (const v of [...this.voices]) this.release(v, 0.05); }
}

export const sampler = new Sampler();
