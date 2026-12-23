import * as THREE from 'three';
import { Kit, ball, box, canvasTexture, cone, cyl, dispose, dome, ease, hull, lathe, pill, ring, tube } from './kit';
import { ShipModel } from './ships';
import { pick, rnd, type Fx } from './fx';
import type { Ocean } from './ocean';

const { PI } = Math;
const HALF = PI / 2;

type Actor = (t: number, dt: number) => boolean;

/** Un oggetto cliccabile del paesaggio. */
export interface Clickable {
  obj: THREE.Object3D;
  egg: string;
  hit: () => void;
}

/** Ala o pinna: contorno (x, z) con spessore minimo e bordo smussato, stesa in orizzontale. */
function wing(pts: [number, number][]): THREE.BufferGeometry {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, bevelSegments: 2 }).translate(0, 0, -0.009).rotateX(-HALF);
}

/** La vita intorno alla battaglia: gabbiani, ospiti di passaggio e le sorprese degli easter egg. */
export class Ambient {
  readonly group = new THREE.Group();
  readonly clickables: Clickable[] = [];
  private readonly actors = new Set<Actor>();
  private nextGuest = 14;
  private age = 0;
  /** Quanto le navi ondeggiano (spritz) e ballano (discoteca). */
  sway = 1;
  dance = 0;
  snow = false;

  constructor(private readonly ocean: Ocean, private readonly fx: Fx, private readonly sound: (id: string) => void) {
    for (let i = 0; i < 4; i++) this.gull(i);
  }

  private add(obj: THREE.Object3D, step: Actor): void {
    this.group.add(obj);
    const actor: Actor = (t, dt) => {
      if (step(t, dt)) return true;
      dispose(obj);
      const i = this.clickables.findIndex((c) => c.obj === obj);
      if (i >= 0) this.clickables.splice(i, 1);
      return false;
    };
    this.actors.add(actor);
  }

  private gull(i: number): void {
    const g = new Kit().add(lathe([[0, -0.36], [0.05, -0.33], [0.12, -0.16], [0.15, 0.02], [0.12, 0.18], [0.07, 0.27], [0, 0.29]], 18), '#ffffff', { r: [0, 0, -HALF] })
      .add(ball(0.105, 18), '#ffffff', { p: [0.27, 0.08, 0] })
      .add(cone(0.034, 0.15, 10), '#ffb02e', { p: [0.42, 0.065, 0], r: [0, 0, -HALF - 0.12] })
      .pair(() => ball(0.021, 8), '#17151c', { p: [0.33, 0.12, 0.066] })
      .pair(() => pill(0.012, 0.12), '#ffb02e', { p: [-0.2, -0.13, 0.05], r: [0, 0, 1.2] })
      .add(wing([[0, 0], [-0.26, 0.14], [-0.3, 0], [-0.26, -0.14]]), '#dfe6ec', { p: [-0.24, 0.02, 0] }).build();
    const wings = [-1, 1].map((s) => {
      const w = new Kit().add(wing([[0.14, 0], [0.15, 0.3], [0.02, 0.62], [-0.1, 0.6], [-0.15, 0.3], [-0.14, 0]]), '#f4f8fb', { s: [1, 1, s] })
        .add(wing([[0.03, 0.6], [-0.14, 0.98], [-0.17, 0.96], [-0.105, 0.58]]), '#4a5360', { s: [1, 1, s] })
        .add(wing([[0.02, 0.02], [0.0, 0.52], [-0.1, 0.52], [-0.1, 0.02]]), '#b9c5cf', { p: [-0.03, 0.012, 0], s: [1, 1, s] }).build();
      w.position.set(0, 0.06, s * 0.08);
      g.add(w);
      return w;
    });
    const r = rnd(12, 18);
    const off = i * 1.7;
    let scared = 0;
    this.clickables.push({
      obj: g, egg: 'gabbiano',
      hit: () => {
        scared = 1;
        this.sound('gabbiano');
        const p = g.getWorldPosition(new THREE.Vector3());
        for (let n = 0; n < 14; n++) this.fx.puff(p, '#ffffff', { v: [rnd(-1.6, 1.6), rnd(-0.4, 1.8), rnd(-1.6, 1.6)], g: 1.2, drag: 1.6, life: rnd(1, 2), from: 0.09, to: 0.03, spin: 4 });
        this.fx.word(pick(['EHI!', 'QUACK?', 'SCUSI?!']), p, '#ffffff', 0.55);
      },
    });
    this.add(g, (t, dt) => {
      scared = Math.max(0, scared - dt * 0.35);
      const a = t * (0.22 + i * 0.03) + off;
      g.position.set(Math.cos(a) * r, 5.2 + i * 0.7 + Math.sin(t * 0.7 + i) * 0.6 + scared * 3, Math.sin(a) * r * 0.8 - 4);
      g.rotation.set(-0.25, -a - HALF + (scared > 0 ? t * 9 : 0), 0);
      const flap = Math.sin(t * (scared ? 26 : 7) + i) * (Math.sin(t * 0.5 + i * 2) > -0.2 || scared ? 0.6 : 0.08);
      wings[0].rotation.x = flap;
      wings[1].rotation.x = -flap;
      return true;
    });
  }

