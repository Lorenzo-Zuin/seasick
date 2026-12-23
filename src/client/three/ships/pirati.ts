import * as THREE from 'three';
import { Kit, ball, box, cone, cyl, dome, hull, lathe, ring, rod, sail, trim, tube, type HullShape, type V3 } from '../kit';
import { HALF, TAU, type Fleet } from './types';

const C = { wood: '#a0632f', light: '#c98f52', dark: '#5d3719', gold: '#f3b531', sail: '#fdf1d8', black: '#2a2630', bone: '#fffaf0', red: '#d83a2a', rope: '#d9bd8a', iron: '#454150' };
/** Vele bracciate: di tre quarti si vedono bene anche da un fianco. */
const BRACE = -0.62;

const shapeOf = (big: number): HullShape => ({ sheer: 0.24 * big, sternSheer: 0.16 * big, belly: 0.1, bow: 0.36 });

function base(k: Kit, L: number, w: number, big = 1): void {
  const S = shapeOf(big);
  k.use('matt').add(hull(L, w * 0.9, 0.2, { ...S, sheer: 0.05, sternSheer: 0 }), C.dark, { p: [0, -0.2, 0] });
  k.add(hull(L, w, 0.36, S), C.wood);
  for (const [y, n] of [[0.06, 0.95], [0.13, 1.02], [0.2, 1.045]] as const) k.add(trim(L * (0.905 + y * 0.28), w * n, y, 0.011, { ...S, sheer: S.sheer! * (y / 0.36), sternSheer: S.sternSheer! * (y / 0.36) }), C.dark);
  k.add(trim(L * 1.0, w * 1.02, 0.37, 0.034, S), C.dark);
  k.use('metal').add(trim(L * 0.985, w * 1.055, 0.29, 0.02, { ...S, sheer: S.sheer! * 0.82, sternSheer: S.sternSheer! * 0.82 }), C.gold);
  // Ponte ad assi.
  k.use('matt').add(hull(L * 0.93, w * 0.84, 0.02, { ...S, sheer: S.sheer! * 0.55, sternSheer: 0.02 }), C.light, { p: [-0.02, 0.335, 0] });
  for (let i = -3; i <= 3; i++) k.add(box(L * 0.62, 0.007, 0.009, 0.002), '#9c6836', { p: [-L * 0.07, 0.374, i * w * 0.1] });
  // Bompresso con polena.
  k.add(rod([L / 2 - 0.3, 0.44 + S.sheer! * 0.6, 0], [L / 2 + 0.24, 0.62 + S.sheer!, 0], 0.036, 0.02, 8), C.dark);
  k.use('metal').add(ball(0.065, 12), C.gold, { p: [L / 2 + 0.03, 0.33 + S.sheer!, 0] }).add(cone(0.05, 0.16, 10), C.gold, { p: [L / 2 - 0.02, 0.24 + S.sheer!, 0], r: [0, 0, 0.5] });
}

function skull(k: Kit, x: number, y: number, z: number, s: number, yaw = BRACE): void {
  const c = Math.cos(yaw);
  const n = Math.sin(yaw);
  const at = (dx: number, dy: number, dz: number): V3 => [x + (dx * c + dz * n) * s, y + dy * s, z + (-dx * n + dz * c) * s];
  const r: V3 = [0, yaw, 0];
  k.use('toy').add(ball(0.1, 14), C.bone, { p: at(0, 0.02, 0), r, s: [0.45 * s, 1 * s, 1.08 * s] });
  k.add(box(0.05 * s, 0.075 * s, 0.11 * s, 0.018), C.bone, { p: at(0.01, -0.085, 0), r });
  for (const d of [-1, 1]) {
    k.add(ball(0.03 * s, 8), C.black, { p: at(0.042, 0.015, d * 0.042), r });
    k.add(rod(at(-0.03, -0.17, d * 0.17), at(-0.03, 0.02, -d * 0.17), 0.018 * s), C.bone);
    for (const [y, z] of [[-0.17, 0.17], [0.02, -0.17]]) k.add(ball(0.03 * s, 8), C.bone, { p: at(-0.03, y, d * z) });
  }
  k.use('matt');
}

