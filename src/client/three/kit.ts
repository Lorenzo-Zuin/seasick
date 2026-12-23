import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];

export interface Put {
  p?: V3;
  r?: V3;
  s?: V3 | number;
}

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const eul = new THREE.Euler();
const vp = new THREE.Vector3();
const vs = new THREE.Vector3();

function place(geo: THREE.BufferGeometry, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Put): THREE.BufferGeometry {
  const sc = typeof s === 'number' ? [s, s, s] : s;
  m4.compose(vp.set(...p), quat.setFromEuler(eul.set(...r)), vs.set(sc[0], sc[1], sc[2]));
  return geo.applyMatrix4(m4);
}

/**
 * Colora un pezzo già al suo posto. Oltre alla tinta mette nei vertici una luce morbida:
 * più scuro in basso, sotto le sporgenze e vicino all'acqua, più chiaro in alto.
 */
function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, shade: boolean): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(flat.attributes)) {
    if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
  }
  const c = new THREE.Color(color);
  const { position: pos, normal } = flat.attributes;
  const arr = new Float32Array(pos.count * 3);
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox!;
  const tall = max.y - min.y;
  for (let i = 0; i < pos.count; i++) {
    let r = 1;
    let g = 1;
    let b = 1;
    if (shade) {
      const y = pos.getY(i);
      const up = tall > 0.05 ? (y - min.y) / tall : 0.7;
      const k = THREE.MathUtils.lerp(0.8, 1.06, Math.sqrt(up)) * (0.93 + 0.07 * normal.getY(i));
      const wet = THREE.MathUtils.clamp((0.1 - y) / 0.22, 0, 1);
      r = k * (1 - 0.34 * wet);
      g = k * (1 - 0.18 * wet);
      b = k * (1 - 0.08 * wet);
    }
    arr[i * 3] = c.r * r;
    arr[i * 3 + 1] = c.g * g;
    arr[i * 3 + 2] = c.b * b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return flat;
}

/** Tipi di superficie: ognuno diventa una mesh con il suo materiale. */
export type Finish = 'toy' | 'matt' | 'gloss' | 'metal' | 'glass' | 'glow';

const material = (f: Finish): THREE.Material => {
  switch (f) {
    case 'glow': return new THREE.MeshBasicMaterial({ vertexColors: true });
    case 'matt': return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
    case 'gloss': return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.12 });
    case 'metal': return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.42 });
    case 'glass': return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, transparent: true, opacity: 0.42, clearcoat: 1, depthWrite: false });
    default: return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 });
  }
};

export const box = (w: number, h: number, d: number, r = 0.04) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
/** Finezza delle curve: 1 sui computer, meno sui telefoni. */
let detail = 1;
export const setDetail = (d: number) => (detail = d);
const segs = (n: number) => Math.min(n, Math.max(6, Math.round(n * detail)));

export const cyl = (top: number, bottom: number, h: number, seg = 14) => new THREE.CylinderGeometry(top, bottom, h, segs(seg));
export const cone = (r: number, h: number, seg = 14) => new THREE.ConeGeometry(r, h, segs(seg));
export const ball = (r: number, seg = 16) => new THREE.SphereGeometry(r, segs(seg), segs(Math.round(seg * 0.7)));
export const dome = (r: number, seg = 16) => new THREE.SphereGeometry(r, segs(seg), segs(8), 0, Math.PI * 2, 0, Math.PI / 2);
export const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, segs(6), segs(16));
export const ring = (r: number, tube: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, tube < 0.03 ? 5 : segs(9), segs(24), arc);
export const lathe = (pts: [number, number][], seg = 20) =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs(seg));

export interface HullShape {
  /** Quanta parte della lunghezza occupa la punta di prua, e quanta la curva di poppa. */
  bow?: number;
  stern?: number;
  /** Larghezza del fondo rispetto al bordo. */
  taper?: number;
  /** Quanto si alzano prua e poppa. */
  sheer?: number;
  sternSheer?: number;
  /** Pancia a metà altezza. */
  belly?: number;
}