  /** Qualcosa che attraversa il mare dietro le griglie. */
  private cross(obj: THREE.Object3D, { z = -15, from = -34, to = 34, sec = 22, y = 0, face = 0 }, each?: Actor): void {
    const t0 = this.age;
    obj.position.set(from, 0, z);
    obj.rotation.y = (to > from ? 0 : PI) + face;
    this.add(obj, (t, dt) => {
      const k = (this.age - t0) / sec;
      const x = THREE.MathUtils.lerp(from, to, k);
      obj.position.set(x, this.ocean.height(x, z) + y, z);
      obj.rotation.z = Math.sin(t * 1.3) * 0.05;
      each?.(t, dt);
      return k < 1;
    });
  }

  // --- ospiti di passaggio ---------------------------------------------------

  static readonly GUESTS = ['balena', 'squalo', 'pedalo', 'bottiglia', 'delfini', 'periscopio', 'slitta'] as const;

  /** Fa arrivare un ospite: a caso, oppure quello chiesto dalla console. */
  guest(name: string = pick(Ambient.GUESTS.slice(0, this.snow ? 7 : 6))): void {
    const side = Math.random() < 0.5 ? 1 : -1;
    const way = { from: -34 * side, to: 34 * side };
    if (name === 'balena') this.whale();
    else if (name === 'squalo') this.shark(way);
    else if (name === 'pedalo') this.pedalo(way);
    else if (name === 'bottiglia') this.bottle(way);
    else if (name === 'delfini') this.dolphins(way);
    else if (name === 'periscopio') this.periscope();
    else if (name === 'slitta') this.sleigh();
  }

  private whale(): void {
    const k = new Kit();
    k.add(ball(1.7, 24), '#3b6fa8', { s: [1.65, 0.95, 1] }).add(ball(1.6, 24), '#dbeaf5', { p: [0.2, -0.32, 0], s: [1.55, 0.75, 0.92] });
    k.pair(() => ball(0.17), '#ffffff', { p: [1.85, 0.25, 1.05] }).pair(() => ball(0.1), '#17151c', { p: [1.96, 0.28, 1.13] });
    k.pair(() => ball(0.7, 14), '#2f5d90', { p: [0.4, -0.5, 1.6], s: [0.9, 0.2, 1.2], r: [0.4, 0.4, 0] });
    k.pair(() => ball(0.7, 14), '#2f5d90', { p: [-3.2, 0.9, 0.55], s: [0.7, 0.22, 1.1], r: [0.2, 0.7, 0.4] });
    k.add(cone(0.75, 2, 14), '#3b6fa8', { p: [-2.6, 0.45, 0], r: [0, 0, HALF - 0.35] });
    const g = k.build();
    const x = rnd(-14, 14);
    const z = -21;
    let blown = false;
    const t0 = this.age;
    this.add(g, () => {
      const k2 = (this.age - t0) / 6;
      g.position.set(x + k2 * 7, -3 + Math.sin(k2 * PI) * 4.4, z);
      g.rotation.z = Math.cos(k2 * PI) * 0.7;
      if (!blown && k2 > 0.42) {
        blown = true;
        this.sound('balena');
        for (let i = 0; i < 60; i++) this.fx.puff(g.position.clone().add(new THREE.Vector3(0.6, 1.6, 0)), '#ffffff', { v: [rnd(-1.4, 1.4), rnd(5, 9), rnd(-1.4, 1.4)], g: 10, life: 1.6, from: rnd(0.1, 0.26), to: 0.05, sink: true });
      }
      if (k2 > 0.93 && Math.random() < 0.5) this.fx.splash(g.position.clone().setY(0), 1.3);
      return k2 < 1;
    });
  }

