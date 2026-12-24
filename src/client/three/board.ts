import * as THREE from 'three';
import type { Held, Kind, PlayerView, Ship, Side } from '../../shared/types';
import { CELLS, SIZE, emptySea, isSunk, shipCells } from '../../shared/rules';
import { FLAGS, drawFlag } from '../flags';
import { Kit, ball, canvasTexture, cyl, dispose, ease, wave } from './kit';
import { ShipModel } from './ships';
import { rnd, type Fx } from './fx';
import type { Ocean } from './ocean';

/** Boa con fascia e pomello; la tinta arriva dall'istanza. */
const buoyGeo = (new Kit().add(ball(0.13, 20), '#ffffff').add(cyl(0.135, 0.135, 0.04, 20), '#c9d3da').add(cyl(0.04, 0.055, 0.06, 12), '#8d99a3', { p: [0, 0.14, 0] })
  .build().children[0] as THREE.Mesh).geometry;
const ropeGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 5).rotateX(Math.PI / 2);
const ropeMat = new THREE.MeshStandardMaterial({ color: '#f1dfb4', roughness: 0.9 });
const pegGeo = new THREE.CapsuleGeometry(0.085, 0.16, 5, 12);
const d = new THREE.Object3D();
const v = new THREE.Vector3();

/** Il tratto di mare di un giocatore: corda di boe, coordinate, bandiera, navi e segni dei colpi. */
export class Board {
  readonly group = new THREE.Group();
  readonly ships = new Map<Kind, ShipModel>();
  /** Le navi così come il server le ha comunicate. */
  placed: Ship[] = [];
  shots: string;
  /** Dal centro al bordo del mare. */
  readonly half: number;
  playerId = '';
  nick = '';
  out = false;
  /** Durante lo schieramento si vede solo il proprio mare. */
  shown = true;
  /** Posizione verso cui il mare sta scorrendo. */
  goal = 0;
  highlight = 0;
  wantHighlight = 0;
  private readonly buoys: THREE.InstancedMesh;
  private readonly rope: THREE.InstancedMesh;
  private readonly pegs: THREE.InstancedMesh;
  /** Boe per lato: un multiplo di tre, così agli angoli c'è sempre quella grande. */
  private readonly perSide: number;
  private readonly spots: [number, number][] = [];
  private readonly flag: THREE.Mesh;
  private readonly labels = new THREE.Group();
  private smoke = 0;
  /** Papere esca visibili: la propria, e quelle scoperte. */
  private readonly ducks = new Map<number, ShipModel>();
  /** Chi trattiene il giocatore che salterà il turno: un disco volante o una papera soddisfatta. */
  private keeper: { why: Held; model: ShipModel; beam: THREE.Mesh | null; k: number; leaving: boolean } | null = null;