function outlineShape(len: number, width: number, { bow = 0.42, stern = 0.16 }: HullShape): THREE.Shape {
  const L = len / 2;
  const W = width / 2;
  const s = new THREE.Shape();
  s.moveTo(-L, -W * 0.62);
  s.quadraticCurveTo(-L, -W, -L + len * stern, -W);
  s.lineTo(L - len * bow, -W);
  s.quadraticCurveTo(L - len * bow * 0.35, -W * 0.92, L, 0);
  s.quadraticCurveTo(L - len * bow * 0.35, W * 0.92, L - len * bow, W);
  s.lineTo(-L + len * stern, W);
  s.quadraticCurveTo(-L, W, -L, W * 0.62);
  s.closePath();
  return s;
}

const rise = (x: number, L: number, { sheer = 0.12, sternSheer = 0.04 }: HullShape): number =>
  Math.max(0, x / L) ** 2.4 * sheer + Math.max(0, -x / L) ** 3 * sternSheer;

/** Scafo visto dall'alto: poppa arrotondata a -X, prua a +X, fondo più stretto e prua rialzata. */
export function hull(len: number, width: number, height: number, shape: HullShape = {}): THREE.BufferGeometry {
  const { taper = 0.62, belly = 0 } = shape;
  const thin = height < 0.07;
  const geo = new THREE.ExtrudeGeometry(outlineShape(len, width, shape), {
    depth: height, steps: thin ? 1 : 5, curveSegments: 12, bevelEnabled: true,
    bevelThickness: thin ? 0.01 : 0.025, bevelSize: thin ? 0.01 : 0.025, bevelSegments: thin ? 1 : 2,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / height, 0, 1);
    const x = pos.getX(i);
    pos.setX(i, x * THREE.MathUtils.lerp(0.88, 1, t));
    pos.setZ(i, pos.getZ(i) * (THREE.MathUtils.lerp(taper, 1, Math.sqrt(t)) + belly * Math.sin(t * Math.PI)));
    pos.setY(i, pos.getY(i) + t * rise(x, len / 2, shape));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Anello sottile che segue il bordo dello scafo: filetti dorati, corsi del fasciame, parabordi. */
export function trim(len: number, width: number, y: number, r: number, shape: HullShape = {}): THREE.BufferGeometry {
  const pts = outlineShape(len, width, shape).getSpacedPoints(56).slice(0, -1);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, y + rise(p.x, len / 2, shape), p.y)), true, 'catmullrom', 0.2);
  return new THREE.TubeGeometry(curve, segs(84), r, 5, true);
}

/** Asta tra due punti: corde, alberi inclinati, ringhiere. */
export function rod(a: V3, b: V3, r = 0.012, r2 = r, seg = 5): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const len = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(r2, r, len, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  return g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}

export const tube = (pts: V3[], r: number, seg = 24, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), segs(seg), r, r < 0.03 ? 5 : segs(9), closed);

/**
 * Vela gonfia rivolta verso +X, visibile da entrambi i lati, con il bordo basso arcuato.
 * `from` e `to` (0 in basso, 1 in alto) ne ritagliano una fascia: così si fanno le righe.
 */
