import { soundSession } from './audio';
import { NoteTracker, detectPitch, rms } from '../core/pitch';
import { detectChord, estimateTuning, identifyChord, looksLikeSpeech, type ChordTone } from '../core/chords';

export type NoteHandler = (midi: number, time: number, velocity: number) => void;
export type InputKind = 'midi' | 'mic' | 'keyboard';

/** Unified note input. `time` is performance.now()-based. */
export class Inputs {
  private handlers = new Set<NoteHandler>();
  private offHandlers = new Set<(midi: number) => void>();
  private pedalHandlers = new Set<(down: boolean) => void>();
  private midiAccess: MIDIAccess | null = null;
  private deviceId = '';
  private micStream: MediaStream | null = null;
  private micRaf = 0;
  private micCtx: AudioContext | null = null;
  kind: InputKind = 'midi';
  micDeviceId = '';
  micLabel = '';
  micError = '';
  /** Live microphone level (rms) and the calibrated noise floor, for a level meter. */
  level = 0; noiseFloor = 0; gate = 0; lastHeard = '';
  /** Diagnostics: what the pitch detector saw last, and the last note emitted with its source. */
  diag = { freq: 0, prob: 0 };
  lastEmit = { midi: -1, src: '' as string, t: 0 };
  micSensitivity = 0.01;
  onStatus: (s: { midiName: string | null; devices: { id: string; name: string }[] }) => void = () => {};
  octaveShift = 0;
  chordEnabled = false;
  chordTones: ChordTone[] = [];
  chordLabel = '';
  tuning = 440;
  speechRejected = false;
  calibrating = false;
  micProcessingMs = 0;
  /** Optional live chord monitor; does not synthesize the acoustic piano. */
  onChord: (tones: ChordTone[], label: string) => void = () => {};

  on(h: NoteHandler) { this.handlers.add(h); return () => this.handlers.delete(h); }
  onOff(h: (midi: number) => void) { this.offHandlers.add(h); return () => this.offHandlers.delete(h); }

  onPedal(h: (down: boolean) => void) { this.pedalHandlers.add(h); return () => this.pedalHandlers.delete(h); }
  emitPedal(down: boolean) { this.pedalDown = down; for (const h of this.pedalHandlers) h(down); }

  /** Inject a note (used by the on-screen piano, tests and the computer keyboard). */
  /** True while dispatching a note heard through the microphone (the real piano already sounds). */
  lastSilent = false;
  emit(midi: number, velocity = 0.7, time = performance.now(), silent = false) {
    if (this.held.has(midi)) this.release(midi); // re-strike without a note-off: close the old one first
    this.held.set(midi, performance.now());
    this.lastEmit = { midi, src: silent ? 'mic' : this.kind, t: performance.now() };
    this.lastSilent = silent;
    for (const h of this.handlers) h(midi, time, velocity);
    this.lastSilent = false;
  }
  /** Idempotent: a release for a note that is not held is still forwarded once so views can clear stray marks. */
  release(midi: number) { this.held.delete(midi); for (const h of this.offHandlers) h(midi); }
  /** Releases every note currently held (window blur, view change, watchdog). */
  releaseAll() { for (const m of Array.from(this.held.keys())) this.release(m); }
  heldNotes() { return Array.from(this.held.keys()); }
  private held = new Map<number, number>();
  private pedalDown = false;
  private watchdog = 0;
  /** Seconds after which a held note with the pedal up is considered lost (missed note-off). */
  stuckAfterMs = 8000;
  /** Test hook: runs one watchdog pass at the given time. */
  sweep(now = performance.now()) {
    if (this.pedalDown) return;
    for (const [m, t] of Array.from(this.held)) if (now - t > this.stuckAfterMs) this.release(m);
  }
  startSafety() {
    if (this.watchdog) return;
    this.watchdog = window.setInterval(() => this.sweep(), 500);
    const flush = () => { this.releaseAll(); if (this.pedalDown) this.emitPedal(false); };
    window.addEventListener('blur', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }

  async setKind(kind: InputKind, deviceId = this.deviceId) {
    this.kind = kind;
    this.deviceId = deviceId;
    this.stopMic();
    this.releaseAll();
    if (kind === 'midi') await this.startMidi();
    if (kind === 'mic') await this.startMic();
  }

  private devices() {
    const list: { id: string; name: string }[] = [];
    this.midiAccess?.inputs.forEach((i) => list.push({ id: i.id, name: i.name ?? i.id }));
    return list;
  }

  async startMidi() {
    if (!navigator.requestMIDIAccess) { this.onStatus({ midiName: null, devices: [] }); return; }
    try {
      if (!this.midiAccess) {
        this.midiAccess = await navigator.requestMIDIAccess();
        this.midiAccess.onstatechange = () => this.bindMidi();
      }
      this.bindMidi();
    } catch { this.onStatus({ midiName: null, devices: [] }); }
  }

  private bindMidi() {
    if (!this.midiAccess) return;
    let name: string | null = null;
    this.midiAccess.inputs.forEach((inp) => {
      const use = !this.deviceId || inp.id === this.deviceId;
      inp.onmidimessage = use ? (e) => this.onMidiMessage(e) : null;
      if (use && !name) name = inp.name ?? inp.id;
    });
    this.onStatus({ midiName: name, devices: this.devices() });
  }

  private onMidiMessage(e: MIDIMessageEvent) {
    if (this.kind !== 'midi' || !e.data) return;
    const [st, d1, d2] = e.data;
    const cmd = st & 0xf0;
    if (cmd === 0x90 && d2 > 0) this.emit(d1, d2 / 127, performance.now());
    else if (cmd === 0xb0 && d1 === 64) this.emitPedal(d2 >= 64);
    else if (cmd === 0xb0 && (d1 === 123 || d1 === 120)) this.releaseAll();
    else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) this.release(d1);
  }

