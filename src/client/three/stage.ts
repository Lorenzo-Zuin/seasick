import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Echo, GameEvent, Kind, PlayerView, RoomView, Ship, Side, StyleId } from '../../shared/types';
import { SIZE, cellName, fits, overlaps, randomFleet, shipCells, sizeOf } from '../../shared/rules';
import { chainCells, sonarCells, tideFits, untouched } from '../../shared/moves';
import { Ambient } from './ambient';
import { Board } from './board';
import { Fx, pick, rnd, type Shell } from './fx';
import { canvasTexture, dispose, ease, setDetail } from './kit';
import { Ocean } from './ocean';
import { ShipModel } from './ships';
import { Sky, hourNow, type Hour } from './sky';

/** In partita l'inquadratura è una sola ('battle') e non cambia da un turno all'altro. */
export type ViewName = 'home' | 'place' | 'battle' | 'focus' | 'end';

/** Spazio tra due mari affiancati. */
const GAP = 2.8;
type Shot = Extract<GameEvent, { t: 'shot' }>;
type Move = Extract<GameEvent, { t: 'move' }>;

export interface Pads {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface StageEvents {
  /** Il puntatore è su una casella di un mare avversario (o l'ha lasciata). */
  hover(cell: [number, number] | null, board: number): void;
  /** Casella scelta. confirmed = clic del mouse, false = primo tocco su schermo. */
  aim(cell: [number, number], board: number, confirmed: boolean): void;
  fleet(ships: Ship[], picked: Kind): void;
  /** Con l'acqua alta: la nave spostata, ancora da confermare. */
  shifted(ship: Ship): void;
  denied(): void;
  egg(id: string): void;
  tickle(count: number): void;
  sound(id: string, power?: number): void;
}

/** Caselle con un proiettile speciale: solo scena, il risultato del tiro non cambia. */
export const SPECIAL_CELLS: Record<string, { shell: Shell; egg: string }> = {
  C4: { shell: 'c4', egg: 'c4' },
  F1: { shell: 'gomma', egg: 'f1' },
  A4: { shell: 'aeroplanino', egg: 'a4' },
  E4: { shell: 'pedone', egg: 'e4' },
  B2: { shell: 'bombardiere', egg: 'b2' },
};

const HOME_FLEET: [Kind, StyleId, number, number, number][] = [
  ['ammiraglia', 'pirati', 0.5, 0.7, 0.5],
  ['motovedetta', 'paperelle', -3.6, 2.7, 0.35],
  ['motovedetta', 'serenissima', 3.5, 3.9, 0.75],
  ['incrociatore', 'galattica', 4.4, -3.0, 0.25],
  ['ammiraglia', 'buffet', -4.2, -2.2, 0.3],
  ['incrociatore', 'paperelle', 5.3, 0.9, 0.6],
  ['corazzata', 'marina', 0.3, -5.6, 0.2],
  ['corazzata', 'serenissima', 6.6, -8.2, 0.3],
  ['corazzata', 'galattica', 10.2, -4.2, 0.1],
  ['sottomarino', 'marina', -0.9, 5.1, 0.55],
];

const up = new THREE.Vector3(0, 1, 0);
const water = new THREE.Plane(up, 0);

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 420);
  readonly ocean = new Ocean();
  readonly sky = new Sky();
  readonly fx = new Fx(this.ocean);
  readonly ambient: Ambient;
  boards: Board[] = [];
  /** Indice della griglia su cui si può sparare adesso, -1 se non tocca a noi. */
  aimBoard = -1;
  placing = false;
  /** Acqua alta: si sposta una nave intera a partita in corso. */
  private shifting: Ship[] | null = null;
  santa = false;
  private pads: Pads = { top: 0, right: 0, bottom: 0, left: 0 };
  private parade: ShipModel[] = [];
  private viewName: ViewName = 'home';
  private viewBoard = 0;
  private readonly rig = { t: new THREE.Vector3(0, 1.2, 0), d: 20, pitch: 0.3, yaw: 0, ox: 0, oy: 0, fov: 36 };
  private readonly goal = { t: new THREE.Vector3(0, 1.2, 0), d: 20, pitch: 0.3, yaw: 0, ox: 0, oy: 0, fov: 36 };
  private orbit: { yaw: number; pitch: number; zoom: number; at: THREE.Vector3 | null } = { yaw: 0, pitch: 0, zoom: 1, at: null };
  private viewKey = '';
  /** L'avversario mostrato sullo schermo alto. */
  private slot = 1;
  private mode = 2;
  private side: Side = SIZE;
  private readonly pointer = new THREE.Vector2(0, 0);
  private readonly look = new THREE.Vector3(0, 2, 10);
  private lookLock: THREE.Vector3 | null = null;
  private readonly ray = new THREE.Raycaster();
  private down: { x: number; y: number; at: number; orbit: boolean; turn: boolean; touch: boolean } | null = null;
  private drag: { ship: Ship; model: ShipModel; before: Ship; grab: number; moved: boolean } | null = null;
  private time = 0;
  private slow = 0;
  private frames = 0;
  private tickles = 0;
  private hoverCell: { cell: [number, number]; board: number } | null = null;
  private party: { win: boolean; until: number; next: number } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly on: StageEvents) {
    if (matchMedia('(pointer: coarse)').matches) setDetail(0.6);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    this.ambient = new Ambient(this.ocean, this.fx, (id) => this.on.sound(id));
    this.scene.add(this.sky.group, this.ocean.mesh, this.fx.group, this.ambient.group);
    this.ambient.clickables.push({
      obj: this.sky.sun, egg: '',
      hit: () => this.pokeSun(),
    });
    this.setHour(hourNow());
    this.bind();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop((ms) => this.frame(ms));
  }

  setHour(h: Hour): void {
    this.ocean.look(this.sky.set(h));
  }

  private sunPokes = 0;
  private pokeSun(): void {
    this.sunPokes++;
    this.on.sound('pop');
    if (this.sunPokes === 5) {
      this.sky.putGlasses(true);
      this.on.egg('sole');
    } else if (this.sunPokes > 5) {
      // Con gli occhiali addosso, ogni clic fa scorrere le ore.
      const order: Hour[] = ['alba', 'giorno', 'tramonto', 'notte'];
      this.setHour(order[(order.indexOf(this.sky.hour) + 1) % 4]);
    }
  }

  // --- scena -----------------------------------------------------------------

  home(): void {
    this.clearBoards();
    this.party = null;
    this.ambient.setRain(null);
    this.placing = false;
    this.aimBoard = -1;
    if (!this.parade.length) {
      for (const [kind, style, x, z, yaw] of HOME_FLEET) {
        const m = new ShipModel(kind, style);
        m.root.position.set(x, 0, z);
        m.root.rotation.y = -yaw;
        m.santa(this.santa);
        this.scene.add(m.root);
        this.parade.push(m);
      }
    }
    this.view('home');
  }

  private clearBoards(from = 0): void {
    for (const b of this.boards.slice(from)) {
      b.clear();
      this.ocean.setBoard(b.index, 0, 0, 0, 0);
      dispose(b.group);
    }
    this.boards = this.boards.slice(0, from);
  }

  get mine(): Board | undefined {
    return this.boards[0];
  }
  boardOf(id: string): Board | undefined {
    return this.boards.find((b) => b.playerId === id);
  }

  /** Crea o aggiorna le griglie in base a chi è seduto nella stanza. */
  setRoom(room: RoomView): void {
    for (const m of this.parade) dispose(m.root);
    this.parade = [];
    const me = room.players.findIndex((p) => p.id === room.you);
    const order = room.players.map((_, i) => room.players[(me + i) % room.players.length]);
    const same = this.boards.length === order.length && this.boards.every((b, i) => b.playerId === order[i].id);
    if (!same) {
      // Il proprio mare resta dov'è: chi entra o esce cambia solo quelli degli altri.
      const kept = this.mine?.playerId === room.you && this.mode === room.mode && this.side === room.side ? 1 : 0;
      this.clearBoards(kept);
      this.mode = room.mode;
      this.side = this.ocean.u.uSide.value = room.side;
      const spots = this.spots();
      this.boards = order.map((p, i) => {
        if (i < kept) return this.boards[i];
        const b = new Board(i, spots[i][0], spots[i][1], i === 0, p.flag, room.side, this.ocean, this.fx);
        b.playerId = p.id;
        this.scene.add(b.group);
        if (i === 0) void this.fx.run(900, (k) => b.group.scale.setScalar(ease.back(k)));
        else b.shown = b.group.visible = false;
        return b;
      });
      this.view(this.viewName, this.viewBoard);
    }
    order.forEach((p, i) => {
      if (i === 0 && room.phase === 'lobby') {
        this.boards[0].playerId = p.id;
        if (this.boards[0].shots !== p.shots) this.boards[0].clear();
      } else {
        if (i === 0) this.shifting = null;
        this.boards[i].sync(p, this.santa);
      }
      this.boards[i].show(i === 0 || room.phase !== 'lobby');
    });
    this.setEcho(room.phase === 'playing' ? room.echo : null);
    const unlucky = order.findIndex((p) => /fantozzi/i.test(p.nick));
    const want = unlucky >= 0 ? this.boards[unlucky] : null;
    if (want?.playerId !== this.rainOn) {
      this.rainOn = want?.playerId;
      this.ambient.setRain(want ? new THREE.Vector3(want.x, 0, want.z) : null);
    }
  }
  private rainOn: string | undefined;

  private badge: THREE.Sprite | null = null;
  private echoKey = '';
  /** Il quadrato del sonar resta segnato, con il numero di navi sentite. */
  private setEcho(e: Echo | null): void {
    const b = e && this.boardOf(e.target);
    const key = e && b ? `${b.index} ${e.x} ${e.y} ${e.ships}` : '';
    if (key === this.echoKey) return;
    this.echoKey = key;
    if (this.badge) {
      this.badge.material.map?.dispose();
      this.badge.material.dispose();
      this.badge.removeFromParent();
      this.badge = null;
    }
    this.ocean.echo(b?.index ?? -1, e && b ? sonarCells(e.x, e.y, this.side) : null, !!e?.ships);
    if (!e || !b) return;
    const map = canvasTexture(128, 128, (c) => {
      c.beginPath();
      c.arc(64, 64, 56, 0, Math.PI * 2);
      c.fillStyle = e.ships ? '#6bff8c' : '#dbe7ee';
      c.fill();
      c.lineWidth = 9;
      c.strokeStyle = '#0a3350';
      c.stroke();
      c.fillStyle = '#0a3350';
      c.font = '800 78px "Gabarito Variable"';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(e.ships), 64, 70);
    });
    this.badge = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    this.badge.scale.setScalar(0.72);
    this.badge.renderOrder = 15;
    // Sull'angolo del quadrato, così non copre il centro di nessuna casella.
    this.badge.position.set(e.x - 1 - b.half, 0.35, e.y - 1 - b.half);
    b.group.add(this.badge);
  }

  /** Flotta in preparazione sulla propria griglia. */
  setFleet(ships: Ship[]): void {
    const b = this.mine;
    if (!b) return;
    b.placed = ships.map((s) => ({ ...s }));
    for (const s of b.placed) {
      const had = b.ships.get(s.kind);
      const m = b.putShip(s);
      m.santa(this.santa);
      if (m !== had) {
        m.pose.lift = 1.4;
        void this.fx.run(700, (k) => {
          m.pose.lift = 1.4 * (1 - ease.elastic(k));
          m.pose.squash = 1 + Math.sin(k * 16) * 0.16 * (1 - k);
        });
      }
    }
  }

  shuffle(style: (k: Kind) => StyleId): Ship[] {
    const ships = randomFleet(style, undefined, this.side);
    const b = this.mine;
    if (!b) return ships;
    this.setFleet(ships);
    for (const m of b.ships.values()) {
      const delay = Math.random() * 0.25;
      void this.fx.run(750, (k) => (m.pose.lift = Math.max(0, 1.7 * (1 - ease.elastic(Math.max(0, k - delay) / (1 - delay))))));
    }
    return ships;
  }

  setSanta(on: boolean): void {
    this.santa = on;
    this.ambient.snow = on;
    for (const m of [...this.parade, ...this.boards.flatMap((b) => [...b.ships.values()])]) m.santa(on);
  }

  // --- inquadrature ------------------------------------------------------------

  setPads(p: Pads): void {
    if (p.top === this.pads.top && p.right === this.pads.right && p.bottom === this.pads.bottom && p.left === this.pads.left) return;
    this.pads = p;
    this.view(this.viewName, this.viewBoard);
  }

  /** Mari affiancati se lo schermo è largo, uno sopra l'altro se è alto. */
  get row(): boolean {
    return this.canvas.clientWidth / this.canvas.clientHeight >= 1.05;
  }

  /** Il mare ingrandito con un clic sul suo cartellino, o -1. */
  get focused(): number {
    return this.viewName === 'focus' ? this.viewBoard : -1;
  }

  /** Dove sta ogni mare. Sullo schermo alto, in tre, i due avversari si alternano nello stesso posto. */
  private spots(): [number, number][] {
    const n = this.mode;
    const half = this.side / 2;
    if (this.row) return Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * (this.side + GAP), 0]);
    return Array.from({ length: n }, (_, i) => (i === 0 ? [0, half + 1.9] : [(i - this.slot) * (this.side + 6), -half - 1.9]));
  }

  /** I mari da tenere interi nell'inquadratura. */
  private framed(name: ViewName, b: Board): Board[] {
    if (name === 'place' || (name === 'end' && !this.row)) return [this.boards[0]];
    if (name === 'focus') return [b];
    return this.row ? this.boards : [this.boards[0], this.boards[this.slot] ?? this.boards[0]];
  }

  view(name: ViewName, board = 0): void {
    const b = this.boards[board] ?? this.boards[0];
    const g = this.goal;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const tall = w / h < 0.8;
    this.viewName = name;
    this.viewBoard = board;
    if (board > 0) this.slot = board;
    const row = this.row;
    this.spots().forEach(([x, z], i) => {
      const q = this.boards[i];
      if (!q) return;
      q.goal = x;
      // Se cambia la disposizione i mari si spostano di colpo, altrimenti scorrono di lato.
      if (row || q.z !== z) q.moveTo(x, z);
    });

    const box = (x0: number, x1: number, z0: number, z1: number, top: number) => {
      const pts: THREE.Vector3[] = [];
      for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, top]) pts.push(new THREE.Vector3(x, y, z));
      return pts;
    };
    let pts: THREE.Vector3[];
    let key = name === 'place' || name === 'end' ? name : '';
    g.yaw = 0;
    if (name === 'home' || !b) {
      g.fov = 36;
      g.pitch = tall ? 0.36 : 0.2;
      g.yaw = 0.12;
      g.t.set(0.4, tall ? 1.4 : 2.3, 0);
      pts = tall ? box(-4.8, 5.6, -3.5, 4.5, 1.8) : box(-5.6, 6.6, -3.9, 3.9, 2.4);
      this.fit(pts, w, h, false);
    } else {
      const list = this.framed(name, b);
      for (const q of this.boards) q.wantHighlight = name === 'end' ? 0.5 : q === b ? 1 : 0;
      key += list.map((q) => q.index).join('');
      // A sinistra e in fondo c'è spazio per numeri e lettere.
      pts = list.flatMap((q) => box(q.goal - q.half - 1.35, q.goal + q.half + 0.6, q.z - q.half - 1.3, q.z + q.half + 0.6, name === 'end' ? 1.6 : 0.3));
      const xs = pts.map((p) => p.x);
      const zs = pts.map((p) => p.z);
      g.t.set((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2);
      // Mari affiancati: obiettivo più stretto, così quelli ai lati non sembrano storti. In tre lo spazio in altezza avanza e si guarda più dall'alto.
      g.fov = this.row && list.length > 1 ? 24 : 36;
      g.pitch = tall ? (name === 'end' ? 0.7 : 1.05) : list.length === 3 ? 1.14 : list.length === 2 ? 1.02 : 0.98;
      this.fit(pts, w, h, true);
    }
    if (key !== this.viewKey) this.orbit = { yaw: 0, pitch: 0, zoom: 1, at: null };
    this.viewKey = key;
  }

  /** Distanza minima che fa stare tutti i punti nella parte di schermo libera dall'interfaccia, al centro. */
  private fit(pts: THREE.Vector3[], w: number, h: number, center: boolean): void {
    const { top, right, bottom, left } = this.pads;
    const fw = Math.max(0.2, (w - left - right) / w);
    const fh = Math.max(0.2, (h - top - bottom) / h);
    const g = this.goal;
    const cam = new THREE.PerspectiveCamera(g.fov, w / h, 0.5, 400);
    const v = new THREE.Vector3();
    /** Ingombro sullo schermo alla distanza d, da -1 a 1. */
    const seen = (d: number) => {
      cam.position.set(
        g.t.x + Math.sin(g.yaw) * Math.cos(g.pitch) * d, g.t.y + Math.sin(g.pitch) * d, g.t.z + Math.cos(g.yaw) * Math.cos(g.pitch) * d,
      );
      cam.lookAt(g.t);
      cam.updateMatrixWorld();
      const r = { x0: 9, x1: -9, y0: 9, y1: -9, behind: false };
      for (const p of pts) {
        v.copy(p).project(cam);
        r.behind ||= v.z >= 1;
        r.x0 = Math.min(r.x0, v.x);
        r.x1 = Math.max(r.x1, v.x);
        r.y0 = Math.min(r.y0, v.y);
        r.y1 = Math.max(r.y1, v.y);
      }
      return r;
    };
    let lo = 6;
    let hi = 170;
    for (let i = 0; i < 20; i++) {
      const d = (lo + hi) / 2;
      const r = seen(d);
      const ok = !r.behind && (center
        ? r.x1 - r.x0 <= 2 * fw && r.y1 - r.y0 <= 2 * fh
        : Math.max(-r.x0, r.x1) <= fw && Math.max(-r.y0, r.y1) <= fh);
      if (ok) hi = d;
      else lo = d;
    }
    g.d = hi;
    g.ox = (left - right) / 2;
    g.oy = (top - bottom) / 2;
    if (center) {
      const r = seen(hi);
      g.ox -= ((r.x0 + r.x1) / 4) * w;
      g.oy += ((r.y0 + r.y1) / 4) * h;
    }
  }

  /** Punto dello schermo sotto il bordo vicino di un mare: ci va la targhetta con il nome. */
  plate(i: number): [number, number] | null {
    const b = this.boards[i];
    if (!b?.shown) return null;
    const v = this.spot.set(b.x, this.ocean.level, b.z + b.half + 0.75).project(this.camera);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    return v.z < 1 ? [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h] : null;
  }
  private readonly spot = new THREE.Vector3();

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.view(this.viewName, this.viewBoard);
  }

  // --- puntatore ----------------------------------------------------------------

  private aimRay(e: PointerEvent | WheelEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
  }
  private onWater(): THREE.Vector3 | null {
    water.constant = -this.ocean.level;
    return this.ray.ray.intersectPlane(water, new THREE.Vector3());
  }
  private pickShip(list: Iterable<ShipModel>): ShipModel | null {
    let best: { m: ShipModel; d: number } | null = null;
    for (const m of list) {
      const hit = this.ray.intersectObject(m.root, true)[0];
      if (hit && (!best || hit.distance < best.d)) best = { m, d: hit.distance };
    }
    return best?.m ?? null;
  }

  private bind(): void {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      this.aimRay(e);
      this.down = { x: e.clientX, y: e.clientY, at: performance.now(), orbit: false, turn: e.button === 2, touch: e.pointerType !== 'mouse' };
      c.setPointerCapture(e.pointerId);
      if ((!this.placing && !this.shifting) || !this.mine) return;
      const b = this.mine;
      const p = this.onWater();
      const at = p && b.at(p);
      const model = this.pickShip(b.ships.values()) ?? (at ? b.shipAt(...at) : null);
      const ship = model && b.placed.find((s) => s.kind === model.kind);
      if (!model || !ship) return;
      if (this.shifting && !untouched(this.shifting.find((s) => s.kind === ship.kind)!, b.shots)) {
        this.on.denied();
        return;
      }
      if (e.button === 2) {
        this.rotate(ship.kind);
        this.down = null;
        return;
      }
      const cell = at ? (ship.vertical ? at[1] - ship.y : at[0] - ship.x) : 0;
      this.drag = { ship, model, before: { ...ship }, grab: THREE.MathUtils.clamp(cell, 0, sizeOf(ship.kind) - 1), moved: false };
      this.on.sound('presa');
    });
    c.addEventListener('pointermove', (e) => {
      const px = this.pointer.x;
      const py = this.pointer.y;
      this.aimRay(e);
      const far = this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 9;
      if (this.drag) {
        if (far) this.drag.moved = true;
        if (this.drag.moved) this.moveDrag();
        return;
      }
      if (this.down?.turn && (far || this.down.orbit) && this.viewName !== 'home') {
        this.down.orbit = true;
        this.orbit.yaw = THREE.MathUtils.clamp(this.orbit.yaw - (this.pointer.x - px) * 1.5, -1.1, 1.1);
        this.orbit.pitch = THREE.MathUtils.clamp(this.orbit.pitch - (this.pointer.y - py) * 0.8, -0.45, 0.45);
        this.setHover(null);
        return;
      }
      if (e.pointerType === 'mouse') this.setHover(this.enemyCell());
      const hot = this.hoverCell || this.ambient.clickables.some((q) => this.ray.intersectObject(q.obj, true).length > 0)
        || this.pickShip(this.within());
      c.style.cursor = hot ? (this.aimBoard >= 0 && this.hoverCell ? 'crosshair' : 'pointer') : '';
    });
    c.addEventListener('pointerup', (e) => {
      this.aimRay(e);
      const { down, drag } = this;
      this.down = null;
      if (drag) return this.dropDrag();
      // Lasciando il trascinamento la vista torna dritta.
      this.orbit.yaw = this.orbit.pitch = 0;
      if (!down || down.orbit || e.button === 2) return;
      this.click(down.touch);
    });
    c.addEventListener('pointercancel', () => {
      if (this.drag) this.cancelDrag();
      this.down = null;
    });
    c.addEventListener('pointerleave', () => this.setHover(null));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.viewName === 'home') return;
      // Si avvicina verso il puntatore; allontanandosi si ferma all'inquadratura intera.
      this.aimRay(e);
      if (e.deltaY < 0) this.orbit.at = this.onWater()?.clone() ?? this.orbit.at;
      this.orbit.zoom = THREE.MathUtils.clamp(this.orbit.zoom * (1 + Math.sign(e.deltaY) * 0.08), 0.5, 1);
    }, { passive: false });
  }

  /** Casella sotto il puntatore: vale per tutti i mari che si possono colpire, oppure per il proprio se è lì che si sceglie. */
  private enemyCell(): { cell: [number, number]; board: number } | null {
    const p = this.aimBoard >= 0 && this.onWater();
    if (!p) return null;
    const own = this.aimBoard === 0;
    for (const b of this.boards) {
      const cell = b.mine === own && !b.out && b.shown && b.at(p);
      if (cell) return { cell, board: b.index };
    }
    return null;
  }

  /** Le navi che si possono toccare adesso. */
  private within(): Iterable<ShipModel> {
    return this.viewName === 'home' ? this.parade : (this.mine?.ships.values() ?? []);
  }

  private setHover(at: { cell: [number, number]; board: number } | null): void {
    const old = this.hoverCell;
    if (at?.board === old?.board && at?.cell[0] === old?.cell[0] && at?.cell[1] === old?.cell[1]) return;
    this.hoverCell = at;
    this.on.hover(at?.cell ?? null, at?.board ?? this.aimBoard);
  }

  private click(touch: boolean): void {
    const at = this.enemyCell();
    if (at) return this.on.aim(at.cell, at.board, !touch);
    for (const q of this.ambient.clickables) {
      if (this.ray.intersectObject(q.obj, true).length) {
        q.hit();
        if (q.egg) this.on.egg(q.egg);
        return;
      }
    }
    const m = this.pickShip(this.within());
    if (m && !m.eyes.dead) {
      this.hop(m);
      this.on.sound(m.style === 'paperelle' ? 'quack' : 'pop');
      this.on.tickle(++this.tickles);
    }
  }

  hop(m: ShipModel): void {
    const spin = Math.random() < 0.3 ? Math.PI * 2 : 0;
    void this.fx.run(620, (k) => {
      m.pose.lift = Math.sin(k * Math.PI) * 0.9;
      m.pose.squash = 1 + Math.sin(k * Math.PI * 3) * 0.2 * (1 - k);
      m.pose.yaw = spin * ease.inOut(k);
    }).then(() => {
      m.pose.yaw = 0;
      this.fx.splash(m.root.getWorldPosition(new THREE.Vector3()), 0.5);
    });
  }

  // --- posizionamento -------------------------------------------------------------

  private moveDrag(): void {
    const b = this.mine!;
    const d = this.drag!;
    const p = this.onWater();
    if (!p) return;
    const len = sizeOf(d.ship.kind);
    const cx = Math.floor(p.x - b.x + b.half) - (d.ship.vertical ? 0 : d.grab);
    const cy = Math.floor(p.z - b.z + b.half) - (d.ship.vertical ? d.grab : 0);
    d.ship.x = THREE.MathUtils.clamp(cx, 0, d.ship.vertical ? b.side - 1 : b.side - len);
    d.ship.y = THREE.MathUtils.clamp(cy, 0, d.ship.vertical ? b.side - len : b.side - 1);
    b.seat(d.model, d.ship);
    d.model.pose.lift = 0.75;
    d.model.tint('#ff2a12', this.bad(d.ship) ? 0.75 : 0);
  }

  /** Vero se la nave non può stare lì. */
  private bad(s: Ship): boolean {
    const b = this.mine!;
    if (!this.shifting) return overlaps(s, b.placed);
    const from = this.shifting.find((q) => q.kind === s.kind)!;
    // Rimetterla dov'era è sempre permesso.
    return !(from.x === s.x && from.y === s.y && from.vertical === s.vertical) && !tideFits(s, this.shifting, b.shots);
  }

  /** Si può spostare una nave alla volta: se se ne prende un'altra, la prima torna al suo posto. */
  private shifted(kind: Kind): void {
    const b = this.mine!;
    for (const s of b.placed) {
      const from = this.shifting!.find((q) => q.kind === s.kind)!;
      if (s.kind === kind || (s.x === from.x && s.y === from.y && s.vertical === from.vertical)) continue;
      Object.assign(s, from);
      b.putShip(s);
    }
    this.on.shifted({ ...b.placed.find((s) => s.kind === kind)! });
  }

  /** Comincia o annulla lo spostamento dell'acqua alta. */
  shift(on: boolean): void {
    const b = this.mine;
    if (!b || on === !!this.shifting) return;
    if (on) {
      this.shifting = b.placed;
      b.placed = b.placed.map((s) => ({ ...s }));
      return;
    }
    if (this.drag) this.cancelDrag();
    b.placed = this.shifting!;
    this.shifting = null;
    for (const s of b.placed) b.putShip(s);
  }

  private dropDrag(): void {
    const b = this.mine!;
    const { ship, model, before, moved } = this.drag!;
    this.drag = null;
    model.tint('#000000', 0);
    if (!moved) return this.rotate(ship.kind);
    if (this.bad(ship)) {
      Object.assign(ship, before);
      b.seat(model, ship);
      this.on.denied();
    } else {
      this.fx.splash(b.cell(...this.middle(ship)), 0.55);
      this.on.sound('splash', 0.4);
    }
    this.land(model);
    if (this.shifting) this.shifted(ship.kind);
    else this.on.fleet(b.placed.map((s) => ({ ...s })), ship.kind);
  }

  private cancelDrag(): void {
    const { ship, model, before } = this.drag!;
    this.drag = null;
    Object.assign(ship, before);
    this.mine!.seat(model, ship);
    model.tint('#000000', 0);
    model.pose.lift = 0;
  }

  private middle(s: Ship): [number, number] {
    const c = shipCells(s);
    const m = c[Math.floor(c.length / 2)];
    return [m % 10, Math.floor(m / 10)];
  }

  private land(m: ShipModel): void {
    const from = m.pose.lift;
    void this.fx.run(520, (k) => {
      m.pose.lift = from * (1 - ease.elastic(k));
      m.pose.squash = 1 + Math.sin(k * 14) * 0.15 * (1 - k);
    });
  }

  /** Ruota una nave tenendola il più vicino possibile a dov'era. */
  rotate(kind: Kind): void {
    const b = this.mine;
    const ship = b?.placed.find((s) => s.kind === kind);
    const model = b?.ships.get(kind);
    if ((!this.placing && !this.shifting) || !b || !ship || !model) return;
    const c = this.middle(ship);
    const half = Math.floor(sizeOf(kind) / 2);
    const base = { ...ship, vertical: !ship.vertical, x: ship.vertical ? c[0] - half : c[0], y: ship.vertical ? c[1] : c[1] - half };
    const options: Ship[] = [];
    for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) options.push({ ...base, x: base.x + dx, y: base.y + dy });
    const best = options
      .filter((s) => fits(s, b.side) && !this.bad(s))
      .sort((p, q) => Math.hypot(p.x - base.x, p.y - base.y) - Math.hypot(q.x - base.x, q.y - base.y))[0];
    if (!best) {
      this.on.denied();
      return;
    }
    Object.assign(ship, best);
    b.seat(model, ship);
    const turn = ship.vertical ? Math.PI / 2 : -Math.PI / 2;
    void this.fx.run(330, (k) => {
      model.pose.yaw = turn * (1 - ease.out(k));
      model.pose.lift = Math.sin(k * Math.PI) * 0.5;
    });
    this.on.sound('gira');
    if (this.shifting) this.shifted(kind);
    else this.on.fleet(b.placed.map((s) => ({ ...s })), kind);
  }

  // --- battaglia -------------------------------------------------------------------

  /** Mirino su una casella, oppure su tutte quelle che una mossa coprirà. */
  setAim(cell: [number, number] | null, cells: readonly number[] | null = null): void {
    const on = cell && this.aimBoard >= 0;
    if (on && !cells) this.ocean.aim(this.aimBoard, cell[0], cell[1], 1);
    else this.ocean.aim(-1, 0, 0, 0);
    this.ocean.area(this.aimBoard, on ? cells : null);
  }

  /** Porta in vista il mare dove sta per succedere qualcosa. La vista resta ferma, a meno che fosse ingrandita altrove o serva un altro mare. */
  private async face(b: Board): Promise<void> {
    this.setAim(null);
    const moved = (this.viewName === 'focus' && this.viewBoard !== b.index) || (!this.row && !b.mine && this.slot !== b.index);
    this.view(this.viewName === 'focus' && !moved ? 'focus' : 'battle', b.index);
    await this.fx.wait(moved ? 520 : 60);
  }

  /** Da dove parte un colpo. Quelli degli avversari sempre dalla bandiera, fuori dalla griglia: così non sembrano indicare una nave. */
  private muzzle(from: Board, kind: Kind): THREE.Vector3 {
    const gun = from.mine ? from.ships.get(kind) : undefined;
    if (!gun) return from.salute();
    void this.fx.run(420, (k) => (gun.pose.squash = 1 - Math.sin(k * Math.PI) * 0.22));
    return gun.root.getWorldPosition(new THREE.Vector3()).setY(0.9);
  }

  /** Le mosse che non sono tiri. `text` è la scritta da fumetto, `happened` si chiama quando la cosa è successa. */
  async playMove(ev: Move, after: PlayerView, text: string, happened: () => void): Promise<void> {
    const by = this.boardOf(ev.by);
    const to = this.boardOf(ev.target ?? ev.by);
    if (!by || !to) return;
    const mid = to.around();
    if (ev.id === 'sonar') {
      await this.face(to);
      const at = to.cell(ev.x!, ev.y!);
      this.lookLock = at;
      for (let i = 0; i < 3; i++) {
        this.on.sound('sonar');
        this.fx.ring(at, '#8dffb0', 3.1, 1.3);
        await this.fx.wait(430);
      }
      this.lookLock = null;
      this.fx.word(text, mid, ev.ships === 0 ? '#dbe7ee' : '#8dffb0');
      happened();
      await this.fx.wait(1000);
    } else if (ev.id === 'esca') {
      const m = to.duck(ev.y! * 10 + ev.x!);
      this.on.sound('quack');
      this.fx.splash(m.root.getWorldPosition(new THREE.Vector3()), 0.6);
      happened();
      await this.fx.wait(700);
    } else if (ev.id === 'raggio') {
      await this.face(to);
      this.on.sound('ufo');
      to.hold('raggio');
      await this.fx.wait(1100);
      this.fx.word(text, mid, '#b8ff9e', 1.2);
      happened();
      await this.fx.wait(1200);
    } else if (ev.id === 'marea') {
      await this.face(to);
      this.on.sound('marea');
      this.fx.word(text, mid, '#8fe3f2', 1.2);
      const moved = to.mine
        ? after.ships.find((s) => to.placed.some((q) => q.kind === s.kind && (q.x !== s.x || q.y !== s.y || q.vertical !== s.vertical)))
        : undefined;
      const model = moved && to.ships.get(moved.kind);
      let crest = false;
      await this.fx.run(3300, (k) => {
        this.ocean.level = Math.sin(k * Math.PI) * 0.95;
        if (model) model.pose.lift = -1.9 * Math.sin(THREE.MathUtils.clamp((k - 0.2) / 0.6, 0, 1) * Math.PI);
        if (k < 0.5 || crest) return;
        crest = true;
        // Al colmo della marea i segni bianchi se ne vanno e la nave riemerge altrove.
        to.setShots(after.shots);
        if (moved) to.putShip(moved);
        happened();
      });
      this.ocean.level = 0;
    } else if (ev.id === 'abbuffata') {
      const at = by.mine ? by.around() : by.salute();
      this.on.sound('gnam');
      this.fx.feast(at);
      this.fx.word(text, at, '#ffb347', by.mine ? 1.2 : 0.8);
      happened();
      await this.fx.wait(800);
    }
  }

  /** La palla incatenata: tre caselle insieme, poi le navi affondate una alla volta. */
  async playChain(ev: Move, shots: readonly Shot[], after: PlayerView, landed: () => void): Promise<void> {
    const to = this.boardOf(ev.target!);
    const from = this.boardOf(ev.by);
    if (!to || !from) return;
    await this.face(to);
    const cells = chainCells(ev.x!, ev.y!, !!ev.vertical, this.side).map((c) => to.cell(c % 10, Math.floor(c / 10)));
    const start = this.muzzle(from, shots[0].from);
    this.on.sound('catena');
    this.lookLock = cells[1];
    await this.fx.flyChain(start, cells, 1150);
    this.lookLock = null;
    landed();
    to.setShots(after.shots);
    const hits = shots.filter((s) => s.result !== 'miss');
    for (const s of shots) {
      const p = to.cell(s.x, s.y);
      if (s.result === 'miss') this.fx.splash(p, 0.8);
      else this.fx.boom(p, 0.95, 'pirati');
      const target = to.mine ? to.shipAt(s.x, s.y) : undefined;
      if (target && s.result !== 'miss') void this.fx.run(650, (k) => (target.pose.roll = Math.sin(k * 18) * 0.35 * (1 - k)));
    }
    this.on.sound(hits.length ? 'boom' : 'splash');
    this.fx.word(['SPLISH SPLASH!', 'SBAM!', 'DOPPIETTA!', 'TRIPLETTA!'][hits.length], cells[1], hits.length ? '#ffc82e' : '#8fe3f2', 1.1);
    await this.fx.wait(hits.length ? 1150 : 900);
    for (const s of shots) if (s.kind) await this.sink(to, after, s.kind);
  }

  /** Salta fuori la papera esca. */
  async quack(id: string, at: number): Promise<void> {
    const b = this.boardOf(id);
    if (!b) return;
    const m = b.duck(at);
    const p = b.cell(at % 10, Math.floor(at / 10));
    this.on.sound('papera');
    this.fx.splash(p, 1.1, ['#ffd21f', '#ffe871', '#ffffff']);
    this.fx.word('QUACK!', p, '#ffd21f', 1.35);
    await this.fx.run(1500, (k) => {
      m.pose.lift = Math.abs(Math.sin(k * Math.PI * 3)) * 2.4 * (1 - k);
      m.pose.yaw = k * Math.PI * 4;
    });
    m.pose.yaw = 0;
    await this.fx.wait(300);
  }

  /** Chi era trattenuto salta il turno. */
  async skip(id: string, text: string): Promise<void> {
    const b = this.boardOf(id);
    if (!b) return;
    await this.face(b);
    this.on.sound('salta');
    this.fx.word(text, b.around(), '#ffc82e', 1.25);
    b.hold(null);
    await this.fx.wait(1300);
  }

  async playShot(ev: Shot, after: PlayerView, special: (egg: string) => void, landed: () => void): Promise<void> {
    const to = this.boardOf(ev.target);
    const from = this.boardOf(ev.by);
    if (!to || !from) return;
    await this.face(to);
    const goal = to.cell(ev.x, ev.y);
    const start = this.muzzle(from, ev.from);
    const extra = SPECIAL_CELLS[cellName(ev.x, ev.y)];
    const shell: Shell = extra?.shell ?? ev.style;
    this.on.sound(`lancio-${shell}`);
    this.lookLock = goal;
    const target = ev.decoy ? to.duck(ev.y * 10 + ev.x) : to.mine ? to.shipAt(ev.x, ev.y) : undefined;
    await this.fx.fly(shell, start, goal, shell === 'galattica' ? 620 : 900);
    this.lookLock = null;
    landed();
    if (extra) special(extra.egg);

    to.setShots(after.shots);
    if (ev.result === 'miss') {
      this.miss(goal, shell);
      await this.fx.wait(850);
      return;
    }

    const big = shell === 'c4' ? 1.9 : 1;
    this.fx.boom(goal, ev.result === 'sunk' ? 1.6 * big : big, shell);
    this.on.sound(shell === 'paperelle' ? 'quack-boom' : 'boom', ev.result === 'sunk' ? 1.4 : 1);
    if (target) {
      void this.fx.run(650, (k) => {
        target.pose.roll = Math.sin(k * 18) * 0.35 * (1 - k);
        target.pose.lift = Math.sin(Math.min(1, k * 2) * Math.PI) * 0.35;
      });
    }
    if (ev.result === 'hit') {
      this.fx.word(shell === 'c4' ? 'C4!!!' : pick(['BOOM!', 'SBAM!', 'CRASH!', 'KABOOM!']), goal, '#ffc82e');
      await this.fx.wait(1150);
      return;
    }
    await this.sink(to, after, ev.kind!);
  }

  private miss(p: THREE.Vector3, shell: Shell): void {
    this.fx.splash(p, 1, shell === 'serenissima' ? ['#ffb066', '#ffe0b0', '#ffffff'] : undefined);
    this.on.sound('splash');
    this.fx.word(pick(['PLUF!', 'SPLASH!', 'CIAF!', 'BLUB!']), p, '#8fe3f2', 0.8);
    if (Math.random() < 0.22) {
      const guest = new ShipModel('motovedetta', 'paperelle');
      guest.root.scale.setScalar(0.42);
      guest.eyes.dead = true;
      this.scene.add(guest.root);
      const side = Math.random() < 0.5 ? 1 : -1;
      void this.fx.run(1000, (k) => {
        guest.root.position.set(p.x + side * k * 1.6, Math.sin(k * Math.PI) * 2.4 - 0.2, p.z);
        guest.root.rotation.z = -side * k * 9;
        guest.update(this.time, 0.016, 0, null, 0);
      }).then(() => {
        this.fx.splash(guest.root.position.clone().setY(0), 0.4);
        dispose(guest.root);
      });
      this.on.sound('quack');
    }
  }

  private async sink(b: Board, after: PlayerView, kind: Kind): Promise<void> {
    const s = after.ships.find((q) => q.kind === kind);
    if (!s) return;
    const hidden = !b.ships.has(kind);
    const m = b.putShip(s);
    if (!b.placed.some((q) => q.kind === kind)) b.placed = [...b.placed, s];
    m.santa(this.santa);
    const mid = b.cell(...this.middle(s));
    if (hidden) {
      m.pose.lift = -1.7;
      this.fx.splash(mid, 1.2);
      this.on.sound('emersione');
      await this.fx.run(720, (k) => (m.pose.lift = -1.7 + 2.1 * ease.back(k)));
      await this.fx.wait(380);
    }
    this.fx.word('AFFONDATA!', mid, '#ff5a4a', 1.35);
    this.on.sound('affonda');
    for (const c of shipCells(s)) {
      const p = b.cell(c % 10, Math.floor(c / 10));
      setTimeout(() => this.fx.boom(p, 0.65), Math.random() * 500);
    }
    this.fx.ghost(mid);
    await b.wreck(m, true);
    await this.fx.wait(850);
  }

  /** Tutte le navi chiudono gli occhi. */
  nap(on: boolean): void {
    for (const m of [...this.parade, ...this.boards.flatMap((b) => [...b.ships.values()])]) m.eyes.asleep = on;
  }

  /** Festa (o consolazione) di fine partita. */
  finale(win: boolean): void {
    this.party = { win, until: this.time + (win ? 14 : 9), next: 0 };
    this.view('end', 0);
    if (win) for (const m of this.mine?.ships.values() ?? []) if (!m.eyes.dead) this.hop(m);
  }

  /** La flotta in posa come in una foto di classe: grandi dietro, piccole davanti, affondate con gli occhi a croce. */
  photo(ships: readonly Ship[], afloat: readonly Kind[], w: number, h: number): HTMLCanvasElement {
    const { renderer: r, canvas, ocean } = this;
    const was = { ratio: r.getPixelRatio(), away: ocean.u.uAway.value, grid: ocean.u.uGrid.value, level: ocean.level };
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.5, 400);
    cam.position.set(-1, 4.9, 15);
    cam.lookAt(0.1, 1.55, -0.6);
    const look = new THREE.Vector3(-1, 5, 22);
    const crew: ShipModel[] = [];
    const row = (kinds: Kind[], z: number) => {
      const gap = 0.75;
      const list = kinds.flatMap((k) => ships.find((s) => s.kind === k) ?? []);
      let x = -(list.reduce((n, s) => n + sizeOf(s.kind), 0) + gap * (list.length - 1)) / 2;
      for (const s of list) {
        const m = new ShipModel(s.kind, s.style);
        m.root.position.set(x + m.size / 2, 0, z);
        m.root.rotation.y = -0.22;
        m.santa(this.santa);
        if (!afloat.includes(s.kind)) {
          m.eyes.dead = true;
          m.pose.roll = 0.3;
          m.pose.pitch = 0.1;
          m.pose.lift = -0.16;
          m.darken(0.72);
        }
        m.update(this.time, 1, ocean.height(m.root.position.x, z), look, 1);
        this.scene.add(m.root);
        crew.push(m);
        x += m.size + gap;
      }
    };
    row(['corazzata', 'ammiraglia'], -3.4);
    row(['sottomarino', 'incrociatore', 'fregata'], -0.3);
    row(['scialuppa', 'motovedetta', 'rimorchiatore', 'canotto'], 2.7);

    const hidden = [this.fx.group, ...this.boards.map((b) => b.group), ...this.parade.map((m) => m.root)].filter((o) => o.visible);
    for (const o of hidden) o.visible = false;
    this.setAim(null);
    this.boards.forEach((b) => ocean.setBoard(b.index, b.x, b.z, 0, 0));
    ocean.u.uGrid.value = ocean.u.uAway.value = ocean.level = 0;
    this.sky.follow(new THREE.Vector3());
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.render(this.scene, cam);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d')!.drawImage(canvas, 0, 0, w, h);

    // Tutto come prima, nello stesso istante: sullo schermo non si vede niente.
    for (const m of crew) dispose(m.root);
    for (const o of hidden) o.visible = true;
    ocean.u.uAway.value = was.away;
    ocean.u.uGrid.value = was.grid;
    ocean.level = was.level;
    this.boards.forEach((b) => ocean.setBoard(b.index, b.x, b.z, b.shown ? 1 : 0, b.highlight));
    r.setPixelRatio(was.ratio);
    r.setSize(canvas.clientWidth, canvas.clientHeight, false);
    this.sky.follow(this.rig.t);
    r.render(this.scene, this.camera);
    return out;
  }

  // --- ciclo ------------------------------------------------------------------------

  private frame(ms: number): void {
    const now = ms / 1000;
    const dt = Math.min(0.05, Math.max(0.001, now - this.time));
    this.watchSpeed(now - this.time);
    this.time = now;

    this.ocean.u.uGrid.value += ((this.boards.length ? 1 : 0) - this.ocean.u.uGrid.value) * Math.min(1, dt * 4);
    this.ocean.update(dt);
    this.fx.update(dt);
    this.ambient.update(now, dt);
    this.sky.update(now, dt);

    const p = this.lookLock ?? this.onWater();
    // Gli occhi seguono il puntatore ma restano un po' rivolti verso chi guarda.
    if (p && p.length() < 60) this.look.lerp(p.clone().setY(1).lerp(this.camera.position, 0.5), 1 - Math.exp(-dt * 8));
    const { sway: swell, dance } = this.ambient;
    for (const b of this.boards) b.update(now, dt, this.look, swell, dance);
    for (const m of this.parade) {
      const q = m.root.position;
      if (dance) {
        m.pose.squash = 1 + (Math.abs(Math.sin(now * 6.6 + m.seed)) - 0.5) * 0.24 * dance;
        m.pose.yaw = Math.sin(now * 3.3 + m.seed) * 0.2 * dance;
      }
      m.update(now, dt, this.ocean.height(q.x, q.z), this.look, swell);
    }

    if (this.party && now > this.party.next) {
      const b = this.mine;
      if (now > this.party.until || !b) this.party = null;
      else if (this.party.win) {
        this.party.next = now + rnd(0.3, 0.75);
        this.fx.firework(new THREE.Vector3(this.goal.t.x + rnd(-1, 1) * (this.row ? 16 : 9), rnd(6, 10), b.z - rnd(8, 15)));
        this.on.sound('fuoco');
        if (Math.random() < 0.45) this.fx.confetti(new THREE.Vector3(b.x, 1, b.z), 40);
      } else {
        this.party.next = now + 0.05;
        this.fx.puff(new THREE.Vector3(b.x + rnd(-6, 6), 7, b.z + rnd(-6, 5)), '#a9cfe8', { v: [0, -7, 0], g: 4, life: 1.4, from: 0.045, to: 0.045, sink: true });
      }
    }

    const g = this.goal;
    const r = this.rig;
    const k = 1 - Math.exp(-dt * 4.6);
    this.spot.copy(g.t);
    if (this.orbit.at) this.spot.lerp(this.orbit.at, (1 - this.orbit.zoom) * 1.5);
    r.t.lerp(this.spot, k);
    const drift = this.viewName === 'home' && !this.fx.calm ? Math.sin(now * 0.12) * 0.12 : 0;
    // Il mare segue appena il puntatore solo nel porto: in partita la vista non si muove.
    const sway = this.viewName === 'home' && !this.fx.calm ? this.pointer.x * 0.035 : 0;
    r.d += (g.d * this.orbit.zoom - r.d) * k;
    r.pitch += (THREE.MathUtils.clamp(g.pitch + this.orbit.pitch, 0.16, 1.45) - r.pitch) * k;
    r.yaw += (g.yaw + this.orbit.yaw + drift - sway - r.yaw) * k;
    r.ox += (g.ox - r.ox) * k;
    r.oy += (g.oy - r.oy) * k;
    const shake = this.fx.shake * 0.4;
    this.camera.position.set(
      r.t.x + Math.sin(r.yaw) * Math.cos(r.pitch) * r.d + rnd(-shake, shake),
      r.t.y + Math.sin(r.pitch) * r.d + rnd(-shake, shake),
      r.t.z + Math.cos(r.yaw) * Math.cos(r.pitch) * r.d,
    );
    this.camera.lookAt(r.t);
    this.ocean.u.uAway.value = Math.max(0, r.d - 34);
    r.fov += (g.fov - r.fov) * k;
    this.camera.fov = r.fov;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.camera.setViewOffset(w, h, -r.ox, -r.oy, w, h);
    this.sky.follow(r.t);
    this.renderer.render(this.scene, this.camera);
  }

  /** Se il dispositivo fatica, riduce risoluzione e ombre un passo alla volta. */
  private watchSpeed(gap: number): void {
    if (document.hidden || gap > 0.5) return;
    this.frames++;
    this.slow = this.slow * 0.96 + gap * 0.04;
    if (this.frames < 90 || this.slow < 0.027) return;
    this.frames = 0;
    this.slow = 0;
    const ratio = this.renderer.getPixelRatio();
    if (ratio > 1) this.renderer.setPixelRatio(Math.max(1, ratio - 0.5));
    else if (this.sky.key.shadow.mapSize.x > 1024) {
      this.sky.key.shadow.mapSize.set(1024, 1024);
      this.sky.key.shadow.map?.dispose();
      this.sky.key.shadow.map = null;
    } else if (ratio > 0.7) this.renderer.setPixelRatio(0.7);
    else return;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.renderer.setSize(w, h, false);
  }
}
