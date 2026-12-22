import * as THREE from 'three';
import { fbxUrl } from '../assets/handdata';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ClipHands } from './handclip';

/**
 * Realistic 3D hands (rigged FBX supplied by the owner) drawn from above on a transparent canvas.
 * Fingers point away from the player, the active finger is placed on its key and curls to press.
 */
const FINGERS: Record<number, string> = { 1: 'thumb', 2: 'finger_index', 3: 'finger_middle', 4: 'finger_ring', 5: 'finger_pinky' };
const SPLIT = [0.3, 0.45, 0.25]; // how a finger's total curl is shared by its three joints
// book: long fingers (3) curve more, the little finger stays straighter, the thumb stays low
const REST_BY: Record<number, number> = { 1: 0.15, 2: 0.5, 3: 0.62, 4: 0.5, 5: 0.32 };
const REST_CURL = 0.45;

/** anatomical joint angles of a finger for a given curl (all three joints; matches the curved hands measured on real pianists) */
function setCurl(f: { b: THREE.Object3D[]; base: number[] }, n: number, cu: number, rr = 0) {
  if (n === 1) { for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + (cu - rr * 0.1) * SPLIT[j]; return; }
  f.b[0].rotation.x = f.base[0] + 0.45 * cu + 0.12 - 0.12 * rr;
  f.b[1].rotation.x = f.base[1] + 0.9 * cu + 0.2 - 0.15 * rr;
  f.b[2].rotation.x = f.base[2] + 0.55 * cu + 0.1 - 0.08 * rr;
}
/** how far each finger may swing toward the thumb (+) / away from it (-), in radians: little finger can never ride over the ring finger, thumb only goes outward or under the palm */
const LAT_RANGE: Record<number, [number, number]> = { 1: [-0.8, 1.25], 2: [-0.45, 0.55], 3: [-0.3, 0.45], 4: [-0.4, 0.35], 5: [-0.6, 0.35] };
function anatomLat(h: { side: string; fingers: Record<number, any> }, lat: number[]) {
  const sg = (n: number) => (n === 1 ? -1 : 1) * (h.side === 'R' ? -1 : 1) * (Math.sign(h.fingers[n]?.jx) || 1); // lat sign that moves the tip toward the thumb (for the thumb itself: toward the other fingers, i.e. under the palm)
  const a: number[] = [];
  for (let n = 1; n <= 5; n++) { const [lo, hi] = LAT_RANGE[n]; a[n] = Math.max(lo, Math.min(hi, lat[n] * sg(n))); }
  // neighbours may not cross: an outer finger stays at most a little further toward the thumb than the one beside it
  for (let n = 2; n <= 4; n++) { if (a[n + 1] > a[n] + 0.1) a[n + 1] = a[n] + 0.1; }
  for (let n = 1; n <= 5; n++) lat[n] = a[n] * sg(n);
}
/** the thumb lies UNDER the palm plane (tip at key level) instead of floating above the hand: roll about its own axis, mirrored for the two hands */
let THUMB_ROLL = 0.9;
const thumbRoll = (side: string) => (side === 'R' ? -1 : 1) * THUMB_ROLL;
const blank = (): Pose => ({ x: 0, z: 0, yaw: 0, lat: [0, 0, 0, 0, 0, 0], curl: [0, 0.15, 0.5, 0.62, 0.5, 0.32] });
export interface KeyTarget { x: number; y: number }
export interface HandTarget {
  /** fingertip target (px) of every finger that has a note to play */
  keys: Map<number, KeyTarget>;
  pressed: boolean;
}

interface Finger {
  b: THREE.Object3D[]; // 01,02,03 joints
  tip: THREE.Object3D | null;
  base: number[]; // rest rotation.x of each joint
  baseZ: number;
  baseY: number;
  curl: number; lat: number;
  jx: number; jz: number; // px of fingertip travel per radian (lateral / curl)
}
interface HandState {
  side: 'L' | 'R';
  pivot: THREE.Group;
  fingers: Record<number, Finger>;
  target: HandTarget | null;
  visible: number;
  len: number; // px from knuckle to fingertip
  kx: number; // current pivot x
  yaw: number; // whole-hand turn (radians) so the thumb/fingers line up with their keys
  yawSign: number;
  reach: number; // learned forward/back offset of the hand
  sig: string;
  goal: Pose; cur: Pose;
  lift: number; // 0 = key pressed, 1 = finger raised above it
  vel: { x: number; z: number; yaw: number; lat: number[]; curl: number[]; lift: number };
  pal: Record<number, THREE.Object3D | undefined>; pbase: Record<number, number>; archSign: number;
  phase: number;
}
interface Pose { x: number; z: number; yaw: number; lat: number[]; curl: number[] }