  async startMic() {
    soundSession('play-and-record');
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, ...(this.micDeviceId ? { deviceId: { exact: this.micDeviceId } } : {}) } });
      this.micError = '';
      this.micLabel = this.micStream.getAudioTracks()[0]?.label ?? '';
      this.micCtx = new AudioContext();
      const src = this.micCtx.createMediaStreamSource(this.micStream);
      const an = this.micCtx.createAnalyser();
      an.fftSize = 4096;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let floor = 0, calFrames = 0; // noise-floor calibration over the first ~1.2 s (stay silent)
      this.calibrating = true;
      const freqHistory: number[] = [];
      let frame = 0;
      const tracker = new NoteTracker({ minRms: this.micSensitivity, confirmFrames: 3, releaseFrames: 3, reattackRatio: 1.8, onsetRatio: 1.35, maxCentsSpread: 60 });
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        const started = performance.now();
        const level = rms(buf);
        this.level = level;
        if (calFrames < 50) { floor = Math.min(Math.max(floor, level), this.micSensitivity * 0.8); calFrames++; }
        else this.calibrating = false;
        this.speechRejected = looksLikeSpeech(buf, this.micCtx!.sampleRate) && level < Math.max(this.micSensitivity, floor * 1.6) * 3;
        this.noiseFloor = floor;
        const gate = Math.max(this.micSensitivity, floor * 1.6);
        this.gate = gate;
        const p = level >= gate && !this.speechRejected ? detectPitch(buf, this.micCtx!.sampleRate, 27.5, 4200) : null;
        if (p) { this.diag = { freq: p.freq, prob: p.prob }; freqHistory.push(p.freq); if (freqHistory.length > 20) freqHistory.shift(); this.tuning = estimateTuning(freqHistory) ?? this.tuning; }
        if (this.chordEnabled && frame++ % 5 === 0) {
          this.chordTones = level >= gate && !this.speechRejected ? detectChord(buf, this.micCtx!.sampleRate, { tuning: this.tuning }) : [];
          const chord = identifyChord(this.chordTones.map((t) => t.midi));
          this.chordLabel = chord ? ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][chord.root] + chord.quality : '';
          this.onChord(this.chordTones, this.chordLabel);
        }
        this.micProcessingMs = performance.now() - started;
        const r = tracker.push({ time: performance.now(), rms: level, freq: p && p.prob > 0.8 && level >= gate ? p.freq : null });
        if (r.off !== undefined) this.release(r.off);
        if (r.on) this.lastHeard = String(r.on.midi);
        if (r.on && this.kind === 'mic') this.emit(r.on.midi, Math.min(1, level * 4), r.on.time, true);
        this.micRaf = requestAnimationFrame(loop);
      };
      loop();
      this.onStatus({ midiName: null, devices: this.devices() });
    } catch (e) { this.micError = e instanceof Error ? e.name + ': ' + e.message : String(e); }
  }

  private stopMic() {
    if (this.micStream) soundSession('playback');
    cancelAnimationFrame(this.micRaf);
    this.releaseAll();
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    void this.micCtx?.close();
    this.micCtx = null;
  }
}

/** Home-row mapping: A..K white keys from C4, W E T Y U black keys. */
const KEYMAP: Record<string, number> = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72, o: 73, l: 74, p: 75 };
export function bindComputerKeyboard(inputs: Inputs): () => void {
  const down = new Set<string>();
  const kd = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); inputs.emitPedal(true); return; }
    const m = KEYMAP[e.key.toLowerCase()];
    if (m === undefined || down.has(e.key)) return;
    down.add(e.key);
    inputs.emit(m + inputs.octaveShift * 12, 0.7, performance.now());
  };
  const ku = (e: KeyboardEvent) => {
    if (e.key === ' ') { inputs.emitPedal(false); return; }
    const m = KEYMAP[e.key.toLowerCase()];
    down.delete(e.key);
    if (m !== undefined) inputs.release(m + inputs.octaveShift * 12);
  };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
}
