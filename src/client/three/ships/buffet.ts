import * as THREE from 'three';
import { Kit, ball, box, cone, cyl, dome, lathe, pill, ring, rod, tube, type V3 } from '../kit';
import { HALF, TAU, type Fleet } from './types';

const C = { crust: '#c97a2b', toast: '#e29a45', bread: '#f0b866', soft: '#ffe6b5', lettuce: '#7ac943', leaf2: '#a4dc5f', tomato: '#e63b2e', pulp: '#ff8b73', ham: '#ff9aa2', cheese: '#ffcf33', mozz: '#fff3d0', pick: '#d9ab6a', plum: '#4e2476', leaf: '#4c9a3a', olive: '#7f9c2c', mustard: '#ffc917', sausage: '#c5402c' };

/** Foglio con il bordo ondulato: insalata, formaggio, prosciutto. */
function wavy(len: number, w: number, waves: number, amp: number, droop = 0): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(len, 0.03, w, 56, 1, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / len;
    const z = pos.getZ(i) / (w / 2);
    const edge = Math.max(Math.abs(z), Math.abs(x * 2) ** 6);
    const wob = Math.sin(x * Math.PI * 2 * waves + z * 1.3);
    pos.setY(i, pos.getY(i) + wob * amp * edge * edge - droop * edge ** 3);
    pos.setZ(i, pos.getZ(i) * (1 + 0.05 * Math.sin(x * Math.PI * 2 * waves * 1.7)));
  }
  geo.computeVertexNormals();
  return geo;
}

const slice = (k: Kit, x: number, y: number, z: number, r: number, tilt = 0) => {
  k.use('gloss').add(cyl(r, r, 0.05, 24), C.tomato, { p: [x, y, z], r: [0, 0, tilt] }).add(cyl(r * 0.84, r * 0.84, 0.056, 22), C.pulp, { p: [x, y, z], r: [0, 0, tilt] });
};

const seeds = (k: Kit, n: number, at: (i: number) => { p: V3; r: V3 }) => {
  k.use('matt');
  for (let i = 0; i < n; i++) k.add(ball(0.026, 7), '#fff6dc', { ...at(i), s: [1.5, 0.55, 0.85] });
};

const stick = (k: Kit, x: number, y: number, top: string) => {
  k.use('matt').add(cyl(0.016, 0.016, 0.66, 8), C.pick, { p: [x, y + 0.2, 0] });
  k.use('gloss').add(ball(0.1, 16), C.olive, { p: [x, y + 0.24, 0], s: [1, 1.2, 1] }).add(ball(0.036, 10), C.tomato, { p: [x, y + 0.355, 0] });
  k.use('matt').add(ball(0.045, 10), top, { p: [x, y + 0.54, 0] });
};

/** Pallina di gelato con la sbavatura irregolare alla base. */
const scoop = (k: Kit, p: V3, r: number, color: string) => {
  k.use('matt').add(ball(r, 26), color, { p });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    k.add(ball(r * (0.2 + 0.05 * Math.sin(i * 2.7)), 10), color, { p: [p[0] - r * 0.42, p[1] + Math.cos(a) * r * 0.86, p[2] + Math.sin(a) * r * 0.86] });
  }
};