/** Albero con pennoni, vele, coffa e sartie. */
function mast(k: Kit, x: number, h: number, w: number, side: number, sails: { y: number; w: number; h: number; color?: string; skull?: number; stripes?: string }[], nest = false): void {
  const y0 = 0.32;
  k.use('matt').add(cyl(0.026, 0.05, h, 10), C.dark, { p: [x, y0 + h / 2, 0] });
  for (const s of sails) {
    const top = y0 + s.y + s.h / 2;
    const px = x + 0.05;
    const bands = s.stripes ? 7 : 1;
    for (let i = 0; i < bands; i++) k.add(sail(s.w, s.h, s.w * 0.26, 0.88, i / bands, (i + 1) / bands), i % 2 ? s.stripes! : s.color ?? C.sail, { p: [px, y0 + s.y, 0], r: [0, BRACE, 0] });
    // Il pennone va orientato come la vela.
    k.add(rod([px + Math.sin(BRACE) * s.w * 0.57, top, Math.cos(BRACE) * s.w * 0.57], [px - Math.sin(BRACE) * s.w * 0.57, top, -Math.cos(BRACE) * s.w * 0.57], 0.024, 0.024, 8), C.dark);
    for (const d of [-1, 1]) k.add(ball(0.03, 8), C.gold, { p: [px + d * Math.sin(BRACE) * s.w * 0.58, top, d * Math.cos(BRACE) * s.w * 0.58] }, 'metal');
    if (s.skull) skull(k, px + s.w * 0.27 * Math.cos(BRACE), y0 + s.y - 0.01, -s.w * 0.27 * Math.sin(BRACE), s.skull);
  }
  if (nest) {
    k.add(cyl(0.14, 0.095, 0.13, 14), C.wood, { p: [x, y0 + h * 0.86, 0] }).add(ring(0.14, 0.015), C.dark, { p: [x, y0 + h * 0.86 + 0.065, 0], r: [HALF, 0, 0] });
  }
  for (const dx of [-0.2, 0, 0.2]) k.pair(() => rod([x + dx, 0.38, side], [x, y0 + h * 0.8, 0.02], 0.007), C.rope, {});
  for (const t of [0.25, 0.45, 0.65]) {
    const y = 0.38 + (y0 + h * 0.8 - 0.38) * t;
    const z = side * (1 - t) + 0.02 * t;
    k.pair(() => rod([x - 0.2 * (1 - t), y, z], [x + 0.2 * (1 - t), y, z], 0.006), C.rope, {});
  }
}

function castle(k: Kit, x: number, w: number, d: number, h: number): void {
  k.use('matt').add(box(w, h, d, 0.04), C.wood, { p: [x, 0.36 + h / 2, 0] });
  for (const t of [0.3, 0.6]) k.add(box(w + 0.012, 0.014, d + 0.012, 0.004), C.dark, { p: [x, 0.36 + h * t, 0] });
  k.add(box(w + 0.08, 0.035, d + 0.08, 0.014), C.dark, { p: [x, 0.36 + h, 0] });
  k.add(box(w - 0.02, 0.014, d - 0.02, 0.005), C.light, { p: [x, 0.383 + h, 0] });
  const y = 0.38 + h;
  for (let i = 0; i <= 4; i++) k.pair(() => lathe([[0.008, 0], [0.022, 0.03], [0.01, 0.07], [0.014, 0.1]], 8), C.gold, { p: [x - w / 2 + (w * i) / 4, y, d / 2] });
  k.pair(() => box(w + 0.06, 0.022, 0.035, 0.008), C.dark, { p: [x, y + 0.105, d / 2] });
  k.add(box(0.035, 0.022, d + 0.05, 0.008), C.dark, { p: [x - w / 2, y + 0.105, 0] });
  // Finestre accese di poppa e sui fianchi.
  for (const z of [-0.3, 0, 0.3]) {
    k.add(box(0.03, h * 0.5, d * 0.22, 0.01), C.gold, { p: [x - w / 2 - 0.005, 0.36 + h * 0.5, z * d] }, 'metal');
    k.light(box(0.03, h * 0.36, d * 0.15, 0.008), '#ffd873', { p: [x - w / 2 - 0.013, 0.36 + h * 0.5, z * d] });
  }
  for (const dx of [-0.25, 0.25]) {
    k.pair(() => box(w * 0.24, h * 0.5, 0.02, 0.008), C.gold, { p: [x + dx * w, 0.36 + h * 0.5, d / 2] });
    for (const s of [-1, 1]) k.light(box(w * 0.17, h * 0.36, 0.02, 0.006), '#ffd873', { p: [x + dx * w, 0.36 + h * 0.5, s * (d / 2 + 0.008)] });
  }
  k.use('metal').add(cyl(0.012, 0.012, 0.14, 6), C.gold, { p: [x - w / 2 - 0.03, y + 0.15, 0] });
  k.light(ball(0.045, 10), '#ffcf5a', { p: [x - w / 2 - 0.03, y + 0.24, 0] });
  k.add(cone(0.055, 0.06, 8), C.gold, { p: [x - w / 2 - 0.03, y + 0.3, 0] });
  k.use('matt');
}