  private shark(way: { from: number; to: number }): void {
    const g = new Kit().use('gloss').add(wing([[0.5, 0], [0.1, 0.62], [-0.32, 0.98], [-0.42, 0.94], [-0.34, 0.4], [-0.42, 0]]), '#6d7f92', { p: [0, -0.1, 0], r: [-HALF, 0, 0], s: [1.1, 2.4, 1.1] })
      .add(wing([[0.24, 0], [-0.1, 0.5], [-0.22, 0.52], [-0.16, 0]]), '#6d7f92', { p: [-1.5, -0.1, 0], r: [-HALF, 0, 0], s: [1.1, 2, 1.1] })
      .add(pill(0.3, 1.5), '#5d6e80', { p: [-0.5, -0.24, 0], r: [0, 0, HALF], s: [1, 1, 0.9] }).build();
    this.cross(g, { ...way, z: rnd(-15, -13.5), sec: 26 }, () => {
      if (Math.random() < 0.3) this.fx.puff(g.position.clone().setY(this.ocean.level + 0.05), '#ffffff', { life: 0.9, from: 0.08, to: 0.16 });
      return true;
    });
  }

  private pedalo(way: { from: number; to: number }): void {
    const k = new Kit();
    k.pair(() => hull(2.4, 0.42, 0.34), '#ef3e2c', { p: [0, -0.1, 0.55] });
    k.add(box(1.5, 0.12, 1.3), '#ffffff', { p: [-0.1, 0.32, 0] }).add(box(0.5, 0.7, 1.1), '#ffc82e', { p: [-0.7, 0.66, 0] });
    k.add(new THREE.CylinderGeometry(0.3, 0.3, 2, 12, 1, true, 0, PI), '#2f6fe0', { p: [-1.1, 1.0, 0], r: [0.2, HALF, 0.6] });
    for (const [z, c] of [[-0.3, '#f2b98c'], [0.3, '#c98a5e']] as const) {
      k.add(pill(0.17, 0.3), z < 0 ? '#1fb5a8' : '#ff7fae', { p: [-0.42, 0.78, z] }).add(ball(0.17), c, { p: [-0.4, 1.2, z] });
      k.add(z < 0 ? cyl(0.28, 0.28, 0.04, 16) : dome(0.19), z < 0 ? '#f3d37a' : '#7b4a2b', { p: [-0.42, 1.31, z] });
    }
    const g = k.build();
    this.cross(g, { ...way, sec: 34 }, () => {
      if (Math.random() < 0.4) this.fx.puff(g.position.clone().add(new THREE.Vector3(-Math.sign(way.to) * 1.4, 0.1, 0)), '#ffffff', { v: [0, rnd(0.5, 1.6), 0], g: 5, life: 0.6, from: 0.1, to: 0.02 });
      return true;
    });
  }

  private bottle(way: { from: number; to: number }): void {
    const g = new Kit()
      .add(lathe([[0, -0.5], [0.2, -0.5], [0.2, 0.12], [0.07, 0.3], [0.07, 0.52], [0, 0.52]]), '#7fd1a5', { r: [0, 0, -1.1] })
      .add(cyl(0.075, 0.065, 0.14, 10), '#c99a5b', { p: [0.5, 0.26, 0], r: [0, 0, -1.1] })
      .add(cyl(0.1, 0.1, 0.42, 10), '#fff4dc', { p: [-0.1, 0.06, 0.06], r: [0, 0, -1.1] }).build();
    g.scale.setScalar(1.5);
    this.clickables.push({
      obj: g, egg: 'bottiglia',
      hit: () => {
        this.fx.splash(g.position.clone(), 0.7);
        this.sound('tappo');
      },
    });
    this.cross(g, { from: way.from * 0.7, to: way.to * 0.7, z: -12.6, sec: 46, y: 0.12 }, () => {
      g.rotation.x = Math.sin(this.age * 1.7) * 0.3;
      return true;
    });
  }

