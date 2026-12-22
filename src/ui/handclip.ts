// @ts-nocheck
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

/**
 * Plays joint-angle tracks recorded from real pianists (see tools/hand-tracking) on the rigged hands:
 * forearm + wrist, palm arch, 3 joints and sideways spread for every finger, thumb with its own joints.
 * Replaces the old "curl only" finger model whenever a clip is playing.
 */
const FING: Record<number, string> = { 2: 'finger_index', 3: 'finger_middle', 4: 'finger_ring', 5: 'finger_pinky' };
const D2R = Math.PI / 180;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const Q = (ax: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(ax, a);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const Mx = (a: number[]) => new THREE.Matrix4().set(a[0], a[1], a[2], 0, a[3], a[4], a[5], 0, a[6], a[7], a[8], 0, 0, 0, 0, 1);

export class ClipHands {
  models: any = {};
  slotModel: any = {};
  thumb: any = { L: [], R: [] };
  clip: any = null;
  group = new THREE.Group();
  /** clip px -> canvas px */
  f = 1; ox = 0; oy = 0; cx = 0; cy = 0;
  constructor(private scene: THREE.Scene, buf: ArrayBuffer, mat: THREE.Material) {
    this.scene.add(this.group);
    this.models = { L: this.build('L', buf, mat), R: this.build('R', buf, mat) };
    this.group.visible = false;
  }
  private build(side: 'L' | 'R', buf: ArrayBuffer, mat: THREE.Material) {
    const model = new FBXLoader().parse(buf.slice(0), '');
    const meshes: any[] = [];
    model.traverse((n: any) => { if (n.isSkinnedMesh) meshes.push(n); if (n.isLight) n.visible = false; });
    for (const m of meshes) { m.material = mat; m.frustumCulled = false; const mir = m.scale.x < 0; m.visible = side === 'R' ? mir : !mir; }
    const bones: any = {};
    model.traverse((n: any) => { if (n.name && !bones[n.name]) bones[n.name] = n; });
    const root = new THREE.Group(); root.add(model); this.group.add(root); root.updateMatrixWorld(true);
    const hand = bones['hand' + side];
    const wp = (o: any) => { const v = new THREE.Vector3(); o.getWorldPosition(v); return v; };
    const f: any = {};
    for (let n = 2; n <= 5; n++) { const b = [1, 2, 3].map((j) => bones[`${FING[n]}0${j}${side}`]); f[n] = { b, base: b.map((x: any) => x.rotation.x), baseZ: b[0].rotation.z, tip: bones[`${FING[n]}03${side}_end`] }; }
    const th = ['thumb01', 'thumb02', 'thumb03'].map((n) => bones[n + side]);
    const thTip = bones['thumb03' + side + '_end'] || bones['thumb03_end' + side];
    const q0 = { b: th.map((x: any) => x.quaternion.clone()) };
    const H0 = wp(hand), Ip = wp(f[2].b[0]), Pk = wp(f[5].b[0]), Mi = wp(f[3].b[0]);
    const palm = Ip.distanceTo(Pk);
    const s_m = Ip.clone().sub(Pk).normalize();
    const l_m = Mi.clone().sub(H0); l_m.sub(s_m.clone().multiplyScalar(l_m.dot(s_m))).normalize();
    const n_m = new THREE.Vector3().crossVectors(s_m, l_m);
    const cal = (axis: string, amt: number) => { const fi = f[3]; const t0 = wp(fi.tip); const sv = axis === 'x' ? fi.b[0].rotation.x : fi.b[0].rotation.z; if (axis === 'x') fi.b[0].rotation.x = sv + amt; else fi.b[0].rotation.z = sv + amt; root.updateMatrixWorld(true); const t1 = wp(fi.tip); if (axis === 'x') fi.b[0].rotation.x = sv; else fi.b[0].rotation.z = sv; root.updateMatrixWorld(true); return t1.sub(t0); };
    const chi = Math.sign(cal('x', 0.3).dot(n_m)) || 1;
    const p_m = n_m.clone().multiplyScalar(chi);
    const zSign = Math.sign(cal('z', 0.3).dot(s_m.clone().multiplyScalar(-chi))) || 1;
    const pal = { 3: bones['palm03' + side], 4: bones['palm04' + side] };
    const pbase = { 3: pal[3]?.rotation.x ?? 0, 4: pal[4]?.rotation.x ?? 0 };
    let archSign = 1;
    if (pal[4]) { const t0 = wp(f[5].tip); pal[4].rotation.x += 0.3; root.updateMatrixWorld(true); const d = wp(f[5].tip).sub(t0); pal[4].rotation.x = pbase[4]; root.updateMatrixWorld(true); archSign = Math.sign(d.dot(p_m)) || 1; }
    const M = new THREE.Matrix4().makeBasis(s_m, l_m, n_m);
    const Qpw = new THREE.Quaternion(); hand.parent.getWorldQuaternion(Qpw);
    return { side, root, bones, f, th, thTip, q0, hand, H0, palm, s_m, l_m, n_m, chi, zSign, M, Qpw, qhand0: hand.quaternion.clone(), pal, pbase, archSign };
  }
  private palmLocal(m: any, v: THREE.Vector3) { const d = v.clone().sub(m.H0); return [d.dot(m.s_m) / m.palm, d.dot(m.l_m) / m.palm, d.dot(m.n_m) / m.palm]; }
  private thumbSolve(m: any, loc: number[][], prev: number[]) {
    const apply = (p: number[]) => { m.th[0].quaternion.copy(m.q0.b[0]).multiply(Q(Y, p[0])).multiply(Q(Z, p[1])); m.th[1].quaternion.copy(m.q0.b[1]).multiply(Q(X, p[2])).multiply(Q(Z, p[4])); m.th[2].quaternion.copy(m.q0.b[2]).multiply(Q(X, p[3])); m.th[0].updateMatrixWorld(true); };
    const pos = (o: any) => { const v = new THREE.Vector3(); o.getWorldPosition(v); return this.palmLocal(m, v); };
    const tg = [[m.th[1], loc[2], 1], [m.th[2], loc[3], 1], [m.thTip, loc[4], 1], [m.th[0], loc[1], 0.3]];
    const lim = [[-1.3, 1.3], [-1.3, 1.3], [-0.1, 1.4], [-0.2, 1.5], [-0.7, 0.7]];
    const err = (p: number[]) => { apply(p); let e = 0; for (const [o, l, w] of tg) { const q = pos(o); e += w * ((q[0] - l[0]) ** 2 + (q[1] - l[1]) ** 2 + (q[2] - l[2]) ** 2); } for (let k = 0; k < 5; k++) e += 0.02 * (p[k] - prev[k]) ** 2; return e; };
    let p = prev.slice(), best = err(p), step = 0.25;
    for (let it = 0; it < 60; it++) { let imp = false; for (let k = 0; k < 5; k++) for (const sg of [1, -1]) { const q = p.slice(); q[k] = Math.max(lim[k][0], Math.min(lim[k][1], q[k] + sg * step)); const e = err(q); if (e < best - 1e-7) { best = e; p = q; imp = true; } } if (!imp) { step *= 0.5; if (step < 0.01) break; } }
    return p;
  }
  /** Loads a clip: picks the matching model per hand and solves the thumb of every frame (done once). */
  setClip(clip: any, canvasW: number, canvasH: number, keyPx: number) {
    this.clip = clip; const N = clip.frames.length;
    this.slotModel = {};
    for (const lab of ['L', 'R']) { const fr = clip.frames.find((x: any) => x[lab]); if (!fr) continue; const ps = fr[lab].ps; this.slotModel[lab] = this.models.L.chi === ps ? this.models.L : this.models.R.chi === ps ? this.models.R : this.models.L; }
    for (const lab of ['L', 'R']) {
      const m = this.slotModel[lab]; if (!m) { this.thumb[lab] = []; continue; }
      m.root.position.set(0, 0, 0); m.root.quaternion.identity(); m.root.scale.setScalar(1); m.hand.quaternion.copy(m.qhand0); m.root.updateMatrixWorld(true);
      let prev = [0, 0, 0.2, 0.2, 0]; const arr: any[] = [];
      for (let i = 0; i < N; i++) { const h = clip.frames[i][lab]; if (!h) { arr.push(null); continue; } prev = this.thumbSolve(m, h.loc, prev); arr.push(prev); }
      const a = 0.55; let last: any = null;
      const fw = arr.map((p) => { if (!p) return null; last = last ? last.map((v: number, k: number) => a * p[k] + (1 - a) * v) : p.slice(); return last.slice(); });
      last = null;
      for (let i = N - 1; i >= 0; i--) { const p = fw[i]; if (!p) continue; last = last ? last.map((v: number, k: number) => a * p[k] + (1 - a) * v) : p.slice(); fw[i] = last.slice(); }
      this.thumb[lab] = fw;
    }
    // fit the clip into the canvas: palm = 3 keys wide, hands centred horizontally near the keyboard
    const all = clip.frames.flatMap((fr: any) => Object.values(fr).map((h: any) => h));
    const palm = all.reduce((s: number, h: any) => s + h.palm_px, 0) / Math.max(1, all.length);
    this.f = (keyPx * 3) / palm;
    this.cx = all.reduce((s: number, h: any) => s + h.pos[0], 0) / Math.max(1, all.length);
    this.cy = all.reduce((s: number, h: any) => s + h.pos[1], 0) / Math.max(1, all.length);
    this.ox = canvasW / 2; this.oy = canvasH * 0.62;
  }
  frames() { return this.clip ? this.clip.frames.length : 0; }
  fps() { return this.clip?.fps || 30; }
  show(v: boolean) { this.group.visible = v; }
  draw(i: number) {
    const fr = this.clip.frames[i];
    for (const m of [this.models.L, this.models.R]) m.root.visible = false;
    for (const lab of ['L', 'R']) {
      const h = fr[lab], m = this.slotModel[lab]; if (!h || !m) continue; m.root.visible = true;
      if (m.pal[3]) { m.pal[3].rotation.x = m.pbase[3] + m.archSign * h.arch[0]; m.pal[4].rotation.x = m.pbase[4] + m.archSign * h.arch[1]; }
      for (let n = 2; n <= 5; n++) { const a = h.ang[n], fi = m.f[n]; fi.b[0].rotation.z = fi.baseZ + m.zSign * a[0] * D2R; for (let j = 0; j < 3; j++) fi.b[j].rotation.x = fi.base[j] + a[1 + j] * D2R; }
      const tp = this.thumb[lab][i] || [0, 0, 0.2, 0.2, 0];
      m.th[0].quaternion.copy(m.q0.b[0]).multiply(Q(Y, tp[0])).multiply(Q(Z, tp[1])); m.th[1].quaternion.copy(m.q0.b[1]).multiply(Q(X, tp[2])).multiply(Q(Z, tp[4])); m.th[2].quaternion.copy(m.q0.b[2]).multiply(Q(X, tp[3]));
      const Rf = Mx(h.Ff), Rh = Mx(h.Fh);
      const Gf = new THREE.Matrix4().multiplyMatrices(Rf, m.M.clone().transpose());
      const qG = new THREE.Quaternion().setFromRotationMatrix(Gf);
      const rel = new THREE.Matrix4().multiplyMatrices(Rf.clone().transpose(), Rh);
      const dm = new THREE.Matrix4().multiplyMatrices(m.M, new THREE.Matrix4().multiplyMatrices(rel, m.M.clone().transpose()));
      const qd = new THREE.Quaternion().setFromRotationMatrix(dm); const qp = m.Qpw.clone();
      m.hand.quaternion.copy(qp.clone().invert().multiply(qd).multiply(qp)).multiply(m.qhand0);
      const k = h.palm_px * h.sc * this.f / m.palm; m.root.scale.setScalar(k); m.root.quaternion.copy(qG);
      const T = V(this.ox + (h.pos[0] - this.cx) * this.f, 0, this.oy + (h.pos[1] - this.cy) * this.f);
      const hr = m.H0.clone().multiplyScalar(k).applyQuaternion(qG); m.root.position.copy(T.sub(hr)); m.root.updateMatrixWorld(true);
    }
  }
}