const cannons = (k: Kit, xs: number[], z: number) => {
  for (const x of xs) {
    k.use('matt').pair(() => box(0.17, 0.14, 0.02, 0.008), C.dark, { p: [x, 0.17, z - 0.02] });
    k.pair(() => box(0.17, 0.018, 0.1, 0.006), C.red, { p: [x, 0.255, z + 0.03], r: [-0.35, 0, 0] });
    k.use('metal').pair(() => cyl(0.034, 0.045, 0.2, 12), C.iron, { p: [x, 0.17, z + 0.04], r: [HALF, 0, 0] });
    k.pair(() => ring(0.036, 0.011), C.iron, { p: [x, 0.17, z + 0.14] });
  }
  k.use('matt');
};
const barrel = (k: Kit, x: number, z: number, s = 1) => {
  k.use('matt').add(lathe([[0, 0], [0.065, 0], [0.082, 0.08], [0.065, 0.16], [0, 0.16]], 12), C.wood, { p: [x, 0.37, z], s });
  for (const y of [0.035, 0.125]) k.add(cyl(0.079, 0.079, 0.016, 12), C.iron, { p: [x, 0.37 + y * s, z], s }, 'metal');
};
const wheel = (k: Kit, x: number, y: number) => {
  k.use('matt').add(ring(0.08, 0.014), C.dark, { p: [x, y, 0], r: [0, HALF, 0] });
  for (let i = 0; i < 4; i++) k.add(rod([x, y + Math.cos(i * 0.785) * 0.12, Math.sin(i * 0.785) * 0.12], [x, y - Math.cos(i * 0.785) * 0.12, -Math.sin(i * 0.785) * 0.12], 0.009), C.dark);
};
const hatch = (k: Kit, x: number) => {
  k.use('matt').add(box(0.3, 0.04, 0.26, 0.012), C.dark, { p: [x, 0.38, 0] });
  for (let i = -2; i <= 2; i++) k.add(box(0.27, 0.012, 0.014, 0.003), C.light, { p: [x, 0.404, i * 0.045] }).add(box(0.014, 0.012, 0.22, 0.003), C.light, { p: [x + i * 0.05, 0.406, 0] });
};