  private dolphins(way: { from: number; to: number }): void {
    for (let i = 0; i < 3; i++) {
      const g = new Kit().use('gloss').add(tube([[-1.05, 0.02, 0], [-0.5, 0.1, 0], [0.2, 0.1, 0], [0.75, 0.02, 0]], 0.12, 20), '#6fa3c7')
        .add(lathe([[0, -1.1], [0.09, -1], [0.26, -0.5], [0.36, 0.1], [0.3, 0.55], [0.17, 0.82], [0.09, 0.95], [0.07, 1.14], [0, 1.18]], 24), '#6fa3c7', { r: [0, 0, -HALF] })
        .add(lathe([[0, -0.7], [0.18, -0.5], [0.31, 0.1], [0.26, 0.5], [0.08, 0.86], [0.05, 1.12], [0, 1.14]], 22), '#eaf4fa', { p: [0.02, -0.075, 0], r: [0, 0, -HALF], s: [1, 1, 0.92] })
        .add(wing([[0.24, 0], [-0.14, 0.42], [-0.22, 0.4], [-0.1, 0]]), '#5a8bb0', { p: [-0.02, 0.3, 0], r: [-HALF, 0, 0], s: [1, 1.4, 1] })
        .add(wing([[0.16, 0], [-0.2, 0.44], [-0.26, 0.42], [-0.1, 0], [-0.26, -0.42], [-0.2, -0.44]]), '#5a8bb0', { p: [-1.05, 0.02, 0], s: [1, 1.4, 1] })
        .pair(() => wing([[0.16, 0], [-0.12, 0.42], [-0.18, 0.4], [-0.06, 0]]), '#5a8bb0', { p: [0.36, -0.16, 0.2], r: [0.5, 0, 0] })
        .pair(() => ball(0.05, 10), '#17151c', { p: [0.66, 0.05, 0.2] }).pair(() => ball(0.018, 6), '#ffffff', { p: [0.68, 0.075, 0.24] }).build();
      const t0 = this.age + i * 0.5;
      const dir = Math.sign(way.to);
      let was = 1;
      this.add(g, () => {
        const k = Math.max(0, (this.age - t0) / 13);
        const hop = Math.sin(k * PI * 11);
        g.position.set(THREE.MathUtils.lerp(way.from, way.to, k), hop * 1.5 - 0.3, -15 - i * 0.9);
        g.rotation.set(0, dir > 0 ? 0 : PI, Math.cos(k * PI * 11) * 0.8);
        if (was > 0 !== hop > 0) this.fx.splash(g.position.clone().setY(0), 0.4);
        was = hop;
        return k < 1;
      });
    }
  }