export const buffet: Fleet = {
  ammiraglia(k, L) {
    // Filone imbottito.
    const n = L - 0.8;
    k.use('matt').add(pill(0.37, n), C.toast, { r: [0, 0, HALF], p: [0, 0.03, 0], s: [0.62, 1, 1] });
    k.add(box(n + 0.42, 0.03, 0.66, 0.012), C.soft, { p: [0, 0.2, 0] });
    k.use('gloss').add(wavy(L - 0.4, 0.94, 8, 0.075, 0.05), C.lettuce, { p: [0, 0.27, 0] }).add(wavy(L - 0.55, 0.88, 6.5, -0.07, 0.03), C.leaf2, { p: [0.03, 0.3, 0] });
    for (let i = 0; i < 7; i++) slice(k, -1.78 + i * 0.59, 0.345, (i % 2 ? 1 : -1) * 0.09, 0.31, 0.06);
    k.add(wavy(L - 0.7, 0.86, 5, 0.03, 0.1), C.ham, { p: [0, 0.42, 0] });
    for (let i = 0; i < 6; i++) k.add(wavy(0.56, 0.56, 0.5, 0.01, 0.12), C.cheese, { p: [-1.6 + i * 0.64, 0.46, 0], r: [0, 0.785, 0] });
    k.use('matt').add(box(n + 0.38, 0.03, 0.64, 0.012), C.soft, { p: [0, 0.475, 0] });
    k.add(pill(0.35, n), C.toast, { r: [0, 0, HALF], p: [0, 0.5, 0], s: [0.74, 1, 1] });
    for (let i = 0; i < 7; i++) k.add(tube([[-1.72 + i * 0.52, 0.688, 0.2], [-1.6 + i * 0.52, 0.762, 0], [-1.48 + i * 0.52, 0.688, -0.2]], 0.034, 12), C.soft);
    seeds(k, 46, (i) => {
      const a = ((i * 0.618) % 1) * 1.9 - 0.95;
      return { p: [-1.95 + (i / 45) * 3.9, 0.5 + Math.cos(a) * 0.262, Math.sin(a) * 0.353], r: [a, i * 1.7, 0] };
    });
    stick(k, -1.3, 0.74, C.tomato);
    stick(k, 1.42, 0.74, C.mustard);
    return { eyes: [0.62, 0.86, 0, 0.175], hat: [0.16, 0.76, 0, 0.65], flag: { at: [-1.3, 1.22, 0], color: C.tomato, size: 0.34 }, mood: { drop: 0.45, tilt: -0.08 } };
  },
  corazzata(k, L) {
    // Hot dog in vaschetta di carta.
    const n = L - 0.95;
    k.use('matt').add(new THREE.CylinderGeometry(0.44, 0.44, L - 0.35, 4, 1, true, 0, Math.PI), '#ffffff', { p: [0, 0.18, 0], r: [0, 0, -HALF], s: [0.5, 1, 1] });
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) k.add(cone(0.075, 0.1, 4), i % 2 ? C.tomato : '#ffffff', { p: [-1.6 + i * 0.213, 0.2, s * 0.42], r: [s * 0.35, 0, 0], s: [1.35, 1, 0.3] });
    k.pair(() => pill(0.235, n), C.toast, { r: [0, 0, HALF], p: [0, 0.15, 0.205], s: [1.15, 1, 0.92] });
    k.add(pill(0.17, n - 0.1), C.soft, { r: [0, 0, HALF], p: [0, 0.17, 0] });
    k.use('gloss').add(tube([[-L / 2 + 0.2, 0.4, 0], [-1, 0.33, 0], [0, 0.31, 0], [1, 0.33, 0], [L / 2 - 0.2, 0.4, 0]], 0.19, 40), C.sausage);
    for (const s of [-1, 1]) k.add(ball(0.19, 18), C.sausage, { p: [s * (L / 2 - 0.2), 0.4, 0] }).add(ball(0.045, 10), '#8f2a1b', { p: [s * (L / 2 - 0.02), 0.43, 0] });
    for (let i = 0; i < 9; i++) k.use('matt').add(ring(0.191, 0.011, 2.0), '#8a2b1c', { p: [-1.32 + i * 0.33, 0.325 + 0.02 * Math.abs(i - 4) * 0.4, 0], r: [0.57, HALF - 0.5, 0] });
    const zig: V3[] = Array.from({ length: 38 }, (_, i) => [-1.4 + i * 0.0757, 0.52 + 0.03 * Math.abs(i / 18.5 - 1) ** 2, (i % 2 ? 1 : -1) * 0.11]);
    k.use('gloss').add(tube(zig, 0.034, 220), C.mustard);
    for (let i = 0; i < 20; i++) k.add(box(0.05, 0.035, 0.045, 0.01), i % 3 ? '#8fce4a' : '#ffffff', { p: [-1.35 + i * 0.142, 0.4, (i % 2 ? 1 : -1) * 0.17], r: [i, i * 2, 0] });
    seeds(k, 30, (i) => {
      const s = i % 2 ? 1 : -1;
      const a = 0.35 + ((i * 0.618) % 1) * 0.7;
      return { p: [-1.35 + (i / 29) * 2.7, 0.15 + Math.cos(a) * 0.268, s * (0.205 + Math.sin(a) * 0.215)], r: [s * a, i * 1.9, 0] };
    });
    return { eyes: [1.08, 0.64, 0, 0.16], hat: [0.72, 0.54, 0, 0.5], flag: { at: [-1.35, 1.0, 0], color: C.mustard, size: 0.3 }, mood: { drop: 0.2, tilt: 0.2, lid: '#a8331f' } };
  },
  incrociatore(k, L) {
    // Trancio di pizza che fila.
    const s = new THREE.Shape();
    s.moveTo(L / 2, 0);
    s.quadraticCurveTo(L / 2 - 0.1, 0.09, -L / 2 + 0.2, 0.44);
    s.quadraticCurveTo(-L / 2 + 0.1, 0, -L / 2 + 0.2, -0.44);
    s.quadraticCurveTo(L / 2 - 0.1, -0.09, L / 2, 0);
    const slab = (d: number, b = 0.03) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 16 }).rotateX(-HALF);
    k.use('matt').add(slab(0.13), C.toast, { p: [0, 0.03, 0] }).add(slab(0.02), C.crust, { p: [0, 0.0, 0], s: [0.985, 1, 0.97] });
    k.use('gloss').add(slab(0.03), C.tomato, { p: [0.01, 0.185, 0], s: [0.965, 1, 0.94] }).add(slab(0.03, 0.028), C.cheese, { p: [0.03, 0.225, 0], s: [0.93, 1, 0.87] });
    // Mozzarella sciolta e gocce sui bordi.
    for (const [x, z, r] of [[-0.62, -0.05, 0.17], [0.12, 0.09, 0.13], [-0.2, -0.17, 0.12], [0.62, 0.0, 0.1]]) k.add(ball(r, 16), C.mozz, { p: [x, 0.275, z], s: [1.25, 0.22, 1] });
    for (const [x, h] of [[-0.9, 0.2], [-0.52, 0.12], [-0.14, 0.24], [0.26, 0.13], [0.6, 0.18]]) {
      const z = 0.405 * ((L / 2 - x) / (L - 0.2)) + 0.03;
      k.pair(() => pill(0.05, h), C.cheese, { p: [x, 0.26 - h / 2 - 0.03, z] });
    }
    k.add(tube([[L / 2 - 0.05, 0.22, 0], [L / 2 + 0.05, 0.16, 0], [L / 2 + 0.07, 0.0, 0]], 0.04, 10), C.cheese);
    // Cornicione con bolle tostate.
    k.use('matt').add(tube([[-L / 2 + 0.24, 0.17, -0.35], [-L / 2 + 0.12, 0.2, -0.17], [-L / 2 + 0.1, 0.2, 0], [-L / 2 + 0.12, 0.2, 0.17], [-L / 2 + 0.24, 0.17, 0.35]], 0.155, 28), C.toast).pair(() => ball(0.155, 14), C.toast, { p: [-L / 2 + 0.24, 0.17, 0.35] });
    for (const [z, y, r] of [[-0.3, 0.31, 0.07], [-0.08, 0.33, 0.09], [0.16, 0.32, 0.06], [0.33, 0.29, 0.08]]) k.add(ball(r, 12), C.crust, { p: [-L / 2 + 0.13, y, z], s: [1.1, 0.5, 1] });
    for (const [x, z] of [[-0.82, 0.2], [-0.62, -0.24], [-0.18, 0.11], [0.42, -0.02]]) {
      k.use('gloss').add(lathe([[0, 0], [0.13, 0], [0.145, 0.045], [0.12, 0.05], [0.1, 0.028], [0, 0.02]], 22), '#c2342b', { p: [x, 0.27, z] });
      for (const a of [0.4, 2.3, 4.4]) k.add(ball(0.018, 6), '#ff9c84', { p: [x + Math.cos(a) * 0.06, 0.298, z + Math.sin(a) * 0.06], s: [1, 0.5, 1] });
    }
    for (const [x, z, a] of [[-0.42, 0.2, 0.4], [0.14, -0.12, -0.7], [-0.9, -0.12, 1.4]]) {
      k.use('gloss').add(ball(0.12, 14), C.leaf, { p: [x, 0.32, z], s: [1.35, 0.22, 0.72], r: [0.15, a, 0.18] }).add(rod([x - Math.cos(a) * 0.13, 0.33, z + Math.sin(a) * 0.13], [x + Math.cos(a) * 0.13, 0.355, z - Math.sin(a) * 0.13], 0.008), '#7dc065');
    }
    for (const [x, z] of [[0.1, 0.1], [-0.4, -0.08], [0.78, 0.02]]) k.add(ring(0.045, 0.022), '#2c2433', { p: [x, 0.31, z], r: [HALF, 0, 0] });
    return { eyes: [-0.3, 0.5, 0, 0.155], hat: [-1.24, 0.38, 0, 0.5], mood: { drop: 0.3, tilt: -0.2, lid: C.cheese } };
  },
  sottomarino(k, L) {
    // Melanzana sommergibile.
    const y = 0.1;
    const r: [number, number][] = [[0, -L / 2 + 0.25], [0.2, -L / 2 + 0.28], [0.27, -0.6], [0.33, 0.1], [0.4, 0.7], [0.32, 1.12], [0.14, L / 2 - 0.1], [0, L / 2 - 0.07]];
    k.use('gloss').add(lathe(new THREE.SplineCurve(r.map((p) => new THREE.Vector2(...p))).getPoints(36).map((p) => [Math.max(0, p.x), p.y]), 34), C.plum, { r: [0, 0, -HALF], p: [0, y, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const at = (x: number, rad: number, t = a): V3 => [x, y + Math.cos(t) * rad, Math.sin(t) * rad];
      k.use('matt').add(tube([at(-L / 2 + 0.24, 0.13), at(-L / 2 + 0.42, 0.24), at(-L / 2 + 0.68, 0.285), at(-L / 2 + 0.92, 0.33, a + 0.06)], 0.05, 14), C.leaf).add(cone(0.05, 0.12, 8), C.leaf, { p: at(-L / 2 + 0.96, 0.335, a + 0.06), r: [0, 0, -HALF + 0.2] });
    }
    k.add(ball(0.2, 14), C.leaf, { p: [-L / 2 + 0.3, y, 0], s: [0.7, 1, 1] }).add(tube([[-L / 2 + 0.24, y, 0], [-L / 2 + 0.04, y + 0.06, 0], [-L / 2 - 0.02, y + 0.24, 0]], 0.055, 12), '#3f8230').add(ball(0.06, 10), '#6fb055', { p: [-L / 2 - 0.02, y + 0.25, 0], s: [1, 0.5, 1] });
    // Torretta di zucchina e periscopio di cannuccia.
    k.use('matt').add(cyl(0.2, 0.22, 0.2, 22), '#3c8a34', { p: [0.05, 0.48, 0] });
    for (let i = 0; i < 9; i++) k.add(box(0.03, 0.2, 0.02, 0.006), '#8fce5a', { p: [0.05 + Math.cos((i / 9) * TAU) * 0.208, 0.48, Math.sin((i / 9) * TAU) * 0.208], r: [0, -(i / 9) * TAU + HALF, 0] });
    k.add(cyl(0.195, 0.2, 0.035, 22), '#e8f5c0', { p: [0.05, 0.592, 0] });
    for (let i = 0; i < 6; i++) k.add(ball(0.02, 6), '#fffbe0', { p: [0.05 + Math.cos(i * 1.05) * 0.11, 0.612, Math.sin(i * 1.05) * 0.11], s: [1.4, 0.4, 0.9], r: [0, -i * 1.05, 0] });
    for (let i = 0; i < 8; i++) k.add(cyl(0.031, 0.031, 0.055, 12), i % 2 ? '#ffffff' : C.tomato, { p: [-0.05, 0.62 + i * 0.055, 0] });
    for (let i = 0; i < 4; i++) k.add(cyl(0.031, 0.031, 0.055, 12), i % 2 ? C.tomato : '#ffffff', { p: [-0.02 + i * 0.053, 1.05 + i * 0.012, 0], r: [0, 0, -HALF + 0.2] });
    // Oblò a rondella di cipolla e pinne di peperone.
    for (const x of [-0.42, 0.0, 0.42]) {
      const rad = 0.29 + (x + 0.42) * 0.09;
      k.use('gloss').pair(() => ring(0.085, 0.024), '#fff2fb', { p: [x, y + 0.12, rad - 0.01], r: [-0.4, 0, 0] }).pair(() => ball(0.075, 12), '#ffd9f2', { p: [x, y + 0.115, rad - 0.035], s: [1, 1, 0.5] });
    }
    k.use('gloss').pair(() => ball(0.16, 12), C.tomato, { p: [0.92, y - 0.02, 0.36], s: [1.3, 0.25, 0.7], r: [0.2, 0.4, 0] }).pair(() => ball(0.14, 12), C.tomato, { p: [-0.72, y, 0.32], s: [1.3, 0.25, 0.8], r: [0.2, 0.5, 0] });
    return { eyes: [0.6, 0.62, 0, 0.16], hat: [0.05, 0.62, 0, 0.4], mood: { drop: 0.55, tilt: 0.15, lid: '#6d3a9c' } };
  },
  motovedetta(k) {
    // Cono a tre gusti.
    const y = 0.17;
    k.use('matt').add(cone(0.36, 1.08, 28), '#e3a350', { p: [-0.36, y, 0], r: [0, 0, HALF] });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      for (const twist of [-0.9, 0.9]) k.add(tube([0, 0.33, 0.66, 1].map((t): V3 => [0.17 - t * 0.98, y + Math.cos(a + twist * t) * (0.362 * (1 - t * 0.9)), Math.sin(a + twist * t) * (0.362 * (1 - t * 0.9))]), 0.011, 14), '#b8742c');
    }
    k.add(ring(0.355, 0.045), '#d08c3c', { p: [0.16, y, 0], r: [0, HALF, 0] });
    scoop(k, [0.36, y + 0.04, -0.06], 0.345, '#ff9ec4');
    scoop(k, [0.6, 0.3, 0.1], 0.26, '#b8e986');
    scoop(k, [0.27, 0.53, 0.0], 0.27, '#7b4a2b');
    // Cioccolato colato, codette, ciliegia e cialda.
    k.use('gloss').add(ball(0.2, 18), '#4a2413', { p: [0.24, 0.7, 0], s: [1.15, 0.55, 1.15] });
    for (let i = 0; i < 7; i++) k.add(pill(0.036, 0.05 + 0.05 * (i % 3)), '#4a2413', { p: [0.24 + Math.cos(i * 0.9) * 0.225, 0.64 - 0.02 * (i % 3), Math.sin(i * 0.9) * 0.225] });
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const h = -0.1 + ((i * 0.618) % 1) * 0.75;
      const q = Math.sqrt(1 - h * h) * 0.352;
      k.add(pill(0.013, 0.045), ['#ff4f7b', '#4fc3ff', '#ffe14f', '#ffffff'][i % 4], { p: [0.36 + Math.cos(a) * q, y + 0.04 + h * 0.352, -0.06 + Math.sin(a) * q], r: [a, a, 0] });
    }
    k.add(ball(0.082, 16), '#e01f35', { p: [0.2, 0.86, 0] }).use('matt').add(tube([[0.2, 0.93, 0], [0.17, 1.04, 0.01], [0.09, 1.1, 0.03]], 0.01, 8), '#4c7a2c');
    k.add(cyl(0.035, 0.035, 0.44, 12), '#d99a4e', { p: [-0.02, 0.76, -0.12], r: [0.25, 0, 0.75] });
    for (let i = 0; i < 4; i++) k.add(ring(0.036, 0.007), '#8c4f1f', { p: [-0.12 + i * 0.06, 0.86 - i * 0.055, -0.147 + i * 0.012], r: [HALF - 0.25, 0.75, 0] });
    return { eyes: [0.48, 0.65, 0, 0.145], hat: [0.18, 0.82, 0, 0.42], mood: { drop: 0.18, tilt: -0.25, lid: '#7b4a2b' } };
  },
  fregata(k, L) {
    // Spiedino adagiato su una piadina.
    k.use('matt').add(pill(0.4, L - 0.98), C.bread, { r: [0, 0, HALF], p: [0, 0.02, 0], s: [0.17, 1, 1] });
    for (let i = 0; i < 16; i++) k.add(ball(0.05 + (i % 3) * 0.018, 10), C.crust, { p: [-1.12 + i * 0.15, 0.072, (i % 2 ? 1 : -1) * (0.2 + (i % 4) * 0.045)], s: [1.2, 0.3, 0.9] });
    k.use('gloss').add(wavy(L - 0.42, 0.8, 6.5, 0.06, 0.02), C.lettuce, { p: [0, 0.13, 0] });
    const y = 0.34;
    k.use('matt').add(rod([-L / 2 + 0.02, y, 0], [L / 2 - 0.1, y, 0], 0.028, 0.026, 10), C.pick).add(cone(0.03, 0.14, 10), C.pick, { p: [L / 2 - 0.04, y, 0], r: [0, 0, -HALF] }).add(ring(0.075, 0.022), C.pick, { p: [-L / 2 + 0.03, y, 0] });
    const meat = (x: number, a: number) => {
      k.use('matt').add(box(0.34, 0.38, 0.42, 0.11), '#a8623a', { p: [x, y, 0], r: [a, 0, 0] });
      for (const dx of [-0.085, 0, 0.085]) k.add(box(0.03, 0.39, 0.43, 0.012), '#6b3719', { p: [x + dx, y + 0.002, 0], r: [a, 0, 0], s: [1, 0.99, 0.96] });
    };
    const pepper = (x: number, c: string, a: number) => k.use('gloss').add(box(0.1, 0.44, 0.46, 0.048), c, { p: [x, y, 0], r: [a, 0.08, 0] }).add(box(0.05, 0.38, 0.4, 0.024), '#fff1c9', { p: [x + 0.035, y, 0], r: [a, 0.08, 0] });
    const zucchini = (x: number) => {
      k.use('gloss').add(cyl(0.215, 0.215, 0.12, 26), '#3c8a34', { p: [x, y, 0], r: [0, 0, HALF] }).add(cyl(0.19, 0.19, 0.128, 26), '#e8f5c0', { p: [x, y, 0], r: [0, 0, HALF] });
      for (let i = 0; i < 7; i++) k.add(ball(0.018, 6), '#fffbe0', { p: [x + 0.064, y + Math.cos(i * 0.9) * 0.1, Math.sin(i * 0.9) * 0.1] });
    };
    const onion = (x: number) => {
      for (const [r, d] of [[0.21, 0], [0.16, 0.02], [0.11, 0.04]]) k.use('gloss').add(dome(r, 22), d ? '#fbeefb' : '#c874b5', { p: [x + d - 0.04, y, 0], r: [0, 0, -HALF], s: [1, 0.5, 1] });
    };
    pepper(-1.13, C.tomato, 0.2);
    meat(-0.88, 0.12);
    onion(-0.63);
    zucchini(-0.5);
    k.use('gloss').add(ball(0.215, 22), C.tomato, { p: [-0.23, y, 0] }).add(ball(0.05, 10), C.leaf, { p: [-0.21, y + 0.21, 0], s: [1.6, 0.4, 1.6] });
    pepper(0.03, C.mustard, -0.15);
    meat(0.29, -0.1);
    pepper(0.54, C.lettuce, 0.25);
    onion(0.68);
    zucchini(0.82);
    k.use('gloss').add(ball(0.17, 20), C.tomato, { p: [1.03, y, 0] });
    // Rosmarino e salsa.
    for (let i = 0; i < 8; i++) k.use('matt').add(rod([-1.1 + i * 0.29, 0.17, 0.33], [-1.06 + i * 0.29, 0.21, 0.39], 0.013), C.leaf);
    k.use('gloss').add(tube(Array.from({ length: 16 }, (_, i): V3 => [-1.0 + i * 0.125, y + 0.215 + (i % 2) * 0.012, (i % 2 ? 1 : -1) * 0.1]), 0.022, 90), '#fff6dc');
    return { eyes: [0.36, 0.68, 0, 0.15], hat: [-0.23, 0.56, 0, 0.42], flag: { at: [-1.13, 1.0, 0], color: C.tomato, size: 0.26 }, mood: { drop: 0.42, tilt: 0.42, lid: '#a8623a' } };
  },
  rimorchiatore(k) {
    // Fetta d'anguria con l'ombrellino da aperitivo.
    const y = 0.32;
    const rind = () => new THREE.SphereGeometry(1, 40, 16, 0, TAU, HALF, HALF);
    k.use('gloss').add(rind(), '#2f8a3c', { p: [0, y, 0], s: [0.86, 0.47, 0.42] });
    for (let i = 0; i < 9; i++) {
      const u = -0.8 + i * 0.2;
      const w = Math.sqrt(1 - u * u);
      const pts = Array.from({ length: 11 }, (_, j): V3 => {
        const a = (j / 10) * Math.PI;
        return [0.868 * (u + 0.03 * Math.sin(j * 1.9 + i)), y - Math.sin(a) * w * 0.476, Math.cos(a) * w * 0.426];
      });
      k.add(tube(pts, 0.021, 22), '#8ed15a');
    }
    k.add(cyl(1, 1, 0.05, 44), '#e6f7c4', { p: [0, y, 0], s: [0.862, 1, 0.422] }).add(cyl(0.99, 1, 0.05, 44), '#ff4f5e', { p: [0, y + 0.035, 0], s: [0.79, 1, 0.36] }).add(ball(1, 34), '#ff5c69', { p: [0, y + 0.05, 0], s: [0.77, 0.045, 0.345] });
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4;
      const q = Math.sqrt((i + 1) / 21) * 0.88;
      k.add(ball(0.026, 8), '#2a1d2b', { p: [Math.cos(a) * q * 0.77, y + 0.062 + 0.042 * Math.sqrt(1 - q * q), Math.sin(a) * q * 0.345], s: [1.5, 0.5, 0.85], r: [0, i * 1.3, 0] });
    }
    // Morso sul bordo.
    for (const [x, z] of [[-0.72, 0.2], [-0.6, 0.29], [-0.8, 0.08]]) k.use('matt').add(ball(0.085, 14), '#ffd3cf', { p: [x, y + 0.05, z], s: [1, 0.35, 1] });
    // Ombrellino.
    k.add(rod([-0.24, y + 0.04, 0], [-0.33, 1.12, 0], 0.017, 0.015, 8), C.pick);
    for (let i = 0; i < 10; i++) k.use('matt').add(new THREE.ConeGeometry(0.4, 0.2, 3, 1, false, (i / 10) * TAU, TAU / 10), i % 2 ? '#ffffff' : ['#3bb8ff', '#ff5ea0'][(i / 2) % 2], { p: [-0.322, 1.02, 0], r: [0, 0, 0.085] });
    k.add(ball(0.035, 10), C.mustard, { p: [-0.332, 1.14, 0] });
    k.use('gloss').add(ball(0.075, 14), '#e01f35', { p: [-0.02, y + 0.15, -0.16] }).add(ball(0.075, 14), '#e01f35', { p: [0.1, y + 0.15, -0.2] });
    k.use('matt').add(tube([[-0.02, y + 0.21, -0.16], [0.03, y + 0.34, -0.17], [0.08, y + 0.36, -0.18]], 0.009, 8), C.leaf).add(tube([[0.1, y + 0.21, -0.2], [0.1, y + 0.32, -0.19], [0.08, y + 0.36, -0.18]], 0.009, 8), C.leaf);
    return { eyes: [0.38, y + 0.24, 0, 0.155], hat: [0.1, y + 0.16, 0, 0.45], mood: { drop: 0.26, tilt: -0.2, lid: '#ff7f88' } };
  },
  scialuppa(k) {
    // Nigiri al salmone con la cintura di alga e le bacchette come remi.
    k.use('matt').add(box(0.68, 0.27, 0.42, 0.125), '#fffdf4', { p: [0, 0.1, 0] });
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const h = -0.08 + ((i * 0.618) % 1) * 0.24;
      k.add(ball(0.02, 6), i % 3 ? '#ffffff' : '#f3efdf', { p: [Math.cos(a) * 0.335, 0.1 + h, Math.sin(a) * 0.215], r: [a, i, 0.6], s: [1, 1.7, 1] });
    }
    const fish = wavy(0.76, 0.46, 0.5, 0.012, 0.045);
    k.use('gloss').add(fish, '#ff8455', { p: [0, 0.27, 0], s: [1, 2.4, 1] });
    for (let i = 0; i < 6; i++) k.add(tube([[-0.31 + i * 0.115, 0.23, 0.2], [-0.25 + i * 0.115, 0.318, 0.06], [-0.25 + i * 0.115, 0.318, -0.06], [-0.31 + i * 0.115, 0.23, -0.2]], 0.013, 14), '#ffd2b8');
    k.use('matt').add(box(0.15, 0.4, 0.475, 0.05), '#24382f', { p: [-0.1, 0.12, 0] });
    for (let i = 0; i < 7; i++) k.use('gloss').add(ball(0.036, 10), '#ff5b2a', { p: [-0.29 + Math.cos(i * 1.05) * (i ? 0.055 : 0), 0.36 + (i ? 0 : 0.035), Math.sin(i * 1.05) * (i ? 0.055 : 0)] });
    k.use('matt').add(ball(0.055, 12), '#9ccc4a', { p: [0.31, 0.32, -0.12], s: [1, 0.75, 1] });
    k.pair(() => rod([-0.3, 0.34, 0.12], [0.26, -0.04, 0.39], 0.018, 0.012, 8), '#c4412f', {});
    return { eyes: [0.14, 0.42, 0, 0.125], hat: [-0.09, 0.34, 0, 0.36], mood: { drop: 0.56, tilt: 0.1, lid: '#ff9f78' } };
  },
  canotto(k) {
    // Ciambella glassata che fa il salvagente.
    k.use('matt').add(ring(0.245, 0.155), '#e0a052', { p: [0, 0.08, 0], r: [HALF, 0, 0], s: [1, 1, 0.92] });
    k.add(ring(0.245, 0.157), '#f7d79b', { p: [0, 0.055, 0], r: [HALF, 0, 0], s: [1.006, 1.006, 0.3] });
    k.use('gloss').add(ring(0.243, 0.15), '#ff7fb4', { p: [0, 0.125, 0], r: [HALF, 0, 0], s: [1.03, 1.03, 0.92] });
    // Glassa che cola.
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU;
      const d = 0.03 + 0.035 * ((i * 5) % 3);
      k.add(pill(0.042, d), '#ff7fb4', { p: [Math.cos(a) * 0.385, 0.115 - d / 2, Math.sin(a) * 0.385], r: [0, -a, 0.12] });
    }
    for (let i = 0; i < 4; i++) k.add(ring(0.243, 0.153, 0.4), '#ffffff', { p: [0, 0.128, 0], r: [HALF, 0, i * HALF + 0.55], s: [1.03, 1.03, 0.92] });
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4;
      const b = -0.9 + ((i * 0.618) % 1) * 1.9;
      const q = 0.25 + Math.sin(b) * 0.152;
      k.add(cyl(0.0125, 0.0125, 0.06, 6), ['#4fc3ff', '#ffe14f', '#7ddb6b', '#a77bff', '#ff4f4f'][i % 5], { p: [Math.cos(a) * q, 0.128 + Math.cos(b) * 0.142, Math.sin(a) * q], r: [HALF, 0, a * 3] });
    }
    // Corda da salvagente.
    k.use('matt').add(ring(0.425, 0.013), '#fff0cf', { p: [0, 0.03, 0], r: [HALF, 0, 0] });
    return { eyes: [0.2, 0.36, 0, 0.125], hat: [-0.22, 0.27, 0, 0.36], mood: { drop: 0.3, tilt: 0.0, lid: '#ff9cc6' } };
  },
};