export const pirati: Fleet = {
  ammiraglia(k, L) {
    base(k, L, 0.82, 1.15);
    castle(k, -1.78, 0.86, 0.66, 0.34);
    wheel(k, -1.22, 0.52);
    mast(k, -0.98, 1.5, 0, 0.36, [{ y: 0.62, w: 0.86, h: 0.56 }, { y: 1.18, w: 0.58, h: 0.36 }]);
    mast(k, 0.1, 1.92, 0, 0.38, [{ y: 0.7, w: 1.02, h: 0.74, color: C.black, skull: 1.75 }, { y: 1.38, w: 0.72, h: 0.42, stripes: C.red }], true);
    mast(k, 1.12, 1.5, 0, 0.33, [{ y: 0.64, w: 0.84, h: 0.56, stripes: C.red }, { y: 1.18, w: 0.54, h: 0.34 }]);
    k.add(rod([1.12, 1.7, 0], [L / 2 + 0.2, 0.9, 0], 0.007), C.rope).add(rod([0.1, 2.0, 0], [1.12, 1.78, 0], 0.007), C.rope).add(rod([-0.98, 1.72, 0], [0.1, 1.95, 0], 0.007), C.rope).add(rod([-0.98, 1.72, 0], [-2.1, 0.85, 0], 0.007), C.rope);
    cannons(k, [-0.95, -0.45, 0.05, 0.55, 1.05], 0.43);
    hatch(k, 0.6);
    barrel(k, -0.42, 0.18);
    barrel(k, -0.42, -0.02, 0.9);
    return { eyes: [-1.52, 0.94, 0, 0.16], hat: [-1.82, 0.78, 0, 0.55], flag: { at: [0.1, 2.44, 0], color: C.black, size: 0.36 }, mood: { drop: 0.42, tilt: 0.42 } };
  },
  corazzata(k, L) {
    base(k, L, 0.78, 1.05);
    castle(k, -1.36, 0.72, 0.62, 0.28);
    wheel(k, -0.88, 0.5);
    mast(k, -0.42, 1.62, 0, 0.35, [{ y: 0.66, w: 0.96, h: 0.66, color: C.red, stripes: C.sail }, { y: 1.26, w: 0.64, h: 0.38 }], true);
    mast(k, 0.76, 1.45, 0, 0.32, [{ y: 0.64, w: 0.88, h: 0.6, color: C.black, skull: 1.5 }, { y: 1.17, w: 0.56, h: 0.32, color: C.red }]);
    k.add(rod([0.76, 1.66, 0], [L / 2 + 0.2, 0.86, 0], 0.007), C.rope).add(rod([-0.42, 1.84, 0], [0.76, 1.7, 0], 0.007), C.rope).add(rod([-0.42, 1.84, 0], [-1.66, 0.8, 0], 0.007), C.rope);
    cannons(k, [-0.62, -0.12, 0.38, 0.86], 0.41);
    hatch(k, 0.2);
    barrel(k, 1.18, 0.05);
    return { eyes: [-1.14, 0.87, 0, 0.15], hat: [-1.42, 0.72, 0, 0.5], flag: { at: [-0.42, 2.12, 0], color: C.black, size: 0.34 }, mood: { drop: 0.36, tilt: 0.5 } };
  },
  incrociatore(k, L) {
    base(k, L, 0.72, 0.95);
    castle(k, -0.98, 0.54, 0.54, 0.24);
    wheel(k, -0.6, 0.49);
    mast(k, 0.2, 1.55, 0, 0.32, [{ y: 0.66, w: 0.98, h: 0.7, skull: 1.7, color: C.black }, { y: 1.27, w: 0.62, h: 0.36, stripes: C.red }], true);
    k.add(rod([0.2, 1.76, 0], [L / 2 + 0.2, 0.84, 0], 0.007), C.rope).add(rod([0.2, 1.76, 0], [-1.22, 0.74, 0], 0.007), C.rope);
    // Fiocco triangolare a prua.
    const jib = new THREE.BufferGeometry();
    const v = [0.36, 1.35, 0.02, 1.44, 0.78, 0.02, 0.5, 0.62, 0.16];
    jib.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...v.slice(0, 3), ...v.slice(6, 9), ...v.slice(3, 6)], 3));
    jib.computeVertexNormals();
    k.add(jib, C.sail);
    cannons(k, [-0.42, 0.04, 0.5], 0.38);
    barrel(k, 0.66, 0.08);
    return { eyes: [-0.8, 0.83, 0, 0.14], hat: [-1.02, 0.7, 0, 0.42], flag: { at: [0.2, 2.06, 0], color: C.black, size: 0.32 }, mood: { drop: 0.5, tilt: 0.3 } };
  },
  sottomarino(k, L) {
    const len = L - 0.3;
    const body: [number, number][] = [[0, -len / 2], [0.25, -len / 2], [0.32, -len * 0.3], [0.36, 0], [0.32, len * 0.3], [0.25, len / 2], [0, len / 2]];
    k.use('matt').add(lathe(body, 28), C.wood, { r: [0, 0, HALF], p: [0, 0.06, 0] });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      k.add(tube([[-len / 2, 0.06 + Math.cos(a) * 0.25, Math.sin(a) * 0.25], [0, 0.06 + Math.cos(a) * 0.36, Math.sin(a) * 0.36], [len / 2, 0.06 + Math.cos(a) * 0.25, Math.sin(a) * 0.25]], 0.009, 10), C.dark);
    }
    k.use('metal');
    for (const [x, r] of [[-1.05, 0.285], [-0.5, 0.348], [0.5, 0.348], [1.05, 0.285]]) {
      k.add(cyl(r, r, 0.085, 26), C.iron, { p: [x, 0.06, 0], r: [0, 0, HALF] });
      for (let i = 0; i < 10; i++) k.add(ball(0.016, 6), C.gold, { p: [x, 0.06 + Math.cos((i / 10) * TAU) * r, Math.sin((i / 10) * TAU) * r] });
    }
    k.add(cyl(0.2, 0.22, 0.2, 18), C.gold, { p: [0, 0.47, 0] }).add(cyl(0.225, 0.225, 0.045, 18), C.iron, { p: [0, 0.58, 0] });
    k.add(cyl(0.05, 0.05, 0.36, 12), C.gold, { p: [-0.42, 0.58, 0] }).add(ball(0.052, 12), C.gold, { p: [-0.42, 0.76, 0] }).add(cyl(0.085, 0.05, 0.24, 14), C.gold, { p: [-0.3, 0.76, 0], r: [0, 0, -HALF] });
    k.use('gloss').add(cyl(0.066, 0.066, 0.014, 14), '#7fe3ff', { p: [-0.178, 0.76, 0], r: [0, 0, HALF] });
    for (const x of [-0.75, 0.75]) {
      k.use('metal').pair(() => ring(0.08, 0.022), C.gold, { p: [x, 0.16, 0.3], r: [-0.3, 0, 0] });
      k.use('gloss').pair(() => ball(0.072, 12), '#7fe3ff', { p: [x, 0.155, 0.27], s: [1, 1, 0.5] });
    }
    k.use('matt').add(cyl(0.09, 0.11, 0.17, 12), '#e0b57a', { p: [len / 2 + 0.06, 0.06, 0], r: [0, 0, HALF] });
    k.add(tube([[len / 2 - 0.02, 0.36, 0], [0.7, 0.5, 0.04], [0.24, 0.56, 0]], 0.012, 14), C.rope);
    skull(k, 1.22, 0.3, 0.0, 0.9, 0);
    const prop = new Kit().use('matt').add(ball(0.07, 10), C.gold);
    for (let i = 0; i < 4; i++) prop.add(box(0.04, 0.26, 0.12, 0.02), C.dark, { p: [0, Math.cos(i * HALF) * 0.15, Math.sin(i * HALF) * 0.15], r: [i * HALF, 0.5, 0] });
    return { eyes: [0.05, 0.72, 0, 0.14], hat: [-0.14, 0.62, 0, 0.38], spin: [{ kit: prop, at: [-len / 2 - 0.09, 0.06, 0], axis: 'x', speed: 5 }], mood: { drop: 0.4, tilt: 0.36 } };
  },
  motovedetta(k, L) {
    base(k, L * 0.98, 0.64, 0.85);
    mast(k, 0.2, 1.12, 0, 0.27, [{ y: 0.6, w: 0.76, h: 0.58, stripes: C.red }]);
    k.add(rod([0.2, 1.42, 0], [L / 2 + 0.18, 0.78, 0], 0.007), C.rope);
    // Forziere traboccante.
    k.use('matt').add(box(0.32, 0.17, 0.3, 0.02), C.dark, { p: [-0.42, 0.46, 0] });
    k.add(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 16, 1, false, 0, Math.PI), C.wood, { p: [-0.55, 0.6, 0], r: [0, 0, HALF + 0.75] });
    k.use('metal');
    for (const z of [-0.1, 0.1]) k.add(box(0.335, 0.18, 0.03, 0.008), C.gold, { p: [-0.42, 0.46, z] });
    for (let i = 0; i < 16; i++) k.add(cyl(0.042, 0.042, 0.014, 10), C.gold, { p: [-0.42 + Math.cos(i * 2.4) * 0.1 * Math.sqrt(i / 9), 0.56 + (i % 4) * 0.014, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i / 9)], r: [i * 0.7, 0, i * 0.4] });
    k.use('gloss').add(new THREE.OctahedronGeometry(0.05), '#ff3b6b', { p: [-0.36, 0.63, 0.06] }).add(new THREE.OctahedronGeometry(0.045), '#3bd1ff', { p: [-0.47, 0.62, -0.05] });
    k.use('matt').pair(() => rod([-0.15, 0.42, 0.3], [-0.55, 0.02, 0.5], 0.016), C.light, {});
    k.pair(() => ball(0.07, 10), C.light, { p: [-0.58, -0.02, 0.52], s: [1.3, 0.4, 0.8] });
    return { eyes: [-0.1, 0.56, 0, 0.13], hat: [0.2, 1.46, 0, 0.3], flag: { at: [0.2, 1.62, 0], color: C.black, size: 0.24 }, mood: { drop: 0.3, tilt: 0.34 } };
  },
  fregata(k, L) {
    // Zattera di tronchi con isoletta, tenda e mutandoni al vento.
    for (let i = 0; i < 6; i++) {
      const z = -0.335 + i * 0.134;
      const len = L - 0.12 - ((i * 5) % 3) * 0.13;
      const x = (((i * 7) % 3) - 1) * 0.045;
      k.use('matt').add(cyl(0.078, 0.078, len, 12), i % 2 ? C.wood : '#b4763b', { p: [x, 0.05, z], r: [0, 0, HALF] });
      k.add(cyl(0.062, 0.062, len + 0.012, 12), '#e9c38a', { p: [x, 0.05, z], r: [0, 0, HALF] }).add(cyl(0.032, 0.032, len + 0.02, 10), '#c4935a', { p: [x, 0.05, z], r: [0, 0, HALF] });
    }
    for (const x of [-1.0, 0.02, 1.0]) {
      k.add(box(0.11, 0.055, 0.86, 0.02), C.dark, { p: [x, 0.15, 0] });
      for (let i = 0; i < 6; i++) k.add(ring(0.092, 0.013), C.rope, { p: [x, 0.075, -0.335 + i * 0.134], r: [0, HALF, 0.0], s: [1, 1.15, 1] });
    }
    // Albero storto con la vela rattoppata.
    k.add(cyl(0.05, 0.075, 0.3, 10), C.dark, { p: [0.02, 0.26, 0] });
    mast(k, 0.02, 1.35, 0, 0.32, [{ y: 0.68, w: 0.98, h: 0.7, stripes: '#4aa8d8' }]);
    // Tenda.
    k.use('matt').add(cone(0.36, 0.46, 4), C.red, { p: [-0.92, 0.38, 0], r: [0, 0.785, 0], s: [1, 1, 1.05] }).add(cone(0.363, 0.12, 4), C.sail, { p: [-0.92, 0.21, 0], r: [0, 0.785, 0], s: [1, 0.4, 1.05] });
    k.add(cone(0.16, 0.24, 4), C.black, { p: [-0.8, 0.27, 0], r: [0, 0.785, 0] });
    k.add(box(0.15, 0.014, 0.13, 0.005), '#ffd84a', { p: [-0.92, 0.42, 0.155], r: [0.98, 0, 0] });
    // Isoletta con palma, noci di cocco e granchio.
    k.add(ball(0.3, 18), '#f2d79a', { p: [0.98, 0.14, 0.02], s: [1, 0.34, 0.98] });
    k.add(tube([[0.92, 0.16, 0], [1.02, 0.42, 0], [0.98, 0.7, 0], [1.06, 0.96, 0]], 0.048, 18), '#b98a55');
    for (let i = 0; i < 7; i++) k.add(ring(0.05, 0.009), '#8d6136', { p: [0.95 + 0.05 * Math.sin(i * 0.9) + i * 0.012, 0.28 + i * 0.1, 0], r: [HALF, 0.1, 0] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(tube([[1.06, 0.97, 0], [1.06 + Math.cos(a) * 0.17, 1.06, Math.sin(a) * 0.17], [1.06 + Math.cos(a) * 0.32, 0.99, Math.sin(a) * 0.32], [1.06 + Math.cos(a) * 0.38, 0.86, Math.sin(a) * 0.38]], 0.032, 12), i % 2 ? '#3f9d46' : '#5bbd55');
    }
    for (const a of [0.4, 2.4, 4.6]) k.add(ball(0.052, 10), '#6b4423', { p: [1.06 + Math.cos(a) * 0.065, 0.91, Math.sin(a) * 0.065] });
    k.use('gloss').add(ball(0.065, 12), '#ff5b3a', { p: [0.98, 0.28, 0.22], s: [1.2, 0.65, 0.9] });
    for (const d of [-1, 1]) k.add(ball(0.034, 8), '#ff5b3a', { p: [0.98 + d * 0.095, 0.3, 0.27] }).add(rod([0.98 + d * 0.025, 0.31, 0.24], [0.98 + d * 0.03, 0.37, 0.25], 0.008), '#ff5b3a').add(ball(0.014, 6), C.black, { p: [0.98 + d * 0.03, 0.375, 0.255] });
    // Cassa e barile di scorta.
    k.use('matt').add(box(0.22, 0.2, 0.22, 0.015), C.light, { p: [-0.42, 0.27, -0.2], r: [0, 0.3, 0] }).add(box(0.23, 0.03, 0.23, 0.008), C.dark, { p: [-0.42, 0.34, -0.2], r: [0, 0.3, 0] });
    return { eyes: [-0.72, 0.52, 0, 0.145], hat: [-0.92, 0.56, 0, 0.4], flag: { at: [0.02, 1.92, 0], color: '#ffffff', size: 0.3 }, mood: { drop: 0.55, tilt: -0.2, lid: '#c98f52' } };
  },
  rimorchiatore(k) {
    // Squalo con bandana, benda e pochi denti rimasti.
    const y = 0.19;
    const grey = '#6d8fae';
    const body = new THREE.SplineCurve([[0, -0.76], [0.09, -0.7], [0.21, -0.36], [0.33, 0.12], [0.31, 0.46], [0.21, 0.74], [0.08, 0.86], [0, 0.88]].map((p) => new THREE.Vector2(...(p as [number, number])))).getPoints(36).map((p): [number, number] => [Math.max(0, p.x), p.y]);
    k.use('gloss').add(lathe(body, 32), grey, { r: [0, 0, -HALF], p: [0, y, 0] });
    k.add(lathe(body, 32), '#f2f6f8', { r: [0, 0, -HALF], p: [0.015, y - 0.045, 0], s: [0.93, 0.98, 1.012] });
    const fin = (pts: [number, number][]) => {
      const s = new THREE.Shape();
      s.moveTo(...pts[0]);
      s.quadraticCurveTo(...pts[1], ...pts[2]);
      s.quadraticCurveTo(...pts[3], ...pts[4]);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.02);
    };
    k.add(fin([[0.24, 0], [0.06, 0.12], [-0.14, 0.46], [-0.1, 0.18], [-0.2, 0]]), grey, { p: [-0.08, y + 0.27, 0] });
    k.add(fin([[0.12, 0], [-0.02, 0.1], [-0.2, 0.42], [-0.12, 0.16], [-0.06, 0]]), grey, { p: [-0.66, y + 0.02, 0] }).add(fin([[0.1, 0], [0, 0.06], [-0.13, 0.26], [-0.08, 0.1], [-0.05, 0]]), grey, { p: [-0.66, y, 0], r: [Math.PI, 0, 0] });
    k.pair(() => ball(0.22, 16), grey, { p: [0.12, 0.0, 0.36], s: [0.95, 0.14, 0.62], r: [0.25, 0.55, 0] });
    for (let i = 0; i < 3; i++) k.use('matt').pair(() => box(0.014, 0.15, 0.014, 0.004), '#4b6884', { p: [0.2 - i * 0.055, y + 0.04, 0.327 - i * 0.004], r: [-0.1, 0, 0.12] });
    // Bocca con i denti superstiti, uno d'oro.
    k.use('gloss').add(ball(0.2, 20), '#7c1d2c', { p: [0.62, y - 0.075, 0], s: [1.22, 0.4, 1.36], r: [0, 0, 0.1] });
    for (const [x, z, c] of [[0.81, 0.12, '#ffffff'], [0.855, 0.0, C.gold], [0.67, 0.235, '#ffffff'], [0.53, 0.262, '#ffffff'], [0.77, -0.17, '#ffffff']] as const) k.add(cone(0.04, 0.11, 6), c, { p: [x, y - 0.05, z], r: [Math.PI, 0, 0] });
    // Bandana a pois e benda sull'occhio.
    k.use('matt').add(dome(0.36, 26), C.red, { p: [0.27, y + 0.05, 0], s: [0.8, 0.98, 0.98] }).add(ring(0.357, 0.028), '#a92a1e', { p: [0.27, y + 0.055, 0], r: [HALF, 0, 0], s: [0.8, 0.985, 1] });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const q = 0.34 * Math.sqrt((i + 1) / 12);
      k.add(ball(0.024, 8), '#ffffff', { p: [0.27 + Math.cos(a) * q * 0.8, y + 0.05 + 0.353 * Math.sqrt(1 - (q / 0.36) ** 2), Math.sin(a) * q * 0.98], s: [1, 0.5, 1] });
    }
    k.add(ball(0.055, 10), C.red, { p: [-0.03, y + 0.24, 0.16] }).add(cone(0.05, 0.2, 8), C.red, { p: [-0.13, y + 0.23, 0.2], r: [0.4, 0, HALF - 0.5] }).add(cone(0.045, 0.17, 8), C.red, { p: [-0.12, y + 0.33, 0.14], r: [0, 0, HALF + 0.3] });
    k.use('toy').add(ball(0.152, 18), C.black, { p: [0.51, y + 0.42, -0.138] });
    k.add(tube([[0.55, y + 0.54, -0.1], [0.42, y + 0.56, 0.06], [0.22, y + 0.38, 0.22]], 0.012, 12), C.black);
    return { eyes: [0.5, y + 0.42, 0, 0.14], hat: [0.24, y + 0.42, 0, 0.42], mood: { drop: 0.32, tilt: 0.45, lid: grey } };
  },
  scialuppa(k) {
    // Bomba con la miccia accesa: galleggia, ma non chiedere come.
    k.use('gloss').add(ball(0.355, 32), '#38343f', { p: [0, 0.17, 0] });
    k.use('metal').add(cyl(0.115, 0.135, 0.1, 20), C.iron, { p: [-0.1, 0.52, 0], r: [0, 0, 0.28] }).add(ring(0.115, 0.018), C.gold, { p: [-0.115, 0.565, 0], r: [HALF, -0.28, 0] });
    k.use('matt').add(ring(0.345, 0.075), C.rope, { p: [0, 0.03, 0], r: [HALF, 0, 0] });
    for (let i = 0; i < 16; i++) k.add(ring(0.079, 0.012), '#b99a63', { p: [Math.cos((i / 16) * TAU) * 0.345, 0.03, Math.sin((i / 16) * TAU) * 0.345], r: [0.5, -(i / 16) * TAU, 0] });
    k.add(tube([[-0.12, 0.56, 0], [-0.2, 0.7, 0.03], [-0.13, 0.82, 0.05], [-0.03, 0.86, 0.02]], 0.022, 18), '#e9d3a0');
    // Scintilla.
    k.light(ball(0.05, 10), '#fff2b0', { p: [0.0, 0.87, 0.02] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.light(cone(0.02, 0.1, 6), i % 2 ? '#ffb02e' : '#ff6a2a', { p: [Math.cos(a) * 0.075, 0.87 + Math.sin(a) * 0.075, 0.02], r: [0, 0, a - HALF] });
    }
    skull(k, 0.335, 0.16, 0, 0.85, 0);
    skull(k, 0.05, 0.2, 0.34, 0.85, -HALF);
    return { eyes: [0.14, 0.52, 0, 0.125], hat: [-0.12, 0.56, 0, 0.32], mood: { drop: 0.1, tilt: -0.3, lid: '#57515f' } };
  },
  canotto(k) {
    // Forziere con i denti: mangia monete e non dà resto.
    const band = (x: number) => k.use('metal').add(box(0.55, 0.33, 0.05, 0.012), C.gold, { p: [0, 0.09, x] });
    k.use('matt').add(box(0.53, 0.31, 0.66, 0.03), C.wood, { p: [0, 0.09, 0] });
    for (const y of [0.02, 0.13]) k.add(box(0.538, 0.012, 0.664, 0.004), C.dark, { p: [0, y, 0] });
    band(-0.22);
    band(0.22);
    k.use('metal').add(box(0.55, 0.045, 0.68, 0.012), C.gold, { p: [0, 0.23, 0] });
    k.use('matt').add(box(0.47, 0.02, 0.6, 0.006), '#5a1420', { p: [0, 0.25, 0] });
    // Coperchio aperto, incernierato dietro.
    const lid = (g: THREE.BufferGeometry) => g.translate(0.265, 0, 0).rotateZ(0.72).translate(-0.265, 0.27, 0);
    const vault = (r: number, len: number) => new THREE.CylinderGeometry(r, r, len, 22, 1, false, HALF, Math.PI).rotateX(HALF);
    k.add(lid(vault(0.265, 0.66)), C.wood).add(lid(box(0.5, 0.03, 0.63, 0.008)), '#7c1d2c');
    for (const z of [-0.22, 0.22]) k.add(lid(vault(0.275, 0.05).translate(0, 0, z)), C.gold, {}, 'metal');
    for (const z of [-0.33, 0.33]) k.add(lid(vault(0.272, 0.03).translate(0, 0, z)), C.gold, {}, 'metal');
    k.use('gloss');
    for (let i = 0; i < 6; i++) {
      const z = -0.26 + i * 0.104;
      k.add(lid(cone(0.04, 0.12, 6).rotateX(Math.PI).translate(0.225, -0.06, z)), C.bone);
      if (i !== 2) k.add(cone(0.036, 0.1, 6), C.bone, { p: [0.225, 0.3, z + 0.045] });
    }
    // Lingua e monete.
    k.add(tube([[-0.08, 0.29, 0.03], [0.14, 0.32, 0.03], [0.3, 0.27, 0.04], [0.36, 0.12, 0.05]], 0.062, 18), '#ff6a86').add(ball(0.063, 12), '#ff6a86', { p: [0.36, 0.12, 0.05] });
    k.use('metal');
    for (let i = 0; i < 18; i++) k.add(cyl(0.045, 0.045, 0.014, 12), C.gold, { p: [-0.1 + Math.cos(i * 2.4) * 0.035 * Math.sqrt(i), 0.275 + (i % 5) * 0.015, Math.sin(i * 2.4) * 0.055 * Math.sqrt(i)], r: [i * 0.7, 0, i * 0.4] });
    k.use('gloss').add(new THREE.OctahedronGeometry(0.05), '#3bd1ff', { p: [-0.02, 0.36, -0.16] }).add(new THREE.OctahedronGeometry(0.045), '#6dff8f', { p: [-0.06, 0.36, 0.17] });
    k.use('metal').add(ring(0.045, 0.015), C.iron, { p: [0, 0.12, 0.35] });
    return { eyes: [0.0, 0.71, 0, 0.125], hat: [-0.2, 0.66, 0, 0.34], mood: { drop: 0.36, tilt: 0.5, lid: C.wood } };
  },
};
