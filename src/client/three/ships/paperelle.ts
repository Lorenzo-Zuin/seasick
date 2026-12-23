import * as THREE from 'three';
import { Kit, ball, box, cone, cyl, dome, lathe, pill, ring, rod, tube, type V3 } from '../kit';
import { HALF, TAU, type Fleet } from './types';

const C = { yellow: '#ffd21f', wing: '#ffc107', beak: '#ff7b1c', under: '#e65f0c', pink: '#ff7fae', deep: '#f04f8b', white: '#ffffff', black: '#26232b', gold: '#f5b52b', blush: '#ff9d76', teal: '#35c4b5', tealWing: '#23a597' };

interface Look { body?: string; wing?: string; stretch?: number; tail?: boolean }

/** Papera di gomma lucida: petto, coda a ricciolo, ali a tre penne, becco aperto e guance. */
function duck(k: Kit, x: number, s: number, { body = C.yellow, wing = C.wing, stretch = 1, tail = true }: Look = {}): number {
  const front = x + 0.34 * s * stretch;
  k.use('gloss');
  k.add(ball(0.5, 30), body, { p: [x, 0.08 * s, 0], s: [0.92 * s * stretch, 0.62 * s, 0.7 * s] });
  k.add(ball(0.3, 22), body, { p: [front - 0.02 * s, 0.24 * s, 0], s: [1.0 * s, 1.0 * s, 1.0 * s] });
  if (tail) {
    const tx = x - 0.4 * s * stretch;
    k.add(tube([[tx + 0.12 * s, 0.16 * s, 0], [tx - 0.06 * s, 0.26 * s, 0], [tx - 0.12 * s, 0.42 * s, 0], [tx - 0.02 * s, 0.5 * s, 0]], 0.075 * s, 14), body);
    k.add(ball(0.077 * s, 12), body, { p: [tx - 0.02 * s, 0.5 * s, 0] });
    k.add(ball(0.2, 16), body, { p: [tx + 0.06 * s, 0.2 * s, 0], s: [1 * s, 0.9 * s, 1.1 * s] });
  }
  k.add(ball(0.29 * s, 26), body, { p: [front, 0.55 * s, 0] });
  k.add(tube([[front - 0.03 * s, 0.82 * s, 0], [front - 0.02 * s, 0.9 * s, 0], [front - 0.09 * s, 0.94 * s, 0]], 0.022 * s, 8), body);
  // Ali: tre penne sovrapposte.
  const w = Math.sqrt(stretch);
  for (let i = 0; i < 3; i++) {
    k.pair(() => ball(0.2, 16), i % 2 ? body : wing, { p: [x - (0.02 + i * 0.1) * s * w, (0.14 + i * 0.075) * s, (0.33 - i * 0.012) * s], s: [(1.25 - i * 0.16) * s * w, 0.5 * s, 0.3 * s], r: [0, 0.05, 0.3 + i * 0.1] });
  }
  // Becco e narici.
  k.add(ball(0.14, 18), C.beak, { p: [front + 0.3 * s, 0.545 * s, 0], s: [1.25 * s, 0.42 * s, 1.12 * s], r: [0, 0, 0.2] });
  k.add(ball(0.12, 16), C.under, { p: [front + 0.27 * s, 0.455 * s, 0], s: [1.05 * s, 0.34 * s, 0.94 * s], r: [0, 0, -0.22] });
  k.pair(() => ball(0.014 * s, 6), '#8c3506', { p: [front + 0.36 * s, 0.607 * s, 0.045 * s] });
  k.use('matt').pair(() => ball(0.07 * s, 12), C.blush, { p: [front + 0.13 * s, 0.5 * s, 0.232 * s], s: [1, 0.8, 0.35], r: [0, -0.5, 0] });
  k.use('gloss');
  return front;
}

const pupils = (k: Kit, f: number, s: number) => {
  k.pair(() => ball(0.062 * s, 12), C.white, { p: [f + 0.17 * s, 0.67 * s, 0.14 * s] });
  k.pair(() => ball(0.044 * s, 10), C.black, { p: [f + 0.2 * s, 0.685 * s, 0.158 * s] });
};

