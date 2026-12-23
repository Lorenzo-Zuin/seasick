import * as THREE from 'three';
import type { StyleId } from '../../shared/types';
import { Kit, ball, box, canvasTexture, cone, cyl, dispose, ease, lathe, pill, ring } from './kit';
import type { Ocean } from './ocean';

const { PI } = Math;
const HALF = PI / 2;
const up = new THREE.Vector3(0, 1, 0);
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  from: number;
  to: number;
  g: number;
  drag: number;
  spin: number;
  sink: boolean;
}

export interface Puff {
  v?: [number, number, number];
  life?: number;
  from?: number;
  to?: number;
  g?: number;
  drag?: number;
  spin?: number;
  /** Sparisce quando tocca l'acqua. */
  sink?: boolean;
}

/** Un insieme di particelle disegnate in un colpo solo. */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  private readonly bits: (Bit | null)[];
  private next = 0;
  private readonly d = new THREE.Object3D();
  private readonly c = new THREE.Color();

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private readonly max: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.bits = Array.from({ length: max }, () => null);
    this.d.scale.setScalar(0);
    this.d.updateMatrix();
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, this.d.matrix);
      this.mesh.setColorAt(i, this.c);
    }
  }

  emit(p: THREE.Vector3, color: THREE.ColorRepresentation, o: Puff): void {
    const i = this.next;
    this.next = (i + 1) % this.max;
    this.bits[i] = {
      p: p.clone(), v: new THREE.Vector3(...(o.v ?? [0, 0, 0])), age: 0, life: o.life ?? 1, from: o.from ?? 0.1, to: o.to ?? 0,
      g: o.g ?? 0, drag: o.drag ?? 0, spin: o.spin ?? 0, sink: o.sink ?? false,
    };
    this.mesh.setColorAt(i, this.c.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number, ocean: Ocean): void {
    for (let i = 0; i < this.max; i++) {
      const b = this.bits[i];
      if (!b) continue;
      b.age += dt;
      b.v.y -= b.g * dt;
      b.v.multiplyScalar(Math.exp(-b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      const t = b.age / b.life;
      const dead = t >= 1 || (b.sink && b.v.y < 0 && b.p.y < ocean.height(b.p.x, b.p.z));
      const grow = Math.min(1, b.age / 0.07);
      this.d.position.copy(b.p);
      this.d.scale.setScalar(dead ? 0 : THREE.MathUtils.lerp(b.from, b.to, t) * grow);
      this.d.rotation.set(b.age * b.spin, b.age * b.spin * 0.7, i);
      this.d.updateMatrix();
      this.mesh.setMatrixAt(i, this.d.matrix);
      if (dead) this.bits[i] = null;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export type Shell = StyleId | 'c4' | 'gomma' | 'aeroplanino' | 'pedone' | 'bombardiere';

/** Triangolo visibile da entrambi i lati. */
function tri(...v: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...v.slice(0, 3), ...v.slice(6, 9), ...v.slice(3, 6)], 3));
  g.computeVertexNormals();
  return g;
}

/** Il proiettile guarda verso +X. */
function makeShell(kind: Shell): THREE.Group {
  const k = new Kit();
  switch (kind) {
    case 'marina':
      k.add(pill(0.12, 0.36), '#f7f9fb', { r: [0, 0, HALF] }).add(cone(0.13, 0.24), '#e4402d', { p: [0.34, 0, 0], r: [0, 0, -HALF] });
      for (const a of [0, HALF, PI, -HALF]) k.add(box(0.16, 0.14, 0.03, 0.01), '#e4402d', { p: [-0.26, Math.cos(a) * 0.14, Math.sin(a) * 0.14], r: [a, 0, 0] });
      break;
    case 'pirati':
      k.add(ball(0.22), '#24212b').add(cyl(0.05, 0.05, 0.1, 8), '#5a5563', { p: [0, 0.22, 0] }).light(ball(0.06, 8), '#ffd24a', { p: [0, 0.32, 0] });
      break;
    case 'paperelle':
      k.add(ball(0.22), '#ffd21f', { s: [1.15, 0.8, 0.9] }).add(ball(0.15), '#ffd21f', { p: [0.16, 0.22, 0] });
      k.add(ball(0.07), '#ff7b1c', { p: [0.32, 0.21, 0], s: [1.2, 0.5, 1] });
      k.pair(() => ball(0.028, 8), '#26232b', { p: [0.27, 0.27, 0.07] });
      break;
    case 'serenissima':
      k.add(lathe([[0, -0.3], [0.14, -0.3], [0.02, -0.26], [0.02, -0.06], [0.16, 0.06], [0.19, 0.24]]), '#dff3fb');
      k.add(lathe([[0, -0.03], [0.15, 0.07], [0.175, 0.2], [0, 0.2]]), '#ff7a1a');
      k.add(ball(0.055, 8), '#7f9c2c', { p: [0.05, 0.23, 0] }).add(cyl(0.012, 0.012, 0.36, 6), '#e4402d', { p: [-0.06, 0.32, 0], r: [0, 0, 0.35] });
      k.add(cyl(0.12, 0.12, 0.03, 14), '#ffb02e', { p: [0.18, 0.26, 0], r: [HALF, 0, 0] });
      break;
    case 'galattica':
      k.light(pill(0.11, 0.6), '#d9fbff', { r: [0, 0, HALF] }).light(pill(0.06, 0.95), '#4df3ff', { r: [0, 0, HALF] });
      break;
    case 'buffet':
      k.add(ball(0.23), '#e63b2e', { s: [1, 0.86, 1] });
      for (let i = 0; i < 5; i++) k.add(cone(0.05, 0.2, 6), '#4c9a3a', { p: [Math.cos(i * 1.257) * 0.09, 0.2, Math.sin(i * 1.257) * 0.09], r: [Math.sin(i * 1.257) * 1.3, 0, -Math.cos(i * 1.257) * 1.3] });
      break;
    case 'c4':
      for (const [y, z] of [[0, -0.1], [0, 0.1], [0.17, 0]]) k.add(cyl(0.09, 0.09, 0.6, 12), '#e4402d', { p: [0, y, z], r: [0, 0, HALF] });
      k.add(box(0.12, 0.34, 0.42, 0.04), '#26232b', { p: [0, 0.06, 0] }).add(box(0.2, 0.12, 0.16, 0.03), '#e9edf2', { p: [0, 0.28, 0] }).light(ball(0.04, 8), '#5dff7f', { p: [0.06, 0.36, 0] });
      break;
    case 'gomma':
      k.add(ring(0.24, 0.13), '#24212b').add(cyl(0.15, 0.15, 0.2, 16), '#c9d1da', { r: [HALF, 0, 0] }).add(ring(0.27, 0.03), '#ff2e2e', { p: [0, 0, 0.12] });
      break;
    case 'aeroplanino':
      for (const side of [1, -1]) {
        k.light(tri(0.55, 0, 0, -0.4, 0.06, side * 0.4, -0.4, 0, side * 0.05), side > 0 ? '#ffffff' : '#e3e9f4');
        k.light(tri(0.55, 0, 0, -0.4, 0, side * 0.05, -0.4, -0.22, 0), '#c3cfe2');
      }
      break;
    case 'pedone':
      k.add(lathe([[0, -0.4], [0.26, -0.4], [0.26, -0.3], [0.17, -0.22], [0.09, 0.08], [0.17, 0.12], [0.08, 0.16], [0, 0.16]]), '#fff4dc').add(ball(0.17), '#fff4dc', { p: [0, 0.28, 0] });
      break;
    case 'bombardiere':
      k.add(pill(0.17, 0.4), '#3a4452', { r: [0, 0, HALF] }).add(cone(0.2, 0.25, 4), '#3a4452', { p: [-0.4, 0, 0], r: [0, 0, -HALF] });
      k.add(box(0.2, 0.05, 0.3, 0.02), '#ffc82e', { p: [0.1, 0, 0] });
      break;
  }
  return k.build(true);
}

const SPLAT: Partial<Record<Shell, string[]>> = {
  paperelle: ['#ffd21f', '#ffe871', '#ff7b1c'],
  serenissima: ['#ff7a1a', '#ffb02e', '#ffe0b0'],
  galattica: ['#4df3ff', '#ff5ad1', '#ffffff'],
  buffet: ['#e63b2e', '#ff7466', '#b3261e'],
};

export class Fx {
  readonly group = new THREE.Group();
  private readonly soft: Pool;
  private readonly glow: Pool;
  private readonly paper: Pool;
  private readonly flash = new THREE.PointLight('#ffb35c', 0, 16, 1.6);
  private readonly rings: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; age: number; life: number; size: number }[] = [];
  private readonly words = new Map<string, THREE.Texture>();
  private readonly tweens = new Set<{ t: number; ms: number; fn: (k: number) => void; done: () => void }>();
  shake = 0;
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly ocean: Ocean) {
    const blob = new THREE.IcosahedronGeometry(1, 2);
    this.soft = new Pool(blob, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 900);
    this.glow = new Pool(blob, new THREE.MeshBasicMaterial(), 700);
    this.paper = new Pool(new THREE.PlaneGeometry(1, 1.7), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), 420);
    this.group.add(this.soft.mesh, this.glow.mesh, this.paper.mesh, this.flash);
  }

  puff(p: THREE.Vector3, color: THREE.ColorRepresentation, o: Puff = {}): void {
    this.soft.emit(p, color, o);
  }
  spark(p: THREE.Vector3, color: THREE.ColorRepresentation, o: Puff = {}): void {
    this.glow.emit(p, color, o);
  }

  /** Esegue fn con k da 0 a 1 nel tempo dato; la promessa si chiude alla fine. */
  run(ms: number, fn: (k: number) => void): Promise<void> {
    return new Promise((done) => {
      fn(0);
      this.tweens.add({ t: 0, ms, fn, done });
    });
  }
  wait(ms: number): Promise<void> {
    return this.run(ms, () => {});
  }

  ring(p: THREE.Vector3, color: string, size: number, life = 0.9): void {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 1, 40).rotateX(-HALF),
      new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.position.copy(p);
    m.position.y = this.ocean.height(p.x, p.z) + 0.09;
    this.group.add(m);
    this.rings.push({ m, age: 0, life, size });
  }

  splash(p: THREE.Vector3, power = 1, colors = ['#ffffff', '#dff7ff', '#a8e6ef']): void {
    for (let i = 0; i < 46 * power; i++) {
      const a = rnd(0, PI * 2);
      const out = rnd(0.2, 1.5) * power;
      this.puff(p, pick(colors), {
        v: [Math.cos(a) * out, rnd(2.4, 6.4) * Math.sqrt(power), Math.sin(a) * out], g: 11, life: rnd(0.7, 1.4), from: rnd(0.06, 0.17), to: 0.03, sink: true,
      });
    }
    for (let i = 0; i < 9; i++) {
      this.puff(p, '#ffffff', { v: [rnd(-0.4, 0.4), rnd(1.5, 4.6), rnd(-0.4, 0.4)], g: 7, life: 0.8, from: 0.28 * power, to: 0.05 });
    }
    this.ring(p, '#ffffff', 1.5 * power);
    setTimeout(() => this.ring(p, '#ffffff', 1.0 * power), 170);
  }

  boom(p: THREE.Vector3, power = 1, shell: Shell = 'marina'): void {
    const c = SPLAT[shell];
    const at = p.clone().setY(p.y + 0.3);
    for (let i = 0; i < 26 * power; i++) {
      const d = new THREE.Vector3(rnd(-1, 1), rnd(0.1, 1.3), rnd(-1, 1)).normalize().multiplyScalar(rnd(1.5, 4.8) * power);
      this.spark(at, c ? pick(c) : pick(['#fff3b0', '#ffc82e', '#ff7a1a', '#ef3e2c']), { v: d.toArray(), drag: 3.2, life: rnd(0.3, 0.7), from: rnd(0.2, 0.42) * power, to: 0 });
    }
    for (let i = 0; i < 16 * power; i++) {
      this.puff(at, pick(['#5b5663', '#7d7887', '#3d3945', '#a59fae']), {
        v: [rnd(-1.2, 1.2), rnd(1, 3), rnd(-1.2, 1.2)], drag: 1.6, g: -0.7, life: rnd(0.9, 1.9), from: rnd(0.18, 0.34) * power, to: 0.02,
      });
    }
    for (let i = 0; i < 14 * power; i++) {
      const a = rnd(0, PI * 2);
      this.puff(at, c ? pick(c) : pick(['#8a5a33', '#e4402d', '#f7f9fb', '#26384d']), {
        v: [Math.cos(a) * rnd(1.4, 4), rnd(3.5, 7.5), Math.sin(a) * rnd(1.4, 4)], g: 12, life: 1.6, from: rnd(0.06, 0.13), to: 0.05, spin: 9, sink: true,
      });
    }
    this.ring(p, c ? c[0] : '#ffc82e', 2.1 * power, 0.6);
    this.flash.position.copy(at).setY(1.6);
    this.flash.color.set(c ? c[0] : '#ffb35c');
    this.flash.intensity = 60 * power;
    if (!this.calm) this.shake = Math.max(this.shake, 0.2 * power);
  }

  /** Scritta da fumetto che salta fuori e svanisce. */
  word(text: string, p: THREE.Vector3, color = '#ffc82e', size = 1): void {
    const id = text + color;
    let tex = this.words.get(id);
    if (!tex) {
      tex = canvasTexture(1024, 288, (c) => {
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        let px = 170;
        do c.font = `${(px -= 6)}px Shrikhand`;
        while (c.measureText(text).width > 920);
        c.translate(512, 144);
        c.lineJoin = 'round';
        c.strokeStyle = '#0a3350';
        c.lineWidth = 40;
        c.strokeText(text, 0, 8);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 18;
        c.strokeText(text, 0, 0);
        c.fillStyle = color;
        c.fillText(text, 0, 0);
      });
      this.words.set(id, tex);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    s.renderOrder = 20;
    const y = p.y + 1.5;
    const tilt = rnd(-0.14, 0.14);
    this.group.add(s);
    void this.run(1500, (k) => {
      const pop = ease.elastic(Math.min(1, k * 2.6));
      s.position.set(p.x, y + k * 0.9, p.z);
      s.scale.set(5.2 * size * pop, 1.46 * size * pop, 1);
      s.material.rotation = tilt * pop;
      s.material.opacity = k > 0.75 ? 1 - (k - 0.75) * 4 : 1;
    }).then(() => {
      s.material.dispose();
      s.removeFromParent();
    });
  }

  /** Fa volare un proiettile da a verso b lungo un arco. */
  async fly(kind: Shell, a: THREE.Vector3, b: THREE.Vector3, ms: number): Promise<void> {
    const shell = makeShell(kind);
    this.group.add(shell);
    const drop = kind === 'bombardiere';
    const laser = kind === 'galattica';
    const start = drop ? new THREE.Vector3(b.x - 1.6, 8, b.z) : a.clone().setY(Math.max(a.y, 0.6));
    const dist = start.distanceTo(b);
    const mid = start.clone().lerp(b, 0.5).setY(Math.max(start.y, b.y) + (drop ? 0 : laser ? dist * 0.12 : Math.min(9, dist * 0.42)));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, b);
    const dir = new THREE.Vector3();
    const x = new THREE.Vector3(1, 0, 0);
    if (!drop) for (let i = 0; i < 8; i++) this.puff(start, '#ffffff', { v: [rnd(-1, 1), rnd(0.4, 2), rnd(-1, 1)], drag: 3, life: 0.6, from: 0.2, to: 0 });
    let last = 0;
    await this.run(ms, (k) => {
      const t = drop ? ease.in(k) * 0.4 + k * 0.6 : k;
      curve.getPoint(t, shell.position);
      curve.getTangent(t, dir);
      shell.quaternion.setFromUnitVectors(x, dir);
      if (kind === 'paperelle' || kind === 'buffet' || kind === 'pedone' || kind === 'c4') shell.rotateZ(k * 15);
      else if (kind === 'pirati' || kind === 'gomma') shell.rotateZ(-k * 20);
      else if (kind === 'serenissima') shell.rotateZ(-HALF + Math.sin(k * 14) * 0.5);
      else if (kind === 'aeroplanino') shell.rotateX(Math.sin(k * 11) * 0.5);
      if (k - last > 0.028) {
        last = k;
        const p = shell.position;
        const o = { life: 0.55, from: 0.13, to: 0, v: [rnd(-0.2, 0.2), rnd(-0.1, 0.3), rnd(-0.2, 0.2)] as [number, number, number] };
        if (laser) this.spark(p, pick(['#4df3ff', '#ff5ad1']), { ...o, from: 0.09 });
        else if (kind === 'serenissima') this.puff(p, '#ff9a3d', { ...o, g: 6, from: 0.07 });
        else if (kind === 'pirati' || kind === 'c4') this.spark(p, pick(['#ffd24a', '#ff7a1a']), { ...o, from: 0.08 });
        else if (kind !== 'aeroplanino') this.puff(p, '#f4f6f8', o);
      }
    });
    dispose(shell);
  }

  /** Tre palle legate da una catena: girano in volo e si aprono sulle caselle d'arrivo. */
  async flyChain(a: THREE.Vector3, goals: readonly THREE.Vector3[], ms: number): Promise<void> {
    const balls = goals.map(() => makeShell('pirati'));
    const links = Array.from({ length: (goals.length - 1) * 4 }, (_, i) => {
      const m = new Kit().add(ring(0.085, 0.026), '#9aa1ad', { r: [i % 2 ? HALF : 0, 0, 0], s: [1.35, 1, 1] }).build();
      this.group.add(m);
      return m;
    });
    this.group.add(...balls);
    const end = goals[Math.floor(goals.length / 2)];
    const start = a.clone().setY(Math.max(a.y, 0.6));
    const curve = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(end, 0.5).setY(Math.min(9, start.distanceTo(end) * 0.42) + end.y), end);
    const mid = new THREE.Vector3();
    const x = new THREE.Vector3(1, 0, 0);
    const spin = new THREE.Vector3();
    await this.run(ms, (k) => {
      curve.getPoint(k, mid);
      const left = (1 - k) * 13;
      balls.forEach((b, i) => {
        // Lo scarto dal centro ruota sempre meno e all'arrivo coincide con la casella.
        spin.copy(goals[i]).sub(end).applyAxisAngle(up, left).multiplyScalar(0.55 + 0.45 * k);
        b.position.copy(mid).add(spin);
        b.rotation.set(k * 12, 0, k * 9);
      });
      links.forEach((m, i) => {
        const [p, q] = [balls[Math.floor(i / 4)].position, balls[Math.floor(i / 4) + 1].position];
        m.position.lerpVectors(p, q, ((i % 4) + 1) / 5);
        m.quaternion.setFromUnitVectors(x, spin.copy(q).sub(p).normalize());
      });
      this.spark(pick(balls).position, pick(['#ffd24a', '#ff7a1a']), { life: 0.4, from: 0.08, to: 0 });
    });
    for (const m of [...balls, ...links]) dispose(m);
  }

  /** Pioggia di roba da mangiare. */
  feast(p: THREE.Vector3): void {
    for (let i = 0; i < 60; i++) {
      this.puff(new THREE.Vector3(p.x + rnd(-3.4, 3.4), p.y + rnd(3, 8), p.z + rnd(-3, 3)), pick(['#e63b2e', '#ffd21f', '#8ac34a', '#f2c48d', '#ff8fb8', '#fff4dc']), {
        v: [rnd(-0.6, 0.6), rnd(-2, 0), rnd(-0.6, 0.6)], g: 9, life: rnd(1, 1.7), from: rnd(0.1, 0.26), to: 0.08, spin: rnd(2, 8), sink: true,
      });
    }
  }

  confetti(center: THREE.Vector3, n = 90): void {
    for (let i = 0; i < n; i++) {
      this.paper.emit(
        new THREE.Vector3(center.x + rnd(-6, 6), center.y + rnd(5, 9), center.z + rnd(-5, 5)),
        pick(['#ef3e2c', '#ffc82e', '#2f6fe0', '#ffffff', '#1fb5a8', '#ff7fae']),
        { v: [rnd(-0.8, 0.8), rnd(-1.6, -0.6), rnd(-0.8, 0.8)], life: rnd(3.5, 6), from: rnd(0.08, 0.15), to: 0.08, spin: rnd(2, 6), sink: true },
      );
    }
  }

  firework(p: THREE.Vector3): void {
    const col = pick(['#ffc82e', '#ff5a4a', '#5fd4ff', '#ff8fc0', '#9dff8a', '#ffffff']);
    const col2 = pick(['#ffffff', '#ffe9a8', col]);
    for (let i = 0; i < 64; i++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(rnd(5.2, 6.4));
      this.spark(p, i % 3 ? col : col2, { v: d.toArray(), drag: 1.7, g: 1.6, life: rnd(1.0, 1.7), from: 0.15, to: 0 });
    }
    this.flash.position.copy(p);
    this.flash.color.set(col);
    this.flash.intensity = 40;
  }

  /** Il fantasmino della nave affondata sale in cielo. */
  ghost(p: THREE.Vector3): void {
    const k = new Kit();
    k.light(lathe([[0.3, -0.34], [0.33, 0], [0.26, 0.28], [0.12, 0.42], [0, 0.45]]), '#ffffff');
    for (let i = 0; i < 6; i++) k.light(ball(0.1, 8), '#ffffff', { p: [Math.cos(i * 1.047) * 0.24, -0.34, Math.sin(i * 1.047) * 0.24] });
    for (const s of [-1, 1]) k.light(ball(0.055, 8), '#17151c', { p: [s * 0.11, 0.14, 0.26], s: [1, 1.4, 1] }).light(ball(0.09, 8), '#ffffff', { p: [s * 0.36, 0.02, 0.06] });
    k.light(ball(0.05, 8), '#17151c', { p: [0, -0.02, 0.31], s: [1, 1.3, 0.6] });
    k.light(ring(0.18, 0.03), '#ffd24a', { p: [0, 0.62, 0], r: [HALF - 0.25, 0, 0] });
    const g = k.build(false);
    const m = (g.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    m.transparent = true;
    this.group.add(g);
    void this.run(3000, (t) => {
      g.position.set(p.x + Math.sin(t * 9) * 0.35, p.y + 0.3 + t * 5.5, p.z);
      g.rotation.y = Math.sin(t * 6) * 0.35;
      g.scale.setScalar(ease.out(Math.min(1, t * 4)) * 1.2);
      m.opacity = 0.92 * (1 - ease.in(t));
    }).then(() => dispose(g));
  }

  update(dt: number): void {
    for (const w of [...this.tweens]) {
      w.t += dt * 1000;
      const k = Math.min(1, w.t / w.ms);
      w.fn(k);
      if (k >= 1) {
        this.tweens.delete(w);
        w.done();
      }
    }
    this.soft.update(dt, this.ocean);
    this.glow.update(dt, this.ocean);
    this.paper.update(dt, this.ocean);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) {
        dispose(r.m);
        this.rings.splice(i, 1);
        continue;
      }
      r.m.scale.setScalar(0.2 + ease.out(k) * r.size);
      r.m.material.opacity = (1 - k) * 0.85;
    }
    this.flash.intensity *= Math.exp(-dt * 8);
    this.shake *= Math.exp(-dt * 6);
  }
}