function xhrBuffer(url: string): Promise<ArrayBuffer> {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return Promise.resolve(u.buffer);
}

export class HandStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: THREE.OrthographicCamera;
  private hands: Record<'L' | 'R', HandState | null> = { L: null, R: null };
  private raf = 0;
  private unit = 1; // px per model unit
  private keyPx = 20;
  readonly canvas: HTMLCanvasElement;
  badges = new Map<number, { x: number; y: number }>();
  onFrame?: () => void;
  private lastT = 0;
  /** natural motion layer (anatomical joint mapping, springs, sympathetic finger motion); false = old robotic behaviour */
  natural = false;
  private clipHands: ClipHands | null = null;
  private clipOn = false; private clipT = 0; private fbxBuf: ArrayBuffer | null = null; private skin: THREE.Material | null = null;

  private constructor(parent: HTMLElement, private W: number, private H: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hand3d';
    (window as any).__handStage = this;
    parent.appendChild(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(W, H, false);
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // screen x = world x, screen y (down) = world z, looking down the -y axis
    this.cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 4000);
    this.cam.position.set(W / 2, 2000, H / 2);
    this.cam.up.set(0, 0, -1);
    this.cam.lookAt(W / 2, 0, H / 2);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb08a70, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-300, 1000, 200); this.scene.add(sun);
  }

  /** Returns null when WebGL or the model is unavailable (the caller then falls back to the 2D hands). */
  static async create(parent: HTMLElement, W: number, H: number, wpx: number): Promise<HandStage | null> {
    try {
      const probe = document.createElement('canvas');
      if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
      const stage = new HandStage(parent, W, H);
      const buf = await xhrBuffer(fbxUrl);
      const color = new THREE.Texture(), normal = new THREE.Texture();
      stage.fbxBuf = buf;
      for (const side of ['L', 'R'] as const) stage.hands[side] = stage.buildHand(side, buf, color, normal, wpx);
      stage.loop();
      return stage;
    } catch {
      return null;
    }
  }

  private buildHand(side: 'L' | 'R', buf: ArrayBuffer, color: THREE.Texture, normal: THREE.Texture, wpx: number): HandState {
    void color; void normal;
    const model = new FBXLoader().parse(buf.slice(0), '');
    // clean, uniform skin: the photo texture of the file looks dirty at this size
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xe9b79c, roughness: 0.52, metalness: 0, sheen: 0.6, sheenColor: new THREE.Color(0xffd9c4), sheenRoughness: 0.5, side: THREE.DoubleSide });
    this.skin = mat;
    const meshes: THREE.SkinnedMesh[] = [];
    model.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(n as THREE.SkinnedMesh); if ((n as THREE.Light).isLight) n.visible = false; });
    for (const m of meshes) { m.material = mat; m.frustumCulled = false; const mirrored = m.scale.x < 0; m.visible = side === 'R' ? mirrored : !mirrored; }
    const bones: Record<string, THREE.Object3D> = {};
    model.traverse((n) => { if (n.name && !bones[n.name]) bones[n.name] = n; });
    model.updateMatrixWorld(true);
    const wp = (nm: string) => { const v = new THREE.Vector3(); bones[nm + side]?.getWorldPosition(v); return v; };
    this.keyPx = wpx;
    if (side === 'L') {
      const d = wp('finger_index01').distanceTo(wp('finger_pinky01'));
      this.unit = d > 0 ? (wpx * 3.0) / d : 1;
    }
    const pivot = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(model);
    const c = wp('finger_middle01');
    model.position.set(-c.x, -c.y, -c.z);
    pivot.add(inner);
    inner.rotation.y = side === 'L' ? -Math.PI / 2 : Math.PI / 2;
    pivot.scale.setScalar(this.unit);
    pivot.position.set(this.W / 2, 0, 200);
    this.scene.add(pivot);
    pivot.visible = false;
    pivot.updateMatrixWorld(true);
    const fingers: Record<number, Finger> = {};
    const tipPos = (f: Finger) => { const v = new THREE.Vector3(); f.tip?.getWorldPosition(v); return v; };
    for (let n = 1; n <= 5; n++) {
      const nm = FINGERS[n];
      const b = [1, 2, 3].map((j) => bones[`${nm}0${j}${side}`]);
      if (b.some((x) => !x)) continue;
      const f: Finger = { b, tip: bones[`${nm}03${side}_end`] ?? null, base: b.map((x) => x.rotation.x), baseZ: b[0].rotation.z, baseY: b[0].rotation.y, curl: REST_BY[n] ?? REST_CURL, lat: 0, jx: 0, jz: 0 };
      // probe how the fingertip moves when the knuckle bends sideways / curls (px per radian)
      const p0 = tipPos(f);
      b[0].rotation.z = f.baseZ + 0.15; pivot.updateMatrixWorld(true); const p1 = tipPos(f); b[0].rotation.z = f.baseZ;
      const c0 = REST_BY[n] ?? REST_CURL;
      setCurl(f, n, c0); pivot.updateMatrixWorld(true); const q0 = tipPos(f); setCurl(f, n, c0 + 0.15); pivot.updateMatrixWorld(true); const p2 = tipPos(f); setCurl(f, n, 0); b.forEach((x, j) => { x.rotation.x = f.base[j]; });
      f.jx = (p1.x - p0.x) / 0.15; f.jz = (p2.z - q0.z) / 0.15;
      fingers[n] = f;
    }
    pivot.updateMatrixWorld(true);
    const k = wp('finger_middle01'); void k;
    const mid = fingers[3]; let len = 60;
    if (mid) { const t = tipPos(mid); const o = new THREE.Vector3(); mid.b[0].getWorldPosition(o); len = Math.hypot(t.x - o.x, t.z - o.z); }
    // probe which way turning the hand moves the thumb->little-finger line
    let yawSign = 1;
    if (fingers[1]?.tip && fingers[5]?.tip) {
      const ang = () => { const a = tipPos(fingers[1]), b = tipPos(fingers[5]); return Math.atan2(b.z - a.z, b.x - a.x); };
      const a0 = ang(); pivot.rotation.y = 0.1; pivot.updateMatrixWorld(true); const a1 = ang(); pivot.rotation.y = 0; pivot.updateMatrixWorld(true);
      yawSign = a1 - a0 >= 0 ? 1 : -1;
    }
    const pal: Record<number, THREE.Object3D | undefined> = { 3: bones['palm03' + side], 4: bones['palm04' + side] };
    const pbase: Record<number, number> = { 3: pal[3]?.rotation.x ?? 0, 4: pal[4]?.rotation.x ?? 0 };
    let archSign = 1;
    if (pal[4] && fingers[5]?.tip) {
      const f5 = fingers[5]; const t0 = tipPos(f5);
      f5.b[0].rotation.x = f5.base[0] + 0.3; pivot.updateMatrixWorld(true); const dFlex = tipPos(f5).sub(t0); f5.b[0].rotation.x = f5.base[0];
      pivot.updateMatrixWorld(true); const t1 = tipPos(f5);
      pal[4].rotation.x = pbase[4] + 0.3; pivot.updateMatrixWorld(true); const dArch = tipPos(f5).sub(t1); pal[4].rotation.x = pbase[4]; pivot.updateMatrixWorld(true);
      archSign = Math.sign(dArch.dot(dFlex)) || 1;
    }
    return { side, pivot, fingers, target: null, visible: 0, len, kx: this.W / 2, yaw: 0, yawSign, reach: 0, sig: '', goal: blank(), cur: blank(), lift: 0, vel: { x: 0, z: 0, yaw: 0, lat: [0, 0, 0, 0, 0, 0], curl: [0, 0, 0, 0, 0, 0], lift: 0 }, pal, pbase, archSign, phase: side === 'L' ? 1.3 : 0 };
  }

  /** Plays a recorded real-pianist movement (null = back to following the notes). */
  async playClip(name: string | null) {
    if (!name) { this.clipOn = false; this.clipHands?.show(false); this.dirty = true; return; }
    if (!this.fbxBuf || !this.skin) return;
    const { handClips } = await import('../assets/handclips');
    const clip = handClips[name]; if (!clip) return;
    if (!this.clipHands) this.clipHands = new ClipHands(this.scene, this.fbxBuf, this.skin);
    this.clipHands.setClip(clip, this.W, this.H, this.keyPx);
    for (const side of ['L', 'R'] as const) { const h = this.hands[side]; if (h) h.pivot.visible = false; }
    this.clipHands.show(true); this.clipT = 0; this.clipOn = true; this.dirty = true;
  }

  setScale(_wpx: number) { /* hands are sized once, from the full 88-key width */ void _wpx; }

  setHand(side: 'L' | 'R', target: HandTarget | null) {
    const h = this.hands[side]; if (!h) return;
    h.target = target;
    if (!target) { h.sig = ''; return; }
    const sig = [...target.keys.entries()].map(([f, k]) => f + ':' + Math.round(k.x) + ',' + Math.round(k.y)).sort().join('|');
    if (sig !== h.sig) { h.sig = sig; this.solve(h, target); this.separate(); }
  }

  /** Works out, once per new set of notes, the resting pose that puts every finger on its key. */
  private solve(h: HandState, t: HandTarget) {
    const first = h.visible < 0.05;
    // start from where the hand is now (or from the middle of the notes) and iterate to a settled pose
    const state: Pose = { x: first ? [...t.keys.values()][0].x : h.goal.x, z: first ? 100 + h.len : h.goal.z, yaw: h.goal.yaw, lat: [...h.goal.lat], curl: [...h.goal.curl] };
    if (first) { for (let n = 1; n <= 5; n++) { state.lat[n] = 0; state.curl[n] = REST_BY[n] ?? REST_CURL; } state.yaw = 0; }
    const apply = () => {
      h.pivot.position.set(state.x, 0, state.z); h.pivot.rotation.y = state.yaw;
      for (let n = 1; n <= 5; n++) { const f = h.fingers[n]; if (!f) continue; f.b[0].rotation.y = f.baseY + (n === 1 ? thumbRoll(h.side) : 0); f.b[0].rotation.z = f.baseZ + state.lat[n]; if (this.natural) setCurl(f, n, state.curl[n]); else for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + state.curl[n] * SPLIT[j]; }
      h.pivot.updateMatrixWorld(true);
    };
    const tipOf = (n: number) => { const v = new THREE.Vector3(); h.fingers[n]?.tip?.getWorldPosition(v); return v; };
    const keys = [...t.keys.entries()];
    // a fingertip may touch anywhere along the playable length of its key: depth only counts outside this band
    const zt = (n: number, k: KeyTarget, vz: number) => {
      // the tip must lie ON its key: white keys are ~130 px deep, black ones ~80 px (front part); the thumb plays nearer the front edge
      const white = k.y > 90;
      const lo = white ? (n === 1 ? 84 : 60) : (n === 1 ? 40 : 28), hi = white ? 120 : (n === 1 ? 76 : 72);
      return Math.max(lo, Math.min(hi, vz));
    };
    let mx = 0, my = 0; for (const [, k] of keys) { mx += k.x; my += k.y; } mx /= keys.length; my /= keys.length;
    h.reach = 0;
    apply();
    for (let it = 0; it < 220; it++) {
      // hand distance: over-curled fingers mean the hand is too far forward, straight ones too far back
      let cs = 0, cn = 0; for (const [n] of keys) if (h.fingers[n]) { cs += state.curl[n]; cn++; }
      if (cn) h.reach += (cs / cn - 0.5) * h.len * 0.1;
      h.reach = Math.max(-h.len * 0.6, Math.min(h.len * 0.6, h.reach));
      if (it < 25) state.x += (mx - state.x) * 0.3;
      state.z += (my + h.len * 0.8 + h.reach - state.z) * (it < 25 ? 0.3 : 0.04);
      // hand tilt: line up the outermost two fingers with their keys
      // the forearm fans out from the player's body: far to the left or right of the keyboard centre the whole arm (and the hand with it) turns outward
      const arm = -0.85 * Math.atan((state.x - this.W / 2) / 650);
      let yawGoal = arm;
      if (keys.length >= 2) {
        const ks = [...keys].sort((a, b) => a[1].x - b[1].x);
        const [f1, k1] = ks[0], [f2, k2] = ks[ks.length - 1];
        if (Math.abs(k2.y - k1.y) > this.keyPx * 0.8 && k2.x - k1.x > this.keyPx * 1.5 && h.fingers[f1]?.tip && h.fingers[f2]?.tip) {
          const a = tipOf(f1), b = tipOf(f2);
          let err = Math.atan2(k2.y - k1.y, k2.x - k1.x) - Math.atan2(b.z - a.z, b.x - a.x);
          err = Math.atan2(Math.sin(err), Math.cos(err));
          yawGoal = state.yaw + h.yawSign * err * 0.4 + (arm - state.yaw) * 0.1;
        }
      } else { const f = keys[0][0]; yawGoal = arm + (h.side === 'R' ? 1 : -1) * ((f - 3) * 0.04) * h.yawSign; }
      state.yaw += (Math.max(-0.6, Math.min(0.6, yawGoal)) - state.yaw) * 0.3;
      apply();
      const lats: number[] = [];
      let ex = 0, en = 0, zr = 0, zn = 0, xr = 0, xn = 0;
      for (const [n, k] of keys) {
        const f = h.fingers[n]; if (!f?.tip) continue;
        const v = tipOf(n);
        ex += k.x - v.x; en++;
        const ky = zt(n, k, v.z);
        if (Math.abs(f.jx) > 1e-3) { const lim = 0.75 * (1 - 0.5 * Math.min(1, (state.curl[n] * SPLIT[0]) / 0.4)); state.lat[n] = Math.max(-lim, Math.min(lim, state.lat[n] + Math.max(-0.15, Math.min(0.15, ((k.x - v.x) / f.jx) * 0.8)))); }
        if (Math.abs(f.jz) > 1e-3) {
          state.curl[n] = Math.max(0, Math.min(1.3, state.curl[n] + Math.max(-0.12, Math.min(0.12, ((ky - v.z) / f.jz) * 0.5))));
          if (state.curl[n] <= 0.001 || state.curl[n] >= 1.299) { zr += ky - v.z; zn++; } // finger out of range: the hand itself must move
        }
        const lr = LAT_RANGE[n]; const sgn = (n === 1 ? -1 : 1) * (h.side === 'R' ? -1 : 1) * (Math.sign(f.jx) || 1);
        if (state.lat[n] * sgn <= lr[0] + 0.001 || state.lat[n] * sgn >= lr[1] - 0.001) { xr += k.x - v.x; xn++; }
        lats.push(state.lat[n]);
      }
      anatomLat(h, state.lat);
      // neighbouring fingers cannot curl very differently (shared tendons / muscles): ring follows middle and little finger
      for (const [a, b] of [[3, 4], [4, 5]] as const) { const d = state.curl[a] - state.curl[b]; if (Math.abs(d) > 0.55) state.curl[b] += (d - Math.sign(d) * 0.55) * 0.5; }
      // slide the whole hand by the average miss so the fingers stay near their natural spread
      if (it >= 25 && en) state.x += (ex / en) * 0.3;
      if (it >= 25 && xn) state.x += (xr / xn) * 0.25;
      if (it >= 25 && zn) state.z += (zr / zn) * 0.25;
      const avg = lats.length ? lats.reduce((a, b) => a + b, 0) / lats.length : 0;
      for (let n = 1; n <= 5; n++) if (!t.keys.has(n)) { state.lat[n] += (avg * 0.5 - state.lat[n]) * 0.3; state.curl[n] += ((REST_BY[n] ?? REST_CURL) - state.curl[n]) * 0.3; }
      apply();
    }
    // polish: exact (finite-difference) 2x2 Newton steps per finger, so every tip lands on its key within the anatomical limits
    for (let pass = 0; pass < 14; pass++) {
      for (const [n, k] of keys) {
        const f = h.fingers[n]; if (!f?.tip) continue;
        const ky = k.y;
        const at = (la: number, cu: number) => { state.lat[n] = la; state.curl[n] = cu; apply(); return tipOf(n); };
        const la0 = state.lat[n], cu0 = state.curl[n], e = 0.03;
        const p0 = at(la0, cu0), pl = at(la0 + e, cu0), pc = at(la0, cu0 + e);
        const a11 = (pl.x - p0.x) / e, a12 = (pc.x - p0.x) / e, a21 = (pl.z - p0.z) / e, a22 = (pc.z - p0.z) / e;
        const det = a11 * a22 - a12 * a21;
        let dl = 0, dc = 0;
        if (Math.abs(det) > 1e-6) { const rx = k.x - p0.x, rz = zt(n, k, p0.z) - p0.z; dl = (a22 * rx - a12 * rz) / det; dc = (-a21 * rx + a11 * rz) / det; }
        dl = Math.max(-0.2, Math.min(0.2, dl)); dc = Math.max(-0.25, Math.min(0.25, dc));
        state.lat[n] = la0 + dl; state.curl[n] = Math.max(0, Math.min(1.3, cu0 + dc));
        anatomLat(h, state.lat);
        apply();
      }
      // whatever the joints cannot absorb is taken by the hand itself (so a lone thumb or a far little finger still lands on its key)
      let rx = 0, rz = 0, rn = 0;
      for (const [n, k] of keys) { if (!h.fingers[n]?.tip) continue; const v = tipOf(n); rx += k.x - v.x; rz += zt(n, k, v.z) - v.z; rn++; }
      if (rn) { state.x += (rx / rn) * 0.7; state.z += (rz / rn) * 0.5; apply(); }
    }
    h.goal = state;
    // put the hand back where it was drawn
    const c = h.cur; h.pivot.position.set(c.x, 0, c.z); h.pivot.rotation.y = c.yaw;
    for (let n = 1; n <= 5; n++) { const f = h.fingers[n]; if (!f) continue; f.b[0].rotation.y = f.baseY + (n === 1 ? thumbRoll(h.side) : 0); f.b[0].rotation.z = f.baseZ + c.lat[n]; if (this.natural) setCurl(f, n, c.curl[n]); else for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + c.curl[n] * SPLIT[j]; }
    h.pivot.updateMatrixWorld(true);
    if (first) h.cur = { x: state.x, z: state.z, yaw: state.yaw, lat: [...state.lat], curl: [...state.curl] };
  }

  /** The hands never cross: when both are in use the left one stays at least a hand-width left of the right one. */
  private separate() {
    const L = this.hands.L, R = this.hands.R;
    if (!L?.target || !R?.target) return;
    const gap = this.keyPx * 6;
    const d = R.goal.x - L.goal.x;
    if (d < gap) { const m = (gap - d) / 2; L.goal.x -= m; R.goal.x += m; }
  }

  /**
   * Natural hand motion: critically damped springs (smooth start and stop, no snapping), anatomical joint angles
   * (all three finger joints, curved resting hand like the ones measured in real pianist videos), neighbouring
   * fingers move together a little, little/ring metacarpals arch with the little finger, tiny idle sway.
   */
  private stepNatural(h: HandState, t: HandTarget | null, dt: number, now: number) {
    const spring = (x: number, v: number, g: number, tau: number): [number, number] => {
      const w = 2 / tau, e = Math.exp(-w * dt), d = x - g;
      return [g + (d + (v + w * d) * dt) * e, (v - (v + w * d) * w * dt) * e];
    };
    const g = h.goal, c = h.cur, v = h.vel, ts = now / 1000;
    const sw = (f: number, p: number) => Math.sin(ts * f + p + h.phase);
    [c.x, v.x] = spring(c.x, v.x, g.x + 1.2 * sw(0.9, 0), 0.11);
    [c.z, v.z] = spring(c.z, v.z, g.z + 1.0 * sw(0.7, 1), 0.11);
    [c.yaw, v.yaw] = spring(c.yaw, v.yaw, g.yaw + 0.008 * sw(0.6, 2), 0.16);
    for (let n = 1; n <= 5; n++) {
      const playing = !!t?.keys.has(n);
      const idle = playing ? 0 : 0.025 * sw(0.8 + n * 0.13, n);
      [c.lat[n], v.lat[n]] = spring(c.lat[n], v.lat[n], g.lat[n], 0.075);
      [c.curl[n], v.curl[n]] = spring(c.curl[n], v.curl[n], g.curl[n] + idle, playing ? 0.07 : 0.13);
    }
    [h.lift, v.lift] = spring(h.lift, v.lift, t && !t.pressed ? 1 : 0, 0.045);
    h.pivot.position.set(c.x, 0, c.z); h.pivot.rotation.y = c.yaw;
    for (let n = 1; n <= 5; n++) {
      const f = h.fingers[n]; if (!f) continue;
      const playing = !!t?.keys.has(n);
      const rr = playing ? Math.max(0, h.lift) : 0;
      // neighbours drag each other a little (shared tendons)
      const l = c.curl[n - 1] ?? c.curl[n], r = c.curl[n + 1] ?? c.curl[n];
      const cu = playing ? c.curl[n] : c.curl[n] + 0.14 * (l + r - 2 * c.curl[n]);
      const maxLat = 0.75 * (1 - 0.5 * Math.min(1, cu * 0.4));
      f.b[0].rotation.y = f.baseY + (n === 1 ? thumbRoll(h.side) : 0); f.b[0].rotation.z = f.baseZ + Math.max(-maxLat, Math.min(maxLat, c.lat[n]));
      setCurl(f, n, cu, rr);
    }
    const lc = c.curl[5] ?? 0;
    if (h.pal[4]) h.pal[4].rotation.x = h.pbase[4] + h.archSign * (0.05 + 0.18 * lc);
    if (h.pal[3]) h.pal[3].rotation.x = h.pbase[3] + h.archSign * (0.03 + 0.09 * lc);
    h.pivot.updateMatrixWorld(true);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - (this.lastT || now)) / 1000));
    this.lastT = now;
    if (this.clipOn && this.clipHands) {
      this.clipT += dt; const n = this.clipHands.frames();
      this.clipHands.draw(Math.floor(this.clipT * this.clipHands.fps()) % Math.max(1, n));
      for (const side of ['L', 'R'] as const) { const h = this.hands[side]; if (h) h.pivot.visible = false; }
      this.badges.clear(); this.onFrame?.(); this.renderer.render(this.scene, this.cam); return;
    }
    let any = false;
    for (const side of ['L', 'R'] as const) {
      const h = this.hands[side]; if (!h) continue;
      const t = h.target;
      h.visible += ((t ? 1 : 0) - h.visible) * 0.2;
      h.pivot.visible = h.visible > 0.02;
      if (!h.pivot.visible) continue;
      any = true;
      if (this.natural) this.stepNatural(h, t, dt, now);
      else {
      // glide towards the solved pose: no feedback on the geometry, so nothing can shake
      // critically damped springs: the hand eases out of one position and into the next (no snapping, no overshoot)
      const g = h.goal, c = h.cur, v = h.vel;
      const sp = (x: number, vv: number, gg: number, tau: number): [number, number] => { const w = 2 / tau, e = Math.exp(-w * dt), d = x - gg; return [gg + (d + (vv + w * d) * dt) * e, (vv - (vv + w * d) * w * dt) * e]; };
      [c.x, v.x] = sp(c.x, v.x, g.x, 0.055); [c.z, v.z] = sp(c.z, v.z, g.z, 0.055); [c.yaw, v.yaw] = sp(c.yaw, v.yaw, g.yaw, 0.09);
      for (let n = 1; n <= 5; n++) { [c.lat[n], v.lat[n]] = sp(c.lat[n], v.lat[n], g.lat[n], 0.05); [c.curl[n], v.curl[n]] = sp(c.curl[n], v.curl[n], g.curl[n], 0.045); }
      [h.lift, v.lift] = sp(h.lift, v.lift, t && !t.pressed ? 1 : 0, 0.022);
      h.pivot.position.set(c.x, 0, c.z); h.pivot.rotation.y = c.yaw;
      for (let n = 1; n <= 5; n++) {
        const f = h.fingers[n]; if (!f) continue;
        const raise = t?.keys.has(n) ? h.lift * 0.12 : 0; // a playing finger lifts a little before it strikes
        f.b[0].rotation.y = f.baseY + (n === 1 ? thumbRoll(side) : 0); f.b[0].rotation.z = f.baseZ + c.lat[n];
        for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + (c.curl[n] - raise) * SPLIT[j];
      }
      h.pivot.updateMatrixWorld(true);
      }
    }
    // finger tip screen positions (for number badges)
    this.badges.clear();
    for (const side of ['L', 'R'] as const) {
      const h = this.hands[side]; const t = h?.target; if (!h || !t || !h.pivot.visible) continue;
      for (const n of t.keys.keys()) {
        const tip = h.fingers[n]?.tip; if (!tip) continue;
        const v = new THREE.Vector3(); tip.getWorldPosition(v);
        this.badges.set(side === 'L' ? 100 + n : n, { x: v.x, y: v.z });
      }
    }
    this.onFrame?.();
    if (any || this.dirty) { this.renderer.render(this.scene, this.cam); this.dirty = false; }
  };
  private dirty = true;

  resize(W: number, H: number) {
    this.W = W; this.H = H;
    this.renderer.setSize(W, H, false);
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    this.cam.left = -W / 2; this.cam.right = W / 2; this.cam.top = H / 2; this.cam.bottom = -H / 2; this.cam.updateProjectionMatrix();
    this.cam.position.set(W / 2, 2000, H / 2); this.cam.lookAt(W / 2, 0, H / 2);
    this.dirty = true;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    this.canvas.remove();
  }
}
