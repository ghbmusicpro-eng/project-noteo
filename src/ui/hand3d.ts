import * as THREE from 'three';
import { fbxUrl } from '../assets/handdata';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

/**
 * Realistic 3D hands (rigged FBX supplied by the owner) drawn from above on a transparent canvas.
 * Fingers point away from the player, the active finger is placed on its key and curls to press.
 */
const FINGERS: Record<number, string> = { 1: 'thumb', 2: 'finger_index', 3: 'finger_middle', 4: 'finger_ring', 5: 'finger_pinky' };
const SPLIT = [0.3, 0.45, 0.25]; // how a finger's total curl is shared by its three joints
// book: long fingers (3) curve more, the little finger stays straighter, the thumb stays low
const REST_BY: Record<number, number> = { 1: 0.15, 2: 0.5, 3: 0.62, 4: 0.5, 5: 0.32 };
const REST_CURL = 0.45;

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

  private constructor(parent: HTMLElement, private W: number, private H: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hand3d';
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
      const f: Finger = { b, tip: bones[`${nm}03${side}_end`] ?? null, base: b.map((x) => x.rotation.x), baseZ: b[0].rotation.z, curl: REST_BY[n] ?? REST_CURL, lat: 0, jx: 0, jz: 0 };
      // probe how the fingertip moves when the knuckle bends sideways / curls (px per radian)
      const p0 = tipPos(f);
      b[0].rotation.z = f.baseZ + 0.15; pivot.updateMatrixWorld(true); const p1 = tipPos(f); b[0].rotation.z = f.baseZ;
      b[0].rotation.x = f.base[0] + 0.15; pivot.updateMatrixWorld(true); const p2 = tipPos(f); b[0].rotation.x = f.base[0];
      f.jx = (p1.x - p0.x) / 0.15; f.jz = (p2.z - p0.z) / 0.15;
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
    return { side, pivot, fingers, target: null, visible: 0, len, kx: this.W / 2, yaw: 0, yawSign, reach: 0, sig: '', goal: blank(), cur: blank(), lift: 0 };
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
      for (let n = 1; n <= 5; n++) { const f = h.fingers[n]; if (!f) continue; f.b[0].rotation.z = f.baseZ + state.lat[n]; for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + state.curl[n] * SPLIT[j]; }
      h.pivot.updateMatrixWorld(true);
    };
    const tipOf = (n: number) => { const v = new THREE.Vector3(); h.fingers[n]?.tip?.getWorldPosition(v); return v; };
    const keys = [...t.keys.entries()];
    let mx = 0, my = 0; for (const [, k] of keys) { mx += k.x; my += k.y; } mx /= keys.length; my /= keys.length;
    h.reach = 0;
    apply();
    for (let it = 0; it < 220; it++) {
      // hand distance: over-curled fingers mean the hand is too far forward, straight ones too far back
      let cs = 0, cn = 0; for (const [n] of keys) if (h.fingers[n]) { cs += state.curl[n]; cn++; }
      if (cn) h.reach += (cs / cn - 0.5) * h.len * 0.1;
      h.reach = Math.max(-h.len * 0.6, Math.min(h.len * 0.6, h.reach));
      if (it < 25) state.x += (mx - state.x) * 0.3; state.z += (my + h.len * 0.8 + h.reach - state.z) * 0.3;
      // hand tilt: line up the outermost two fingers with their keys
      let yawGoal = 0;
      if (keys.length >= 2) {
        const ks = [...keys].sort((a, b) => a[1].x - b[1].x);
        const [f1, k1] = ks[0], [f2, k2] = ks[ks.length - 1];
        if (k2.x - k1.x > this.keyPx * 1.5 && h.fingers[f1]?.tip && h.fingers[f2]?.tip) {
          const a = tipOf(f1), b = tipOf(f2);
          let err = Math.atan2(k2.y - k1.y, k2.x - k1.x) - Math.atan2(b.z - a.z, b.x - a.x);
          err = Math.atan2(Math.sin(err), Math.cos(err));
          yawGoal = state.yaw + h.yawSign * err * 0.4;
        }
      } else { const f = keys[0][0]; yawGoal = (h.side === 'R' ? 1 : -1) * ((f - 3) * 0.04) * h.yawSign; }
      state.yaw += (Math.max(-0.36, Math.min(0.36, yawGoal)) - state.yaw) * 0.3;
      apply();
      const lats: number[] = [];
      let ex = 0, en = 0;
      for (const [n, k] of keys) {
        const f = h.fingers[n]; if (!f?.tip) continue;
        const v = tipOf(n);
        ex += k.x - v.x; en++;
        if (Math.abs(f.jx) > 1e-3) state.lat[n] = Math.max(-0.75, Math.min(0.75, state.lat[n] + Math.max(-0.15, Math.min(0.15, ((k.x - v.x) / f.jx) * 0.8))));
        if (Math.abs(f.jz) > 1e-3) state.curl[n] = Math.max(0, Math.min(1.3, state.curl[n] + Math.max(-0.12, Math.min(0.12, ((k.y - v.z) / f.jz) * 0.5))));
        lats.push(state.lat[n]);
      }
      // slide the whole hand by the average miss so the fingers stay near their natural spread
      if (it >= 25 && en) state.x += (ex / en) * 0.3;
      const avg = lats.length ? lats.reduce((a, b) => a + b, 0) / lats.length : 0;
      for (let n = 1; n <= 5; n++) if (!t.keys.has(n)) { state.lat[n] += (avg * 0.5 - state.lat[n]) * 0.3; state.curl[n] += ((REST_BY[n] ?? REST_CURL) - state.curl[n]) * 0.3; }
      apply();
    }
    h.goal = state;
    // put the hand back where it was drawn
    const c = h.cur; h.pivot.position.set(c.x, 0, c.z); h.pivot.rotation.y = c.yaw;
    for (let n = 1; n <= 5; n++) { const f = h.fingers[n]; if (!f) continue; f.b[0].rotation.z = f.baseZ + c.lat[n]; for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + c.curl[n] * SPLIT[j]; }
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

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - (this.lastT || now)) / 1000));
    this.lastT = now;
    let any = false;
    for (const side of ['L', 'R'] as const) {
      const h = this.hands[side]; if (!h) continue;
      const t = h.target;
      h.visible += ((t ? 1 : 0) - h.visible) * 0.2;
      h.pivot.visible = h.visible > 0.02;
      if (!h.pivot.visible) continue;
      any = true;
      // glide towards the solved pose: no feedback on the geometry, so nothing can shake
      const k = 1 - Math.exp(-dt / 0.03), g = h.goal, c = h.cur;
      c.x += (g.x - c.x) * k; c.z += (g.z - c.z) * k; c.yaw += (g.yaw - c.yaw) * k;
      for (let n = 1; n <= 5; n++) { c.lat[n] += (g.lat[n] - c.lat[n]) * k; c.curl[n] += (g.curl[n] - c.curl[n]) * k; }
      h.lift += ((t && !t.pressed ? 1 : 0) - h.lift) * (1 - Math.exp(-dt / 0.016));
      h.pivot.position.set(c.x, 0, c.z); h.pivot.rotation.y = c.yaw;
      for (let n = 1; n <= 5; n++) {
        const f = h.fingers[n]; if (!f) continue;
        const raise = t?.keys.has(n) ? h.lift * 0.12 : 0; // a playing finger lifts a little before it strikes
        f.b[0].rotation.z = f.baseZ + c.lat[n];
        for (let j = 0; j < 3; j++) f.b[j].rotation.x = f.base[j] + (c.curl[n] - raise) * SPLIT[j];
      }
      h.pivot.updateMatrixWorld(true);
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