export function sail(w: number, h: number, puff = 0.22, narrow = 0.88, from = 0, to = 1): THREE.BufferGeometry {
  const face = (off: number) => {
    const g = new THREE.PlaneGeometry(w, h * (to - from), 12, Math.max(2, Math.round(10 * (to - from))));
    g.translate(0, h * ((from + to) / 2 - 0.5), 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / (w / 2);
      const v = p.getY(i) / h + 0.5;
      const z = p.getX(i) * THREE.MathUtils.lerp(1, narrow, v);
      const y = p.getY(i) + (1 - v) * (1 - u * u) * h * 0.13;
      p.setXYZ(i, puff * (1 - u * u * 0.85) * Math.sin(Math.PI * (0.12 + 0.8 * (1 - v))) + off, y, -z);
    }
    g.computeVertexNormals();
    return g.toNonIndexed();
  };
  const front = face(0.012);
  const back = face(-0.012);
  const pos = back.attributes.position;
  const nor = back.attributes.normal;
  for (let i = 0; i < pos.count; i += 3) {
    for (const at of [pos, nor]) {
      const [x, y, z] = [at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1)];
      at.setXYZ(i + 1, at.getX(i + 2), at.getY(i + 2), at.getZ(i + 2));
      at.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  return mergeGeometries([front, back]);
}

/** Raccoglie pezzi colorati e li fonde in una mesh per ogni tipo di superficie. */
export class Kit {
  private readonly parts = new Map<Finish, THREE.BufferGeometry[]>();
  private finish: Finish = 'toy';

  /** Superficie dei pezzi aggiunti da qui in poi. */
  use(f: Finish): this {
    this.finish = f;
    return this;
  }

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, put: Put = {}, f: Finish = this.finish): this {
    const list = this.parts.get(f) ?? [];
    this.parts.set(f, list);
    list.push(paint(place(geo, put), color, f !== 'glow'));
    return this;
  }

  /** Lo stesso pezzo a destra e a sinistra dell'asse della nave. */
  pair(make: () => THREE.BufferGeometry, color: THREE.ColorRepresentation, put: Put): this {
    const [x, y, z] = put.p ?? [0, 0, 0];
    const [rx, ry, rz] = put.r ?? [0, 0, 0];
    this.add(make(), color, put);
    return this.add(make(), color, { ...put, p: [x, y, -z], r: [-rx, -ry, rz] });
  }

  /** Lo stesso pezzo specchiato lungo X, per oggetti visti di fronte. */
  pairX(make: () => THREE.BufferGeometry, color: THREE.ColorRepresentation, [x, y, z]: V3): this {
    return this.add(make(), color, { p: [x, y, z] }).add(make(), color, { p: [-x, y, z] });
  }

  light(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, put: Put = {}): this {
    return this.add(geo, color, put, 'glow');
  }

  /** Segmenti in cui i pezzi tagliano il piano orizzontale ad altezza y: la linea di galleggiamento. */
  slice(y: number): [x1: number, z1: number, x2: number, z2: number][] {
    const out: [number, number, number, number][] = [];
    for (const g of [...this.parts.values()].flat()) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const cut: number[] = [];
        for (let j = 0; j < 3; j++) {
          const a = i + j;
          const b = i + ((j + 1) % 3);
          const ya = p.getY(a) - y;
          const yb = p.getY(b) - y;
          if (ya * yb >= 0) continue;
          const t = ya / (ya - yb);
          cut.push(p.getX(a) + (p.getX(b) - p.getX(a)) * t, p.getZ(a) + (p.getZ(b) - p.getZ(a)) * t);
        }
        if (cut.length === 4) out.push(cut as [number, number, number, number]);
      }
    }
    return out;
  }

  build(shadow = true): THREE.Group {
    const g = new THREE.Group();
    for (const [f, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material(f));
      if (f !== 'glow' && f !== 'glass') mesh.castShadow = mesh.receiveShadow = shadow;
      if (f === 'glass') mesh.renderOrder = 2;
      g.add(mesh);
    }
    return g;
  }
}

/** Libera la memoria della scheda grafica occupata da un oggetto e dai suoi figli. */
export function dispose(root: THREE.Object3D): void {
  root.removeFromParent();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.userData.shared) return;
    mesh.geometry?.dispose();
    for (const m of [mesh.material].flat()) m?.dispose();
  });
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Fa sventolare una bandiera attaccata all'asta in x = 0. */
export function wave(flag: THREE.Mesh, t: number, strength = 0.14): void {
  const pos = flag.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const d = Math.abs(pos.getX(i));
    pos.setZ(i, Math.sin(d * 7 - t * 6.5) * d * strength);
  }
  pos.needsUpdate = true;
}

export const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t * t * t,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  elastic: (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.094) + 1),
};