  private periscope(): void {
    const g = new Kit().use('metal').add(cyl(0.1, 0.1, 2.6, 18), '#6f7e90', { p: [0, -0.4, 0] }).add(cyl(0.13, 0.13, 0.08, 18), '#d9a441', { p: [0, 0.5, 0] })
      .add(tube([[0, 0.8, 0], [0.02, 0.95, 0], [0.14, 1.02, 0], [0.34, 1.02, 0]], 0.13, 16), '#6f7e90').add(ring(0.14, 0.03), '#d9a441', { p: [0.35, 1.02, 0], r: [0, HALF, 0] })
      .use('gloss').add(ball(0.125, 16), '#9ff0ff', { p: [0.33, 1.02, 0], s: [0.4, 1, 1] }).use('toy').add(ball(0.055, 10), '#17151c', { p: [0.38, 1.03, 0], s: [0.4, 1, 1] }).build();
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 28).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
    const x = rnd(-9, 9);
    const t0 = this.age;
    g.add(ripple);
    this.add(g, () => {
      const k = (this.age - t0) / 9;
      const up = Math.min(1, Math.max(0, Math.sin(k * PI)) * 2.2);
      const water = this.ocean.height(x, -13.4);
      g.position.set(x, water - 1.35 + up * 1.35, -13.4);
      const go = (this.age * 0.6) % 1;
      ripple.position.y = water - g.position.y + 0.04;
      ripple.scale.setScalar(0.8 + go * 2);
      ripple.material.opacity = (1 - go) * 0.7 * up;
      g.rotation.y = Math.sin(k * 12) * 1.6 - HALF;
      return k < 1;
    });
  }

  // --- easter egg condivisi --------------------------------------------------

  kraken(at: THREE.Vector3): void {
    this.sound('kraken');
    this.fx.word('KRAKEN!', at.clone().setY(1.5), '#c78bff', 1.5);
    for (let n = 0; n < 7; n++) {
      const a = (n / 7) * PI * 2;
      const base = new THREE.Group();
      base.position.set(at.x + Math.cos(a) * 6.6, 0, at.z + Math.sin(a) * 6.6);
      base.rotation.y = -a + PI;
      const joints: THREE.Object3D[] = [];
      let parent: THREE.Object3D = base;
      for (let i = 0; i < 9; i++) {
        const r = 0.44 * (1 - i / 10.5);
        const j = new Kit().add(ball(r, 14), '#8a4fd3', { p: [0, 0.26, 0], s: [1, 1.35, 1] }).add(cyl(r * 0.42, r * 0.42, 0.05, 10), '#ffc4ea', { p: [r * 0.86, 0.26, 0], r: [0, 0, HALF] }).build();
        j.position.y = i ? 0.5 : 0;
        parent.add(j);
        joints.push(j);
        parent = j;
      }
      const t0 = this.age + n * 0.12;
      this.add(base, (t) => {
        const k = (this.age - t0) / 6;
        const up = THREE.MathUtils.clamp(Math.sin(Math.max(0, k) * PI) * 2.6, 0, 1);
        base.position.y = -5 + up * 5 + this.ocean.level;
        joints.forEach((j, i) => (j.rotation.z = -0.1 - Math.sin(t * 2.4 + n + i * 0.55) * 0.2 - i * 0.02));
        if (up < 0.95 && Math.random() < 0.12) this.fx.splash(base.position.clone().setY(0), 0.4);
        return k < 1;
      });
    }
  }

  spritz(): void {
    this.sound('brindisi');
    const from = { d: this.ocean.u.uDeep.value.clone() as THREE.Color, s: this.ocean.u.uShallow.value.clone() as THREE.Color };
    const deep = new THREE.Color('#e2560f');
    const shallow = new THREE.Color('#ffab3d');
    void this.fx.run(11000, (k) => {
      const on = Math.min(1, Math.sin(k * PI) * 3);
      this.ocean.u.uDeep.value.lerpColors(from.d, deep, on);
      this.ocean.u.uShallow.value.lerpColors(from.s, shallow, on);
      this.sway = 1 + on * 5.5;
      if (Math.random() < 0.6 * on) this.fx.puff(new THREE.Vector3(rnd(-12, 12), 0.05, rnd(-12, 12)), '#fff0d6', { v: [0, rnd(0.5, 1.4), 0], life: 1.2, from: 0.05, to: 0.12 });
    });
    const olive = new Kit().add(ball(1.1, 20), '#8fae35', { s: [1.15, 1, 1] }).add(ball(0.32, 12), '#e4402d', { p: [1.12, 0.1, 0] }).add(cyl(0.07, 0.07, 5.4, 8), '#d9a566', { r: [0, 0, 1.1] }).build();
    this.cross(olive, { sec: 11, z: -13.5, from: -20, to: 20, y: 0.3 });
    const slice = new Kit().add(cyl(1.7, 1.7, 0.24, 28), '#ff8a1f').add(cyl(1.5, 1.5, 0.26, 28), '#ffe3b8').add(cyl(1.36, 1.36, 0.28, 28), '#ffa53a').build();
    this.cross(slice, { sec: 11, z: -16, from: 20, to: -20, y: 0.2 });
  }

  acquaalta(): void {
    this.sound('sirena');
    void this.fx.run(13000, (k) => {
      this.ocean.level = Math.min(1, Math.sin(k * PI) * 2.4) * 1.15;
    }).then(() => (this.ocean.level = 0));
    // Le passerelle, naturalmente.
    for (let i = 0; i < 3; i++) {
      const g = new Kit().add(box(3.4, 0.12, 0.9), '#b98a56', { p: [0, 0.5, 0] });
      for (const x of [-1.4, 1.4]) g.pair(() => cyl(0.04, 0.04, 0.7, 8), '#8f99a5', { p: [x, 0.15, 0.36] });
      if (i === 1) g.add(pill(0.2, 0.55), '#2f6fe0', { p: [0, 1.25, 0] }).add(ball(0.2), '#f2b98c', { p: [0, 1.78, 0] }).add(cone(0.8, 0.4, 12), '#ef3e2c', { p: [0.1, 2.3, 0] }).add(cyl(0.02, 0.02, 0.9, 6), '#26232b', { p: [0.2, 1.9, 0] }).pair(() => cyl(0.13, 0.13, 0.5, 10), '#ffc82e', { p: [0, 0.75, 0.13] });
      this.cross(g.build(), { sec: 12.5, z: -13.2 - (i % 2), from: -26 + i * 6, to: 10 + i * 6, y: 0.05 });
    }
  }

  disco(): void {
    this.sound('disco');
    const globe = new THREE.Group();
    const tiles = new Kit();
    for (let i = 0; i < 12; i++) {
      for (let j = 1; j < 9; j++) {
        const a = (i / 12) * PI * 2 + (j % 2) * 0.26;
        const b = (j / 9) * PI;
        tiles.light(box(0.4, 0.4, 0.06, 0.02), pick(['#ffffff', '#cfe8ff', '#ffd0ea', '#fff3b0', '#9fb4d8']), { p: [Math.sin(b) * Math.cos(a) * 1.3, Math.cos(b) * 1.3, Math.sin(b) * Math.sin(a) * 1.3], r: [0, HALF - a, 0] });
      }
    }
    globe.add(tiles.add(ball(1.26, 20), '#8793ad').build(), new Kit().add(cyl(0.03, 0.03, 14, 6), '#e9edf2', { p: [0, 8, 0] }).build());
    const t0 = this.age;
    this.add(globe, (t) => {
      const k = (this.age - t0) / 15;
      const on = Math.min(1, Math.sin(Math.min(1, k) * PI) * 5);
      globe.position.set(0, 14 - on * 7.5, -1.5);
      globe.rotation.y = t * 1.4;
      this.ocean.u.uParty.value = on;
      this.dance = on;
      if (Math.random() < 0.3) this.fx.spark(new THREE.Vector3(rnd(-10, 10), rnd(1, 6), rnd(-10, 8)), pick(['#ff5ad1', '#4df3ff', '#ffe14f', '#9dff8a']), { life: 0.6, from: 0.09, to: 0 });
      if (k < 1) return true;
      this.ocean.u.uParty.value = 0;
      this.dance = 0;
      return false;
    });
  }

  cocco(): void {
    this.sound('cocco');
    const k = new Kit().add(hull(3, 1.1, 0.5), '#1fb5a8').add(hull(3.03, 1.13, 0.1), '#ffffff', { p: [0, 0.34, 0] });
    for (let i = 0; i < 9; i++) k.add(ball(0.24, 12), i % 3 ? '#7b4a2b' : '#fffaf0', { p: [-0.95 + (i % 3) * 0.42, 0.68 + Math.floor(i / 6) * 0.3, ((i % 2) - 0.5) * 0.5] });
    k.add(pill(0.22, 0.6), '#ffffff', { p: [0.75, 0.95, 0] }).add(ball(0.22), '#c98a5e', { p: [0.75, 1.6, 0] }).add(cyl(0.42, 0.42, 0.05, 18), '#f3d37a', { p: [0.75, 1.75, 0] }).add(cyl(0.22, 0.24, 0.18, 14), '#f3d37a', { p: [0.75, 1.84, 0] });
    const g = k.build();
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({
      depthTest: false,
      map: canvasTexture(640, 200, (c) => {
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.roundRect(8, 8, 624, 146, 60);
        c.moveTo(280, 150);
        c.lineTo(300, 196);
        c.lineTo(340, 150);
        c.fill();
        c.fillStyle = '#ef3e2c';
        c.textAlign = 'center';
        c.font = '68px Shrikhand';
        c.fillText('Cocco bello, cocco!', 320, 104, 580);
      }),
    }));
    sign.scale.set(6.4, 2, 1);
    sign.position.set(0.5, 3.4, 0);
    g.add(sign);
    this.cross(g, { z: -13, from: 22, to: -22, sec: 15 });
  }

  papera(): void {
    this.sound('quack');
    const m = new ShipModel('motovedetta', 'paperelle');
    m.root.scale.setScalar(7);
    const t0 = this.age;
    this.add(m.root, (t, dt) => {
      const k = (this.age - t0) / 17;
      m.root.position.set(THREE.MathUtils.lerp(-34, 34, k), 0, -22);
      m.update(t, dt, -0.05, null, 0.8);
      if (Math.random() < 0.25) this.fx.puff(new THREE.Vector3(m.root.position.x - 5, 0.2, -20), '#ffffff', { v: [rnd(-1, 0), rnd(0.5, 1.5), rnd(-0.5, 0.5)], g: 3, life: 1, from: 0.3, to: 0.05 });
      return k < 1;
    });
  }

  ufo(): void {
    this.sound('ufo');
    const g = new THREE.Group();
    const craft = new ShipModel('incrociatore', 'galattica');
    craft.root.scale.setScalar(1.9);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2.1, 7, 24, 1, true).translate(0, -3.5, 0), new THREE.MeshBasicMaterial({ color: '#b8ff9e', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    const cow = new Kit().add(ball(0.42, 16), '#ffffff', { s: [1.5, 0.95, 0.9] }).add(ball(0.24, 10), '#26232b', { p: [-0.2, 0.2, 0.18], s: [1, 0.7, 0.7] }).add(ball(0.2, 10), '#26232b', { p: [0.25, 0.1, -0.24] })
      .add(ball(0.26, 14), '#ffffff', { p: [0.72, 0.24, 0] }).add(ball(0.17, 12), '#ffb3c4', { p: [0.92, 0.17, 0], s: [0.8, 0.8, 1.1] }).pair(() => ball(0.04, 8), '#17151c', { p: [0.88, 0.36, 0.13] });
    for (const x of [-0.36, 0.36]) cow.pair(() => cyl(0.07, 0.07, 0.5, 8), '#ffffff', { p: [x, -0.45, 0.2] });
    const moo = cow.build();
    g.add(craft.root, beam, moo);
    const t0 = this.age;
    this.add(g, (t, dt) => {
      const k = (this.age - t0) / 10;
      const inOut = k < 0.2 ? ease.out(k / 0.2) - 1 : k > 0.82 ? ease.in((k - 0.82) / 0.18) : 0;
      g.position.set(inOut * 30, 7.2 + Math.abs(inOut) * 8 + Math.sin(t * 2) * 0.2, -13);
      craft.update(t, dt, 0, null, 2);
      const pull = THREE.MathUtils.clamp((k - 0.25) / 0.5, 0, 1);
      beam.visible = pull > 0 && pull < 1;
      moo.visible = k > 0.18 && pull < 1;
      moo.position.set(Math.sin(t * 3) * 0.3, -6.8 + pull * 6.6, 0);
      moo.rotation.set(t * 1.3 * pull, t * 2 * pull, 0);
      moo.scale.setScalar(1 - pull * 0.55);
      return k < 1;
    });
  }

  /** Occhiali giganti dell'ottico, dopo troppi tiri a vuoto. */
  glasses(at: THREE.Vector3): void {
    const k = new Kit().pairX(() => ring(1.5, 0.2), '#17151c', [1.85, 0, 0]).add(ring(0.42, 0.14, PI), '#17151c', { p: [0, 0.2, 0] });
    k.pairX(() => box(0.18, 0.18, 2.6, 0.06), '#17151c', [3.3, 0.5, -1.2]);
    const g = k.build();
    const lens = new THREE.Mesh(new THREE.CircleGeometry(1.45, 28), new THREE.MeshBasicMaterial({ color: '#bfefff', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    lens.position.x = 1.85;
    const lens2 = lens.clone();
    lens2.position.x = -1.85;
    g.add(lens, lens2);
    const t0 = this.age;
    let wet = false;
    this.add(g, () => {
      const s = this.age - t0;
      const y = s < 0.8 ? 12 - 11.6 * ease.in(s / 0.8) : 0.4 - Math.max(0, s - 2.6) * 2.2 + Math.sin(s * 3) * 0.12;
      g.position.set(at.x, y, at.z);
      g.rotation.set(-0.7, Math.sin(s * 2) * 0.12, 0);
      if (s > 0.8 && !wet) {
        wet = true;
        this.fx.splash(at.clone(), 1.7);
        this.sound('splash');
      }
      return s < 4.2;
    });
  }

  /** La nuvola che segue il ragioniere più sfortunato d'Italia. */
  private rain: THREE.Group | null = null;
  setRain(at: THREE.Vector3 | null): void {
    if (this.rain) {
      dispose(this.rain);
      this.rain = null;
    }
    if (!at) return;
    const k = new Kit();
    for (let i = 0; i < 6; i++) k.add(ball(rnd(0.55, 0.95), 14), '#8d96a8', { p: [(i - 2.5) * 0.7, rnd(-0.1, 0.3), rnd(-0.3, 0.3)], s: [1.1, 0.8, 1] });
    const g = k.build(false);
    const mat = (g.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    mat.transparent = true;
    mat.opacity = 0.85;
    g.scale.setScalar(0.55);
    this.rain = g;
    this.group.add(g);
    this.actors.add((t) => {
      if (this.rain !== g) return false;
      g.position.set(at.x + Math.sin(t * 0.4) * 4, 2.6, at.z - 3.4 + Math.sin(t * 0.27) * 1.6);
      for (let i = 0; i < 2; i++) this.fx.puff(new THREE.Vector3(g.position.x + rnd(-1.1, 1.1), 2.4, g.position.z + rnd(-0.35, 0.35)), '#cfeeff', { v: [0, -4, 0], g: 6, life: 1, from: 0.045, to: 0.045, sink: true });
      return true;
    });
  }

  sleigh(): void {
    const k = new Kit().add(hull(1.8, 0.8, 0.5, { sheer: 0.5 }), '#d9262f').add(hull(1.82, 0.83, 0.08, { sheer: 0.5 }), '#ffc82e', { p: [0, 0.38, 0] });
    k.add(ball(0.34), '#d9262f', { p: [0, 0.75, 0] }).add(ball(0.2), '#f2b98c', { p: [0.06, 1.2, 0] }).add(ball(0.18), '#ffffff', { p: [0.14, 1.06, 0], s: [0.8, 1, 1.1] }).add(cone(0.2, 0.42, 12), '#d9262f', { p: [0, 1.46, 0], r: [0, 0, 0.3] }).add(ball(0.4), '#b98a56', { p: [-0.6, 0.72, 0] });
    for (let i = 0; i < 4; i++) {
      const x = 2.1 + i * 1.15;
      k.add(ball(0.26, 12), '#9a6236', { p: [x, 0.5, 0], s: [1.5, 0.8, 0.75] }).add(ball(0.16, 10), '#9a6236', { p: [x + 0.42, 0.82, 0] }).add(ball(0.055, 8), i === 3 ? '#ff2b2b' : '#26232b', { p: [x + 0.58, 0.82, 0] });
      k.pair(() => cyl(0.02, 0.02, 0.34, 6), '#d9a566', { p: [x + 0.36, 1.04, 0.1], r: [0.5, 0, 0] });
      for (const lx of [-0.24, 0.24]) k.pair(() => cyl(0.04, 0.03, 0.4, 6), '#7a4a26', { p: [x + lx, 0.2, 0.1], r: [0, 0, lx * 2] });
    }
    const g = k.build();
    g.scale.setScalar(1.5);
    const t0 = this.age;
    this.sound('campanelle');
    this.add(g, (t) => {
      const k2 = (this.age - t0) / 13;
      g.position.set(-38 + k2 * 76, 10 + Math.sin(k2 * PI) * 5, -30);
      g.rotation.z = Math.cos(k2 * PI) * 0.22 + Math.sin(t * 6) * 0.02;
      this.fx.spark(g.position.clone().add(new THREE.Vector3(-1.4, 0.5, 0)), pick(['#ffe9a8', '#ffffff', '#ffc82e']), { v: [rnd(-1, 0), rnd(-1, 0.4), 0], life: 1.2, from: 0.12, to: 0 });
      return k2 < 1;
    });
  }

  update(t: number, dt: number): void {
    this.age += dt;
    for (const a of [...this.actors]) if (!a(t, dt)) this.actors.delete(a);
    if (this.age > this.nextGuest) {
      this.nextGuest = this.age + rnd(16, 32);
      this.guest();
    }
    if (this.snow) {
      for (let i = 0; i < 2; i++) this.fx.spark(new THREE.Vector3(rnd(-16, 16), rnd(7, 10), rnd(-20, 11)), '#ffffff', { v: [rnd(-0.4, 0.4), rnd(-1.7, -1), rnd(-0.2, 0.2)], life: 7, from: rnd(0.022, 0.05), to: 0.03, sink: true });
    }
  }
}