function crown(k: Kit, x: number, y: number, s: number): void {
  k.use('metal').add(cyl(0.17 * s, 0.145 * s, 0.1 * s, 20), C.gold, { p: [x, y, 0] });
  k.add(ring(0.15 * s, 0.02 * s), C.gold, { p: [x, y - 0.045 * s, 0], r: [HALF, 0, 0] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const at = (h: number, r: number): V3 => [x + Math.cos(a) * r * s, y + h * s, Math.sin(a) * r * s];
    k.add(cone(0.05 * s, 0.14 * s, 8), C.gold, { p: at(0.1, 0.145) });
    k.add(ball(0.026 * s, 8), C.gold, { p: at(0.175, 0.145) });
    k.add(ball(0.024 * s, 8), i % 2 ? '#ff3b6b' : '#3bb8ff', { p: at(0.0, 0.158) }, 'gloss');
  }
  k.use('matt').add(ball(0.13 * s, 14), '#a01f4b', { p: [x, y + 0.045 * s, 0], s: [1, 0.75, 1] });
  k.use('gloss');
}

function sailorCap(k: Kit, x: number, y: number, s: number): void {
  k.use('matt').add(cyl(0.155 * s, 0.15 * s, 0.08 * s, 20), '#2f6fb5', { p: [x, y, 0] });
  k.add(cyl(0.215 * s, 0.17 * s, 0.09 * s, 22), C.white, { p: [x, y + 0.08 * s, 0] });
  k.add(ball(0.215 * s, 18), C.white, { p: [x, y + 0.12 * s, 0], s: [1, 0.22, 1] });
  k.add(ball(0.04 * s, 10), C.deep, { p: [x, y + 0.18 * s, 0] });
  k.pair(() => box(0.16 * s, 0.02 * s, 0.04 * s, 0.006), '#2f6fb5', { p: [x - 0.2 * s, y - 0.03 * s, 0.05 * s], r: [0, 0.35, 0.4] });
  k.use('gloss');
}

/** Pulcino seduto, per farsi portare in giro. */
function chick(k: Kit, x: number, y: number, z: number, s: number): void {
  k.use('gloss').add(ball(0.12 * s, 16), C.yellow, { p: [x, y, z], s: [1.15, 0.9, 1] }).add(ball(0.095 * s, 16), C.yellow, { p: [x + 0.05 * s, y + 0.15 * s, z] });
  k.add(ball(0.04 * s, 10), C.beak, { p: [x + 0.15 * s, y + 0.14 * s, z], s: [1.2, 0.5, 1] }).add(cone(0.035 * s, 0.08 * s, 8), C.yellow, { p: [x - 0.14 * s, y + 0.05 * s, z], r: [0, 0, 0.8] });
  for (const d of [-1, 1]) k.add(ball(0.017 * s, 8), C.black, { p: [x + 0.12 * s, y + 0.18 * s, z + d * 0.045 * s] }).add(ball(0.06 * s, 10), C.wing, { p: [x - 0.01 * s, y + 0.02 * s, z + d * 0.11 * s], s: [1.2, 0.7, 0.4] });
  k.use('matt').add(cyl(0.1 * s, 0.1 * s, 0.012 * s, 16), '#f2d48f', { p: [x + 0.04 * s, y + 0.225 * s, z] }).add(cyl(0.055 * s, 0.06 * s, 0.055 * s, 14), '#f2d48f', { p: [x + 0.04 * s, y + 0.255 * s, z] }).add(cyl(0.062 * s, 0.062 * s, 0.018 * s, 14), C.deep, { p: [x + 0.04 * s, y + 0.238 * s, z] });
  k.use('gloss');
}

export const paperelle: Fleet = {
  ammiraglia(k) {
    const f = duck(k, 1.35, 1.42);
    crown(k, f - 0.04, 1.23, 1.3);
    // Mantello reale di ermellino.
    k.use('matt').add(ring(0.31, 0.075), C.white, { p: [f - 0.12, 0.47, 0], r: [HALF, -0.28, 0], s: [1.05, 1.05, 1] });
    for (let i = 0; i < 9; i++) k.add(ball(0.02, 6), C.black, { p: [f - 0.12 + Math.cos((i / 9) * TAU) * 0.35, 0.51 - Math.cos((i / 9) * TAU) * 0.09, Math.sin((i / 9) * TAU) * 0.35] });
    k.use('gloss');
    // Tre anatroccoli al traino, ognuno vestito a modo suo.
    const kids = [[-0.15, 0.78], [-1.02, 0.7], [-1.82, 0.62]].map(([x, s], i) => {
      const h = duck(k, x, s, i === 1 ? { body: '#ffe68a', wing: '#ffd54d' } : {});
      pupils(k, h, s);
      return [h, s] as const;
    });
    sailorCap(k, kids[0][0] - 0.02, 0.8 * kids[0][1], 0.8);
    k.use('matt').add(cone(0.11, 0.26, 16), C.deep, { p: [kids[1][0] - 0.02, 0.69, 0], r: [0, 0, 0.12] }).add(ball(0.035, 8), C.white, { p: [kids[1][0] - 0.035, 0.82, 0] });
    for (const y of [0.63, 0.7]) k.add(ring(0.09 - (y - 0.63) * 0.5, 0.012), '#ffe14f', { p: [kids[1][0] - 0.02, y, 0], r: [HALF, 0.12, 0] });
    k.use('gloss').add(ring(0.24, 0.075), '#ff5f5f', { p: [-1.82, 0.08, 0], r: [HALF, 0, 0], s: [1.25, 1.05, 1] });
    for (let i = 0; i < 4; i++) k.add(ring(0.24, 0.078, 0.4), C.white, { p: [-1.82, 0.08, 0], r: [HALF, 0, i * HALF], s: [1.25, 1.05, 1] });
    k.use('matt');
    for (const [a, b] of [[0.72, 0.18], [-0.52, -0.72], [-1.32, -1.58]]) k.add(tube([[a, 0.2, 0], [(a + b) / 2, 0.08, 0], [b, 0.2, 0]], 0.014, 10), '#e9d5a8');
    return { eyes: [f + 0.13, 1.0, 0, 0.175], hat: [f - 0.08, 1.2, 0, 0.7], mood: { drop: 0.34, tilt: -0.12 } };
  },
  corazzata(k, L) {
    const f = duck(k, -0.12, 1.22, { stretch: 2.65 });
    // Elmetto con rete, foglie e cinturino.
    k.use('matt').add(dome(0.36, 24), '#7f9152', { p: [f - 0.02, 0.77, 0], r: [0, 0, 0.1], s: [1, 0.86, 1] });
    k.add(ring(0.365, 0.03), '#66763f', { p: [f - 0.02, 0.775, 0], r: [HALF, -0.1, 0] });
    for (const a of [0, 0.52, 1.05, 1.57, 2.1, 2.62]) k.add(ring(0.363, 0.007, Math.PI), '#5a6936', { p: [f - 0.02, 0.77, 0], r: [0, a, 0.1], s: [1, 0.86, 1] });
    for (const [a, h] of [[0.7, 0.2], [2.3, 0.24], [3.6, 0.17], [5.2, 0.22]]) k.add(ball(0.08, 8), '#4c9a3a', { p: [f - 0.02 + Math.cos(a) * 0.3, 0.77 + h, Math.sin(a) * 0.3], s: [1.3, 0.3, 0.6], r: [0.4, -a, 0.8] });
    // Torretta con cannone a tappo di sughero.
    k.add(cyl(0.24, 0.29, 0.14, 24), '#7f9152', { p: [-0.72, 0.42, 0] }).add(ball(0.21, 18), '#8fa15e', { p: [-0.72, 0.5, 0], s: [1.1, 0.7, 1] });
    k.use('metal').add(rod([-0.68, 0.54, 0], [-0.12, 0.78, 0], 0.075, 0.062, 16), '#4b5548').add(rod([-0.2, 0.745, 0], [-0.12, 0.78, 0], 0.085, 0.085, 16), '#3d463b');
    k.use('matt').add(rod([-0.13, 0.776, 0], [-0.03, 0.819, 0], 0.052, 0.066, 14), '#d8a868');
    k.add(tube([[-0.08, 0.8, 0.03], [-0.02, 0.6, 0.14], [-0.3, 0.52, 0.16], [-0.42, 0.62, 0.08]], 0.009, 16), '#f0e2c0');
    // Cartuccera di uova.
    for (let i = 0; i < 8; i++) {
      const a = -1.15 + (i / 7) * 2.3;
      k.add(ball(0.055, 10), '#fff4df', { p: [0.26, 0.09 + Math.cos(a) * 0.4, Math.sin(a) * 0.45], s: [0.85, 1.25, 0.85], r: [a, 0, 0] });
    }
    k.add(ring(0.42, 0.028, Math.PI), '#6d4a2a', { p: [0.26, 0.07, 0], r: [0, HALF, 0], s: [1.04, 0.94, 1] });
    k.use('metal').pair(() => ball(0.062, 10), '#ffffff', { p: [-L / 2 + 0.95, 0.27, 0.34], s: [1, 1, 0.3] });
    return { eyes: [f + 0.2, 0.83, 0, 0.155], hat: [f - 0.04, 1.06, 0, 0.6], mood: { drop: 0.5, tilt: 0.55 } };
  },
  incrociatore(k) {
    // Fenicottero gonfiabile da piscina.
    k.use('gloss').add(ring(0.52, 0.235), C.pink, { r: [HALF, 0, 0], p: [-0.25, 0.1, 0], s: [1.62, 0.64, 0.9] });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.add(ring(0.238, 0.009), C.deep, { p: [-0.25 + Math.cos(a) * 0.52 * 1.62, 0.1, Math.sin(a) * 0.52 * 0.64], r: [0, -a, 0], s: [1 - 0.34 * Math.abs(Math.sin(a)), 0.9, 1] });
    }
    k.add(tube([[-0.92, 0.18, 0], [-1.18, 0.34, 0], [-1.3, 0.56, 0], [-1.2, 0.68, 0]], 0.1, 14), C.deep).add(ball(0.1, 12), C.deep, { p: [-1.2, 0.68, 0] });
    k.add(tube([[0.5, 0.12, 0], [0.9, 0.42, 0], [0.8, 0.84, 0], [0.72, 1.16, 0], [0.84, 1.38, 0], [1.02, 1.36, 0]], 0.13, 36), C.pink);
    k.add(ball(0.215, 22), C.pink, { p: [1.0, 1.35, 0], s: [1.15, 1, 1] });
    k.add(tube([[1.12, 1.33, 0], [1.26, 1.29, 0], [1.33, 1.21, 0]], 0.095, 12), C.white).add(tube([[1.31, 1.23, 0], [1.35, 1.14, 0], [1.33, 1.05, 0]], 0.078, 10), C.black).add(ball(0.078, 12), C.black, { p: [1.33, 1.05, 0] });
    for (let i = 0; i < 3; i++) k.pair(() => ball(0.2, 14), i % 2 ? C.pink : C.deep, { p: [-0.28 - i * 0.13, 0.27 + i * 0.07, 0.33], s: [1.6 - i * 0.25, 0.42, 0.42], r: [0, 0.06, 0.25 + i * 0.12] });
    // Portabicchiere con aperitivo, valvola e asciugamano.
    k.use('glass').add(lathe([[0.02, 0], [0.09, 0.03], [0.115, 0.13], [0.105, 0.24]], 18), '#ffffff', { p: [-0.28, 0.16, 0], s: 1.25 });
    k.use('gloss').add(cyl(0.128, 0.1, 0.15, 18), '#ff8a1f', { p: [-0.28, 0.28, 0] }).add(cyl(0.085, 0.085, 0.022, 16), '#ffb03a', { p: [-0.2, 0.46, 0.03], r: [HALF - 0.2, 0.5, 0] });
    k.add(rod([-0.34, 0.26, 0.03], [-0.44, 0.6, 0.08], 0.013), '#ff3b6b').add(rod([-0.3, 0.26, -0.03], [-0.24, 0.62, -0.09], 0.008), '#d9a566');
    k.use('matt').add(cone(0.16, 0.09, 12), '#3bb8ff', { p: [-0.235, 0.64, -0.09], r: [-0.15, 0, -0.15] });
    k.add(cyl(0.035, 0.04, 0.05, 10), C.white, { p: [-0.82, 0.33, 0.24] });
    return { eyes: [0.99, 1.53, 0, 0.125], hat: [0.84, 1.5, 0, 0.42], mood: { drop: 0.55, tilt: -0.3, lid: '#ff5c97' } };
  },
  sottomarino(k) {
    const f = duck(k, -0.15, 1.08, { body: C.teal, wing: C.tealWing, stretch: 1.85, tail: false });
    // Maschera, boccaglio, bombole e pinne.
    k.use('gloss').add(box(0.13, 0.27, 0.52, 0.1), C.black, { p: [f + 0.17, 0.72, 0] });
    k.add(ring(0.305, 0.03), C.black, { p: [f - 0.01, 0.68, 0], r: [HALF, 0.1, 0] });
    k.add(tube([[f + 0.28, 0.5, 0.12], [f + 0.24, 0.46, 0.34], [f + 0.02, 0.62, 0.4], [f - 0.06, 1.16, 0.38]], 0.036, 24), C.beak);
    k.add(cyl(0.048, 0.048, 0.12, 12), C.white, { p: [f - 0.066, 1.2, 0.38] });
    k.pair(() => pill(0.105, 0.46), '#f7c600', { p: [-0.48, 0.47, 0.125], r: [0, 0, HALF] });
    k.use('metal').pair(() => cyl(0.108, 0.108, 0.05, 16), '#7e8b99', { p: [-0.36, 0.47, 0.125], r: [0, 0, HALF] }).pair(() => cyl(0.108, 0.108, 0.05, 16), '#7e8b99', { p: [-0.62, 0.47, 0.125], r: [0, 0, HALF] });
    k.pair(() => cyl(0.03, 0.04, 0.08, 10), '#c5ced8', { p: [-0.19, 0.47, 0.125], r: [0, 0, HALF] });
    k.use('matt').add(tube([[-0.14, 0.5, 0.0], [0.05, 0.6, 0.16], [f - 0.1, 0.44, 0.28], [f + 0.2, 0.46, 0.18]], 0.018, 20), C.black);
    for (const x of [-0.3, -0.7]) k.add(ring(0.27, 0.022, Math.PI), C.black, { p: [x, 0.34, 0], r: [0, HALF, 0], s: [1, 0.95, 1] });
    k.use('gloss').pair(() => box(0.5, 0.035, 0.26, 0.016), C.beak, { p: [-1.16, 0.12, 0.2], r: [0.1, 0.2, 0.25] });
    for (const z of [0.11, 0.2, 0.29]) k.pair(() => rod([-1.36, 0.1, z + 0.05], [-0.98, 0.2, z - 0.02], 0.012), C.under, {});
    return { eyes: [f + 0.19, 0.8, 0, 0.155], hat: [f - 0.1, 0.88, 0, 0.5], mood: { drop: 0.3, tilt: 0.05, lid: C.tealWing } };
  },
  motovedetta(k) {
    const f = duck(k, -0.08, 1.22);
    k.use('matt').add(cyl(0.19, 0.185, 0.1, 22), '#2f6fb5', { p: [f - 0.05, 0.96, 0], r: [0, 0, 0.12] });
    k.add(cyl(0.29, 0.2, 0.1, 24), C.white, { p: [f - 0.062, 1.055, 0], r: [0, 0, 0.12] }).add(ball(0.29, 20), C.white, { p: [f - 0.068, 1.1, 0], s: [1, 0.22, 1], r: [0, 0, 0.12] });
    k.use('gloss').add(cyl(0.21, 0.21, 0.022, 20, ), C.black, { p: [f + 0.09, 0.925, 0], r: [0, 0, -0.16], s: [0.85, 1, 0.95] });
    k.use('metal').add(ball(0.05, 10), C.gold, { p: [f + 0.135, 0.985, 0], s: [0.5, 1, 1] });
    // Giubbotto di salvataggio e fischietto.
    k.use('matt').add(ring(0.32, 0.085), '#ff6a2a', { p: [f - 0.1, 0.38, 0], r: [HALF, -0.35, 0], s: [1.02, 1.05, 1] });
    for (let i = 0; i < 6; i++) k.add(ring(0.32, 0.089, 0.16), C.white, { p: [f - 0.1, 0.38, 0], r: [HALF, -0.35, i * (TAU / 6)], s: [1.02, 1.05, 1] });
    k.use('metal').add(ball(0.045, 10), '#dfe6ec', { p: [f + 0.27, 0.24, 0.1] });
    return { eyes: [f + 0.13, 0.86, 0, 0.145], hat: [f - 0.06, 1.12, 0, 0.55], mood: { drop: 0.28, tilt: 0.3 } };
  },
  fregata(k) {
    // Coccodrillo gonfiabile da mare, con un pulcino a bordo.
    const G = '#58c553';
    const D = '#379a40';
    k.use('gloss').add(ball(0.5, 30), G, { p: [-0.22, 0.08, 0], s: [1.5, 0.5, 0.78] }).add(ball(0.5, 28), '#e2f3a6', { p: [-0.22, 0.01, 0], s: [1.46, 0.42, 0.81] });
    for (let i = 0; i < 8; i++) k.add(ball(0.225 - i * 0.022, 16), G, { p: [-0.78 - i * 0.08, 0.1 + i * 0.012, Math.sin(i * 0.55) * 0.05], s: [1.1, 0.85, 1] });
    k.add(ball(0.27, 24), G, { p: [0.5, 0.2, 0], s: [1.15, 0.85, 1.08] });
    // Muso: due mascelle e i denti.
    k.add(pill(0.17, 0.52), G, { p: [0.94, 0.2, 0], r: [0, 0, HALF], s: [0.6, 1, 1.08] }).add(pill(0.155, 0.48), '#e2f3a6', { p: [0.9, 0.07, 0], r: [0, 0, HALF], s: [0.5, 1, 1.05] });
    k.add(pill(0.15, 0.46), '#a5283c', { p: [0.92, 0.13, 0], r: [0, 0, HALF], s: [0.4, 1, 1.06] });
    for (let i = 0; i < 5; i++) k.pair(() => cone(0.034, 0.085, 8), C.white, { p: [0.72 + i * 0.115, 0.115, 0.163 - Math.max(0, i - 3) * 0.05], r: [Math.PI, 0, 0] });
    k.pair(() => ball(0.062, 12), G, { p: [1.2, 0.3, 0.075] }).pair(() => ball(0.02, 8), '#1f5c28', { p: [1.245, 0.325, 0.08] });
    k.pair(() => ball(0.13, 14), G, { p: [0.55, 0.38, 0.13] });
    // Cresta, zampe, maniglie, valvola.
    for (let i = 0; i < 11; i++) {
      const x = 0.24 - i * 0.145;
      k.add(cone(0.075 - i * 0.0035, 0.14 - i * 0.006, 4), D, { p: [x, 0.34 - Math.max(0, i - 3) * 0.024, Math.sin(Math.max(0, i - 7) * 0.8) * 0.03], r: [0, 0, 0.12] });
    }
    for (const x of [0.2, -0.62]) {
      k.pair(() => pill(0.085, 0.18), G, { p: [x, 0.03, 0.38], r: [HALF - 0.25, 0, 0.25] });
      for (const d of [-0.05, 0, 0.05]) k.pair(() => ball(0.032, 8), '#e2f3a6', { p: [x + 0.03 + d, -0.01, 0.485] });
    }
    k.use('matt').pair(() => ring(0.1, 0.022, Math.PI), C.white, { p: [0.06, 0.27, 0.24], r: [0.35, 0, 0] }).add(cyl(0.032, 0.038, 0.05, 10), C.white, { p: [-0.62, 0.3, 0.16] });
    for (const x of [-0.05, -0.38]) k.add(ring(0.392, 0.008, Math.PI), D, { p: [x, 0.08, 0], r: [0, HALF, 0], s: [1, 0.63, 1] });
    chick(k, -0.28, 0.42, 0, 1.05);
    return { eyes: [0.62, 0.45, 0, 0.145], hat: [0.42, 0.42, 0, 0.45], mood: { drop: 0.48, tilt: 0.28, lid: D } };
  },
  rimorchiatore(k) {
    // Papera unicorno.
    const f = duck(k, -0.1, 1.2, { body: '#fff3fb', wing: '#e4c9ff', tail: false });
    const rainbow = ['#ff5f7e', '#ff9f3a', '#ffd93a', '#6fd36b', '#4fb8ff', '#a77bff'];
    k.use('metal').add(cone(0.075, 0.42, 18), C.gold, { p: [f + 0.13, 1.08, 0], r: [0, 0, -0.42] });
    for (let i = 0; i < 5; i++) k.add(ring(0.066 - i * 0.0125, 0.013), '#fff0b8', { p: [f + 0.075 + i * 0.027, 0.955 + i * 0.062, 0], r: [HALF + 0.2, 0.42, 0] });
    k.use('gloss');
    // Criniera e coda arcobaleno.
    for (let i = 0; i < 6; i++) {
      const a = 0.35 + i * 0.36;
      k.add(ball(0.105, 14), rainbow[i], { p: [f - Math.sin(a) * 0.34, 0.66 + Math.cos(a) * 0.36, (i % 2 ? 1 : -1) * 0.025], s: [1, 1, 0.9] });
      const z = (i - 2.5) * 0.045;
      k.add(tube([[-0.52, 0.3, z * 0.6], [-0.66, 0.42 + i * 0.012, z], [-0.78, 0.38 + i * 0.015, z * 1.7], [-0.82, 0.24 + i * 0.012, z * 2]], 0.032, 12), rainbow[i]);
    }
    k.pair(() => cone(0.05, 0.13, 10), '#ffd0e6', { p: [f - 0.02, 0.98, 0.14], r: [0.3, 0, 0.1] });
    for (const [x, y, z, c] of [[-0.32, 0.36, 0.4, '#ffd93a'], [0.0, 0.42, 0.37, '#ff8fc0'], [-0.14, 0.2, 0.44, '#8fd2ff']] as const) k.pair(() => new THREE.OctahedronGeometry(0.045), c, { p: [x, y, z], s: [1, 1.3, 0.4] });
    // Ghirlanda di fiori.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.use('matt').add(ball(0.058, 10), rainbow[i % 6], { p: [f - 0.1 + Math.cos(a) * 0.32, 0.38 - Math.cos(a) * 0.09, Math.sin(a) * 0.33], s: [1, 0.8, 1] }).add(ball(0.025, 6), C.white, { p: [f - 0.1 + Math.cos(a) * 0.365, 0.385 - Math.cos(a) * 0.09, Math.sin(a) * 0.375] });
    }
    return { eyes: [f + 0.14, 0.82, 0, 0.15], hat: [f - 0.2, 0.98, 0, 0.42], mood: { drop: 0.2, tilt: -0.28, lid: '#ff9ed2' } };
  },
  scialuppa(k) {
    // Anatroccolo con il berretto a elica.
    const f = duck(k, -0.11, 0.7, { tail: false });
    k.use('gloss').add(ball(0.09, 12), C.yellow, { p: [-0.36, 0.17, 0], s: [1, 0.8, 1] }).add(cone(0.05, 0.12, 10), C.yellow, { p: [-0.41, 0.23, 0], r: [0, 0, 0.7] });
    for (let i = 0; i < 6; i++) k.use('matt').add(new THREE.SphereGeometry(0.185, 6, 8, (i / 6) * TAU, TAU / 6, 0, HALF), ['#ff5f5f', '#4fb8ff', '#ffe14f'][i % 3], { p: [f - 0.02, 0.45, 0], r: [0, 0, 0.12] });
    k.add(ring(0.185, 0.016), '#2f6fb5', { p: [f - 0.02, 0.452, 0], r: [HALF, -0.12, 0] }).add(cyl(0.012, 0.012, 0.1, 6), C.gold, { p: [f - 0.045, 0.67, 0] }, 'metal');
    k.use('gloss').add(ring(0.26, 0.075), '#ff5f5f', { p: [-0.08, 0.05, 0], r: [HALF, 0, 0], s: [1.2, 1, 1] });
    for (let i = 0; i < 4; i++) k.add(ring(0.26, 0.078, 0.42), C.white, { p: [-0.08, 0.05, 0], r: [HALF, 0, i * HALF + 0.2], s: [1.2, 1, 1] });
    const prop = new Kit().use('gloss').add(ball(0.17, 12), '#ff5f5f', { p: [0.12, 0, 0], s: [0.85, 0.09, 0.28], r: [0.3, 0, 0] }).add(ball(0.17, 12), '#4fb8ff', { p: [-0.12, 0, 0], s: [0.85, 0.09, 0.28], r: [-0.3, 0, 0] }).add(ball(0.03, 8), C.gold);
    return { eyes: [f + 0.1, 0.48, 0, 0.105], hat: [f - 0.05, 0.62, 0, 0.3], spin: [{ kit: prop, at: [f - 0.05, 0.73, 0], axis: 'y', speed: 9 }], mood: { drop: 0.14, tilt: -0.12 } };
  },
  canotto(k) {
    // Uovo appena schiuso: il guscio di sotto fa da barca, quello di sopra da cappello.
    const shell = '#fff7e8';
    const zig = (y: number, r: number, up: boolean, x = 0) => {
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU;
        k.add(cone(r * 0.33, 0.13, 3), shell, { p: [x + Math.cos(a) * r, y, Math.sin(a) * r], r: [up ? 0 : Math.PI, -a, 0], s: [0.22, 1, 1] });
      }
    };
    k.use('matt').add(lathe([[0, -0.24], [0.17, -0.2], [0.29, -0.06], [0.345, 0.1], [0.345, 0.22], [0.32, 0.22], [0.31, 0.1], [0.24, -0.02]], 30), shell);
    zig(0.27, 0.332, true);
    for (const [a, y, r] of [[0.3, 0.1, 0.04], [1.3, 0.02, 0.03], [2.2, 0.13, 0.035], [3.4, 0.05, 0.04], [4.4, 0.13, 0.03], [5.3, 0.04, 0.036]]) k.add(ball(r, 10), '#8fd0e8', { p: [Math.cos(a) * 0.335, y, Math.sin(a) * 0.335], s: [0.5, 1, 1], r: [0, -a, 0] });
    k.use('gloss').add(ball(0.3, 24), C.yellow, { p: [0, 0.22, 0], s: [1, 0.9, 1] }).add(ball(0.245, 24), C.yellow, { p: [0.04, 0.55, 0] });
    k.add(ball(0.085, 14), C.beak, { p: [0.29, 0.52, 0], s: [1.15, 0.42, 1.1], r: [0, 0, 0.15] }).add(ball(0.075, 12), C.under, { p: [0.275, 0.475, 0], s: [1, 0.34, 0.95], r: [0, 0, -0.2] });
    k.pair(() => ball(0.1, 12), C.wing, { p: [0.05, 0.36, 0.29], s: [0.75, 1.15, 0.45], r: [0.5, 0, 0.2] });
    k.use('matt').pair(() => ball(0.05, 10), C.blush, { p: [0.17, 0.48, 0.195], s: [1, 0.8, 0.4], r: [0, -0.6, 0] });
    k.add(dome(0.235, 24), shell, { p: [0.0, 0.7, 0], s: [1, 0.95, 1] });
    zig(0.67, 0.228, false);
    k.add(ball(0.034, 10), '#8fd0e8', { p: [0.1, 0.86, 0.14], s: [1, 0.6, 1] }).add(ball(0.028, 10), '#8fd0e8', { p: [-0.06, 0.9, 0.1], s: [1, 0.5, 1] });
    return { eyes: [0.19, 0.62, 0, 0.11], hat: [-0.04, 0.9, 0, 0.32], mood: { drop: 0.12, tilt: -0.22 } };
  },
};