  constructor(
    readonly index: number, public x: number, public z: number, readonly mine: boolean, flag: number, readonly side: Side,
    private readonly ocean: Ocean, private readonly fx: Fx,
  ) {
    this.goal = x;
    this.group.position.set(x, 0, z);
    this.shots = emptySea(side);
    this.half = side / 2;
    this.perSide = side === SIZE ? 9 : 6;
    const e = this.half + 0.22;
    for (let i = 0; i < 4 * this.perSide; i++) {
      const edge = Math.floor(i / this.perSide);
      const s = -e + ((i % this.perSide) / this.perSide) * 2 * e;
      this.spots.push(edge === 0 ? [s, -e] : edge === 1 ? [e, s] : edge === 2 ? [-s, e] : [-e, -s]);
    }
    this.buoys = new THREE.InstancedMesh(buoyGeo, new THREE.MeshStandardMaterial({ roughness: 0.35, vertexColors: true }), this.spots.length);
    this.rope = new THREE.InstancedMesh(ropeGeo, ropeMat, this.spots.length);
    this.rope.userData.shared = true;
    this.rope.frustumCulled = false;
    this.buoys.userData.shared = true;
    this.buoys.castShadow = true;
    const a = new THREE.Color(FLAGS[flag].color);
    const b = new THREE.Color('#ffffff');
    this.spots.forEach((_, i) => this.buoys.setColorAt(i, i % 3 === 0 ? a : b));
    this.buoys.frustumCulled = false;

    this.pegs = new THREE.InstancedMesh(pegGeo, new THREE.MeshStandardMaterial({ roughness: 0.35 }), CELLS);
    this.pegs.userData.shared = true;
    this.pegs.castShadow = true;
    this.pegs.frustumCulled = false;
    for (let i = 0; i < CELLS; i++) this.pegs.setColorAt(i, b);

    this.addLabels();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 10), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    pole.position.set(-this.half - 0.75, 0.9, -this.half - 0.4);
    pole.castShadow = true;
    const tex = canvasTexture(192, 128, (c) => drawFlag(c, flag, 192, 128));
    this.flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 0.9, 10, 3).translate(-0.675, -0.45, 0),
      new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }),
    );
    this.flag.position.set(-this.half - 0.75, 2.02, -this.half - 0.4);
    this.flag.castShadow = true;
    this.group.add(this.buoys, this.pegs, this.labels, pole, this.flag, this.rope);
  }

  private addLabels(): void {
    const strip = (text: string[], vertical: boolean) =>
      canvasTexture(vertical ? 96 : this.side * 96, vertical ? this.side * 96 : 96, (c) => {
        c.font = '800 62px "Gabarito Variable"';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = 12;
        c.lineJoin = 'round';
        c.strokeStyle = 'rgba(8,48,76,.55)';
        c.fillStyle = '#ffffff';
        text.forEach((s, i) => {
          const [px, py] = vertical ? [48, 48 + i * 96] : [48 + i * 96, 50];
          c.strokeText(s, px, py);
          c.fillText(s, px, py);
        });
      });
    const add = (tex: THREE.Texture, w: number, h: number, x: number, z: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      );
      m.position.set(x, 0.2, z);
      this.labels.add(m);
    };
    const { side, half } = this;
    add(strip([...'ABCDEFGHIJ'].slice(0, side), false), side, 1, 0, -half - 0.78);
    add(strip(Array.from({ length: side }, (_, i) => String(i + 1)), true), 1, side, -half - 0.78, 0);
  }

  moveTo(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.group.position.set(x, 0, z);
  }

  /** Nasconde il mare, oppure lo fa affiorare. */
  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.group.visible = on;
    if (on) void this.fx.run(900, (k) => this.group.scale.setScalar(ease.back(k)));
  }

  /** La bandiera scatta per dare il via al colpo. Restituisce la cima dell'asta. */
  salute(): THREE.Vector3 {
    void this.fx.run(420, (k) => this.flag.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.45));
    return new THREE.Vector3(this.x - this.half - 0.75, 2.2 + this.ocean.level, this.z - this.half - 0.4);
  }

  /** Centro di una casella in coordinate del mondo. */
  cell(x: number, y: number, up = 0): THREE.Vector3 {
    return this.around(x + 0.5 - this.half, y + 0.5 - this.half, up);
  }

  /** Un punto a una certa distanza dal centro del mare, a pelo d'acqua. */
  around(dx = 0, dz = 0, up = 0): THREE.Vector3 {
    const wx = this.x + dx;
    const wz = this.z + dz;
    return new THREE.Vector3(wx, this.ocean.height(wx, wz) + up, wz);
  }

  /** Casella sotto un punto dell'acqua, o null se è fuori. */
  at(p: THREE.Vector3): [number, number] | null {
    const x = Math.floor(p.x - this.x + this.half);
    const y = Math.floor(p.z - this.z + this.half);
    return x >= 0 && y >= 0 && x < this.side && y < this.side ? [x, y] : null;
  }

  shipAt(x: number, y: number): ShipModel | undefined {
    const s = this.placed.find((q) => shipCells(q).includes(y * SIZE + x));
    return s && this.ships.get(s.kind);
  }

  setShots(shots: string): void {
    this.shots = shots;
    this.ocean.setCells(this.index, shots);
    const c = new THREE.Color();
    for (let i = 0; i < CELLS; i++) this.pegs.setColorAt(i, c.set(shots[i] === 'o' ? '#ffffff' : '#ff3b25'));
    this.pegs.instanceColor!.needsUpdate = true;
  }

  /** Appoggia il modello sulle caselle della nave. */
  seat(m: ShipModel, s: Ship): void {
    m.putOn(s.x - this.half, s.y - this.half, s.vertical);
  }

  putShip(s: Ship): ShipModel {
    const old = this.ships.get(s.kind);
    if (old && old.style === s.style) {
      this.seat(old, s);
      return old;
    }
    if (old) dispose(old.root);
    const m = new ShipModel(s.kind, s.style);
    this.seat(m, s);
    this.group.add(m.root);
    this.ships.set(s.kind, m);
    return m;
  }

  /** Allinea il tratto di mare allo stato ricevuto dal server. */
  sync(p: PlayerView, santa: boolean): void {
    this.playerId = p.id;
    this.nick = p.nick;
    this.out = p.out;
    if (this.shots !== p.shots) this.setShots(p.shots);
    const known = new Set(this.placed.map((s) => s.kind));
    this.placed = p.ships;
    for (const s of p.ships) {
      const m = this.putShip(s);
      m.santa(santa);
      if (isSunk(s, p.shots) && !m.eyes.dead) this.wreck(m, false);
      else if (!this.mine && !known.has(s.kind)) {
        // A fine partita le navi avversarie superstiti riemergono.
        void this.fx.run(900, (k) => (m.pose.lift = -1.6 * (1 - ease.back(k))));
      }
    }
    for (const [kind, m] of this.ships) {
      if (!p.ships.some((s) => s.kind === kind)) {
        dispose(m.root);
        this.ships.delete(kind);
      }
    }
    const ducks = [...p.shots].flatMap((c, i) => (c === 'q' ? [i] : []));
    if (p.decoy !== null) ducks.push(p.decoy);
    for (const [at, m] of this.ducks) {
      if (ducks.includes(at)) continue;
      dispose(m.root);
      this.ducks.delete(at);
    }
    for (const at of ducks) this.duck(at);
    this.hold(p.held);
  }

  /** La papera esca in una casella. Il salvagente la distingue dalle navi vere. */
  duck(at: number): ShipModel {
    const had = this.ducks.get(at);
    if (had) return had;
    const m = new ShipModel('motovedetta', 'paperelle');
    m.root.scale.setScalar(0.46);
    m.root.position.set((at % SIZE) + 0.5 - this.half, 0, Math.floor(at / SIZE) + 0.5 - this.half);
    const belt = new Kit();
    for (let i = 0; i < 8; i++) belt.add(ball(0.24, 12), i % 2 ? '#ffffff' : '#ef3e2c', { p: [Math.cos((i / 8) * Math.PI * 2) * 0.92, 0.02, Math.sin((i / 8) * Math.PI * 2) * 0.78], s: [1.35, 0.8, 1.35] });
    m.body.add(belt.build());
    this.group.add(m.root);
    this.ducks.set(at, m);
    void this.fx.run(700, (k) => (m.pose.lift = 2.2 * (1 - ease.elastic(k))));
    return m;
  }

  hold(why: Held | null): void {
    if (this.keeper?.why === why && !this.keeper.leaving) return;
    if (this.keeper) this.keeper.leaving = true;
    if (!why || this.keeper) return;
    const model = why === 'raggio' ? new ShipModel('incrociatore', 'galattica', false) : new ShipModel('motovedetta', 'paperelle');
    model.root.scale.setScalar(why === 'raggio' ? 0.8 : 0.9);
    let beam: THREE.Mesh | null = null;
    if (why === 'raggio') {
      beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.95, 1.7, 24, 1, true).translate(0, -0.85, 0),
        new THREE.MeshBasicMaterial({ color: '#b8ff9e', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
      );
      this.group.add(beam);
    }
    this.group.add(model.root);
    this.keeper = { why, model, beam, k: 0, leaving: false };
  }

  private updateKeeper(t: number, dt: number, look: THREE.Vector3 | null): void {
    const q = this.keeper;
    if (!q) return;
    q.k = THREE.MathUtils.clamp(q.k + (q.leaving ? -dt : dt) * 1.4, 0, 1);
    const { root } = q.model;
    const near = ease.out(q.k);
    // Sul pennone della bandiera: fuori dalla griglia, così non copre nessuna casella.
    if (q.why === 'raggio') {
      root.position.set(-this.half - 1.2 + (1 - near) * 5, 1.75 + (1 - near) * 9 + Math.sin(t * 2) * 0.1 + this.ocean.level, 0.3 - this.half);
      q.beam!.position.copy(root.position);
      q.beam!.scale.setScalar(Math.max(0.01, near * near));
    } else root.position.set(-this.half - 1.5, this.ocean.level - (1 - near) * 2.2 + Math.abs(Math.sin(t * 5)) * 0.18, 0.9 - this.half);
    root.rotation.y = q.why === 'raggio' ? 0 : -0.9 + Math.sin(t * 5) * 0.2;
    q.model.update(t, dt, 0, look, 1);
    if (q.leaving && q.k === 0) {
      dispose(root);
      if (q.beam) dispose(q.beam);
      this.keeper = null;
    }
  }

  wreck(m: ShipModel, animate: boolean): Promise<void> {
    const side = m.seed > 50 ? 1 : -1;
    const from = { ...m.pose };
    m.eyes.dead = true;
    const apply = (k: number) => {
      m.pose.roll = THREE.MathUtils.lerp(from.roll, 0.5 * side, k);
      m.pose.pitch = THREE.MathUtils.lerp(from.pitch, 0.1 * side, k);
      m.pose.lift = THREE.MathUtils.lerp(from.lift, -0.26 - m.hover, k);
      m.darken(1 - 0.42 * k);
    };
    if (!animate) {
      apply(1);
      return Promise.resolve();
    }
    return this.fx.run(1100, (k) => apply(ease.inOut(k)));
  }

  clear(): void {
    for (const m of this.ships.values()) dispose(m.root);
    this.ships.clear();
    for (const m of this.ducks.values()) dispose(m.root);
    this.ducks.clear();
    this.hold(null);
    this.placed = [];
    this.setShots(emptySea(this.side));
  }

  update(t: number, dt: number, look: THREE.Vector3 | null, sway: number, dance: number): void {
    if (Math.abs(this.goal - this.x) > 0.01) this.moveTo(this.x + (this.goal - this.x) * Math.min(1, dt * 9), this.z);
    this.highlight += (this.wantHighlight - this.highlight) * Math.min(1, dt * 5);
    this.ocean.setBoard(this.index, this.x, this.z, this.shown ? 1 : 0, this.highlight);
    if (!this.shown) return;
    this.spots.forEach(([bx, bz], i) => {
      d.position.set(bx, this.ocean.height(this.x + bx, this.z + bz) + 0.03, bz);
      d.scale.setScalar(i % this.perSide === 0 ? 1.75 : i % 3 === 0 ? 1.15 : 0.62);
      d.updateMatrix();
      this.buoys.setMatrixAt(i, d.matrix);
    });
    this.buoys.instanceMatrix.needsUpdate = true;
    // Corda tesa da una boa alla successiva.
    d.scale.setScalar(1);
    this.spots.forEach(([ax, az], i) => {
      const [bx, bz] = this.spots[(i + 1) % this.spots.length];
      const ay = this.ocean.height(this.x + ax, this.z + az) + 0.05;
      const by = this.ocean.height(this.x + bx, this.z + bz) + 0.05;
      d.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      d.lookAt(v.set(bx, by, bz));
      d.scale.z = Math.hypot(bx - ax, by - ay, bz - az);
      d.updateMatrix();
      this.rope.setMatrixAt(i, d.matrix);
      d.rotation.set(0, 0, 0);
    });
    d.scale.setScalar(1);
    this.rope.instanceMatrix.needsUpdate = true;
    this.labels.position.y = this.ocean.level;
    this.flag.parent!.children[3].position.y = 0.9 + this.ocean.level;
    this.flag.position.y = 2.02 + this.ocean.level;
    wave(this.flag, t, 0.12);

    this.smoke -= dt;
    const puff = this.smoke <= 0;
    if (puff) this.smoke = 0.13;
    for (let i = 0; i < CELLS; i++) {
      const c = this.shots[i];
      const cx = (i % SIZE) + 0.5 - this.half;
      const cz = Math.floor(i / SIZE) + 0.5 - this.half;
      const show = c === 'o' || (c === 'x' && !this.mine);
      d.position.set(cx, this.ocean.height(this.x + cx, this.z + cz) + 0.1, cz);
      d.rotation.set(Math.sin(t * 1.4 + i) * 0.16, 0, Math.cos(t * 1.2 + i * 2) * 0.16);
      d.scale.setScalar(show ? 1 : 0);
      d.updateMatrix();
      this.pegs.setMatrixAt(i, d.matrix);
      if (!puff) continue;
      if (c === 'x' && Math.random() < 0.75) {
        v.set(this.x + cx + rnd(-0.16, 0.16), this.ocean.height(this.x + cx, this.z + cz) + (this.mine ? 0.5 : 0.2), this.z + cz + rnd(-0.16, 0.16));
        this.fx.spark(v, Math.random() < 0.5 ? '#ffb02e' : '#ff5a1f', { v: [0, rnd(0.7, 1.5), 0], life: rnd(0.3, 0.55), from: rnd(0.12, 0.2), to: 0 });
        if (Math.random() < 0.55) this.fx.puff(v, '#6b6675', { v: [rnd(0, 0.35), rnd(0.9, 1.5), 0], life: rnd(0.8, 1.4), from: 0.1, to: 0.24 * Math.random() });
      } else if (c === '#' && Math.random() < 0.1) {
        v.set(this.x + cx + rnd(-0.3, 0.3), this.ocean.height(this.x + cx, this.z + cz), this.z + cz + rnd(-0.3, 0.3));
        this.fx.puff(v, '#e8fbff', { v: [0, rnd(0.2, 0.5), 0], life: 0.7, from: 0.04, to: 0.1 });
      }
    }
    d.rotation.set(0, 0, 0);
    this.pegs.instanceMatrix.needsUpdate = true;

    this.updateKeeper(t, dt, look);
    for (const m of this.ducks.values()) {
      const p = m.root.position;
      p.y = this.ocean.height(this.x + p.x, this.z + p.z);
      m.update(t, dt, 0, look, sway);
    }

    for (const m of this.ships.values()) {
      const p = m.root.position;
      const water = this.ocean.height(this.x + p.x, this.z + p.z);
      if (dance && !m.eyes.dead) {
        const beat = Math.abs(Math.sin(t * 6.6 + m.seed));
        m.pose.squash = 1 + (beat - 0.5) * 0.24 * dance;
        m.pose.yaw = Math.sin(t * 3.3 + m.seed) * 0.16 * dance;
        m.pose.lift = beat * 0.22 * dance;
      }
      m.update(t, dt, water, look, sway);
    }
  }
}
