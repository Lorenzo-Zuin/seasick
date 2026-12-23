import * as THREE from 'three';
import { Kit, ball, box, cone, cyl, hull, lathe, pill, ring, rod, trim, tube, type HullShape, type V3 } from '../kit';
import { HALF, TAU, type Fleet } from './types';

const C = { black: '#22212b', gold: '#f0b32c', red: '#b8232f', wine: '#7d1420', cream: '#fff4dc', wood: '#a8683a', plank: '#c98f52', yellow: '#ffc21a', skin: '#f2b98c', blue: '#2a5f9e', silver: '#e4ebf2', glass: '#4a86b8', concrete: '#a9b2b8' };

/** Persona di mare: maglia a righe, paglietta con nastro e remo. */
function gondolier(k: Kit, x: number, y: number, s: number, ribbon = C.red): void {
  k.use('matt').pair(() => pill(0.036 * s, 0.2 * s), C.black, { p: [x, y + 0.13 * s, 0.045 * s] });
  for (let i = 0; i < 6; i++) k.add(cyl((0.088 + 0.003 * i) * s, (0.085 + 0.003 * i) * s, 0.045 * s, 16), i % 2 ? '#ffffff' : ribbon, { p: [x, y + (0.27 + i * 0.044) * s, 0] });
  k.add(ball(0.1 * s, 14), '#ffffff', { p: [x, y + 0.52 * s, 0], s: [1, 0.35, 1] });
  k.add(tube([[x, y + 0.5 * s, 0.09 * s], [x + 0.08 * s, y + 0.4 * s, 0.17 * s], [x + 0.13 * s, y + 0.42 * s, 0.2 * s]], 0.026 * s, 10), '#ffffff').add(tube([[x, y + 0.5 * s, -0.09 * s], [x + 0.1 * s, y + 0.42 * s, -0.06 * s], [x + 0.11 * s, y + 0.47 * s, 0.14 * s]], 0.026 * s, 10), '#ffffff');
  k.add(ball(0.035 * s, 8), C.skin, { p: [x + 0.13 * s, y + 0.42 * s, 0.2 * s] }).add(ball(0.035 * s, 8), C.skin, { p: [x + 0.11 * s, y + 0.48 * s, 0.15 * s] });
  k.use('toy').add(ball(0.09 * s, 16), C.skin, { p: [x, y + 0.63 * s, 0] }).add(ball(0.022 * s, 8), '#e59a6c', { p: [x + 0.092 * s, y + 0.625 * s, 0] });
  k.pair(() => ball(0.013 * s, 6), C.black, { p: [x + 0.078 * s, y + 0.655 * s, 0.034 * s] });
  k.use('matt').pair(() => ball(0.03 * s, 8), '#4a2c17', { p: [x + 0.09 * s, y + 0.595 * s, 0.025 * s], s: [0.5, 0.45, 1.2] });
  k.add(cyl(0.18 * s, 0.18 * s, 0.018 * s, 24), '#f6dc8c', { p: [x, y + 0.695 * s, 0] }).add(cyl(0.095 * s, 0.1 * s, 0.075 * s, 20), '#f6dc8c', { p: [x, y + 0.735 * s, 0] }).add(cyl(0.104 * s, 0.104 * s, 0.03 * s, 20), ribbon, { p: [x, y + 0.72 * s, 0] });
  k.add(rod([x + 0.06 * s, y + 0.8 * s, 0.1 * s], [x + 0.22 * s, y - 0.42 * s, 0.42 * s], 0.014 * s), C.wood);
  k.add(box(0.07 * s, 0.34 * s, 0.018 * s, 0.008), C.wood, { p: [x + 0.2 * s, y - 0.3 * s, 0.388 * s], r: [0.26, 0, 0.13] });
}

/** Leone alato con libro. */
function lion(k: Kit, x: number, y: number, s: number): void {
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx * s, y + dy * s, dz * s];
  k.use('metal').add(ball(0.13 * s, 16), C.gold, { p: at(0, 0), s: [1.45, 0.95, 0.85] });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    k.add(ball(0.06 * s, 8), '#d08a18', { p: at(0.17, 0.15 + Math.cos(a) * 0.11, Math.sin(a) * 0.11) });
  }
  k.add(ball(0.11 * s, 16), C.gold, { p: at(0.22, 0.15) }).add(ball(0.05 * s, 10), '#ffd56b', { p: at(0.32, 0.115), s: [1, 0.8, 1.2] }).add(ball(0.02 * s, 6), C.black, { p: at(0.365, 0.135) });
  k.pair(() => ball(0.017 * s, 6), C.black, { p: at(0.315, 0.19, 0.04) }).pair(() => ball(0.03 * s, 8), C.gold, { p: at(0.2, 0.26, 0.08) });
  for (let i = 0; i < 4; i++) k.pair(() => pill(0.026 * s, (0.3 - i * 0.045) * s), i % 2 ? '#ffd56b' : C.gold, { p: at(-0.1 - i * 0.045, 0.24 - i * 0.055, 0.12), r: [0.45, 0, 0.95 + i * 0.2] });
  for (const dx of [-0.13, 0.12]) k.pair(() => cyl(0.032 * s, 0.038 * s, 0.17 * s, 8), C.gold, { p: at(dx, -0.13, 0.07) });
  k.add(tube([at(-0.17, 0.02), at(-0.3, 0.05), at(-0.33, 0.2), at(-0.26, 0.26)], 0.018 * s, 12), C.gold).add(ball(0.04 * s, 8), '#d08a18', { p: at(-0.25, 0.27) });
  k.use('matt').add(box(0.14 * s, 0.03 * s, 0.2 * s, 0.008), C.cream, { p: at(0.27, -0.04), r: [0, 0, 0.6] });
}

const crate = (k: Kit, x: number, y: number, z: number, fruit: string, leaf = false) => {
  k.use('matt');
  for (const d of [-1, 1]) {
    for (const h of [0.04, 0.11]) k.add(box(0.34, 0.05, 0.018, 0.005), C.plank, { p: [x, y + h, z + d * 0.13] }).add(box(0.018, 0.05, 0.26, 0.005), C.plank, { p: [x + d * 0.165, y + h, z] });
    k.pair(() => box(0.03, 0.15, 0.03, 0.006), C.wood, { p: [x + d * 0.155, y + 0.075, 0] });
  }
  k.add(box(0.32, 0.05, 0.25, 0.01), C.wood, { p: [x, y + 0.03, z] });
  k.use('gloss');
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    k.add(ball(0.062, 12), fruit, { p: [x - 0.1 + i * 0.1, y + 0.125 + ((i + j) % 2) * 0.02, z - 0.055 + j * 0.11] });
    if (leaf) k.add(ball(0.026, 6), '#4c9a3a', { p: [x - 0.1 + i * 0.1, y + 0.19 + ((i + j) % 2) * 0.02, z - 0.055 + j * 0.11], s: [1.4, 0.4, 0.8] });
  }
};

/** Gabbiano appollaiato. */
function gull(k: Kit, x: number, y: number, z: number): void {
  k.use('toy').add(ball(0.1, 14), '#ffffff', { p: [x, y + 0.09, z], s: [1.45, 0.9, 0.9] });
  k.add(ball(0.066, 12), '#ffffff', { p: [x + 0.12, y + 0.2, z] }).add(cone(0.022, 0.08, 8), '#ffb01f', { p: [x + 0.2, y + 0.195, z], r: [0, 0, -HALF] });
  for (const d of [-1, 1]) k.add(ball(0.09, 10), '#9aa7b3', { p: [x - 0.05, y + 0.12, z + d * 0.055], s: [1.5, 0.6, 0.4], r: [0, 0, 0.1] }).add(ball(0.012, 6), C.black, { p: [x + 0.155, y + 0.22, z + d * 0.045] });
}

export const serenissima: Fleet = {
  ammiraglia(k, L) {
    // Il Bucintoro.
    const S: HullShape = { sheer: 0.3, sternSheer: 0.26, belly: 0.06 };
    k.use('metal').add(hull(L, 0.7, 0.18), '#c98a1c', { p: [0, -0.18, 0] });
    k.use('gloss').add(hull(L, 0.76, 0.36, S), C.red);
    k.use('metal').add(trim(L * 1.0, 0.77, 0.36, 0.032, S), C.gold).add(trim(L * 0.99, 0.775, 0.24, 0.016, { ...S, sheer: 0.2, sternSheer: 0.18 }), C.gold).add(trim(L * 0.94, 0.73, 0.07, 0.02, { ...S, sheer: 0.06, sternSheer: 0.05 }), C.gold);
    for (let i = 0; i < 13; i++) {
      const x = -2.0 + i * 0.27;
      k.pair(() => ring(0.055, 0.014, Math.PI), C.gold, { p: [x, 0.12, 0.392], r: [-0.05, 0, 0] });
      k.pair(() => ball(0.02, 6), C.gold, { p: [x + 0.135, 0.14, 0.392] });
    }
    k.use('matt').add(hull(L * 0.93, 0.62, 0.02, { sheer: 0.18, sternSheer: 0.14 }), C.plank, { p: [0, 0.34, 0] });
    // Loggiato: colonnine, archi e tetto di velluto.
    for (let i = 0; i < 9; i++) {
      const x = -1.86 + i * 0.4;
      k.use('metal').pair(() => lathe([[0.034, 0], [0.034, 0.03], [0.018, 0.06], [0.018, 0.32], [0.034, 0.36], [0.034, 0.39]], 10), C.gold, { p: [x, 0.36, 0.31] });
      if (i < 8) k.pair(() => ring(0.175, 0.018, Math.PI), C.gold, { p: [x + 0.2, 0.6, 0.31], s: [1, 0.75, 1] });
      if (i < 8) k.use('matt').pair(() => box(0.17, 0.12, 0.12, 0.03), C.wine, { p: [x + 0.2, 0.42, 0.18] });
    }
    k.use('matt').add(new THREE.CylinderGeometry(0.4, 0.4, 3.36, 26, 1, false, 0, Math.PI), C.red, { p: [-0.26, 0.76, 0], r: [0, 0, HALF], s: [0.6, 1, 1] });
    k.use('metal');
    for (let i = 0; i < 9; i++) k.add(ring(0.402, 0.014, Math.PI), C.gold, { p: [-1.86 + i * 0.4, 0.76, 0], r: [0, HALF, 0], s: [1, 0.6, 1] });
    k.pair(() => box(3.4, 0.06, 0.05, 0.02), C.gold, { p: [-0.26, 0.77, 0.385] });
    k.add(rod([-1.96, 1.005, 0], [1.44, 1.005, 0], 0.026, 0.026, 8), C.gold);
    for (let i = 0; i < 24; i++) k.pair(() => cone(0.024, 0.06, 6), C.gold, { p: [-1.9 + i * 0.143, 0.72, 0.405], r: [Math.PI, 0, 0] });
    // Remi in due tinte.
    for (let i = 0; i < 8; i++) {
      k.use('matt').pair(() => rod([-1.6 + i * 0.4, 0.3, 0.34], [-1.7 + i * 0.4, -0.12, 0.58], 0.014), C.cream, {});
      k.pair(() => box(0.075, 0.2, 0.02, 0.008), C.red, { p: [-1.69 + i * 0.4, -0.05, 0.54], r: [-0.52, 0, 0] });
    }
    // Voluta di poppa e leone a prua.
    k.use('metal').add(tube([[-2.2, 0.6, 0], [-2.36, 0.9, 0], [-2.26, 1.16, 0], [-2.08, 1.1, 0], [-2.1, 0.96, 0]], 0.04, 22), C.gold);
    lion(k, L / 2 - 0.45, 0.82, 1.35);
    k.use('metal').add(tube([[L / 2 - 0.12, 0.6, 0], [L / 2 + 0.08, 0.74, 0], [L / 2 + 0.05, 0.9, 0], [L / 2 - 0.05, 0.86, 0]], 0.028, 14), C.gold);
    return { eyes: [0.8, 1.1, 0, 0.165], hat: [0.35, 1.0, 0, 0.6], flag: { at: [-1.98, 1.42, 0], color: C.red, size: 0.42 }, mood: { drop: 0.48, tilt: -0.05, lid: C.gold } };
  },
  corazzata(k, L) {
    // Vaporetto della linea 1.
    const S: HullShape = { sheer: 0.07, bow: 0.3, stern: 0.2 };
    k.use('toy').add(hull(L, 0.74, 0.24, { bow: 0.3, stern: 0.2 }), C.black, { p: [0, -0.15, 0] });
    k.use('gloss').add(hull(L, 0.79, 0.2, S), '#ffffff', { p: [0, 0.09, 0] });
    k.use('matt').add(trim(L * 1.0, 0.79, 0.1, 0.035, S), '#2f2f38').add(hull(L * 0.94, 0.7, 0.02, S), '#6f7f8c', { p: [0, 0.29, 0] });
    k.use('toy').add(box(2.42, 0.17, 0.62, 0.05), '#ffffff', { p: [-0.25, 0.39, 0] });
    k.use('gloss').add(box(2.36, 0.2, 0.58, 0.03), C.glass, { p: [-0.25, 0.55, 0] });
    k.use('toy');
    for (let i = 0; i < 8; i++) k.pair(() => box(0.045, 0.24, 0.03, 0.01), '#ffffff', { p: [-1.43 + i * 0.337, 0.55, 0.3] });
    for (const x of [-1.44, 0.94]) k.pair(() => box(0.05, 0.24, 0.05, 0.01), '#ffffff', { p: [x, 0.55, 0.27] });
    k.add(box(2.6, 0.075, 0.76, 0.035), '#ffffff', { p: [-0.25, 0.68, 0] }).add(box(2.63, 0.04, 0.79, 0.015), C.yellow, { p: [-0.25, 0.665, 0] });
    // Cabina di guida, insegna gialla con il numero, lucernari.
    k.add(box(0.5, 0.26, 0.48, 0.06), '#ffffff', { p: [0.68, 0.83, 0] });
    k.use('gloss').add(box(0.03, 0.13, 0.4, 0.012), C.glass, { p: [0.925, 0.86, 0] });
    k.pair(() => box(0.32, 0.13, 0.02, 0.01), C.glass, { p: [0.68, 0.86, 0.236] });
    k.use('toy').add(box(0.56, 0.04, 0.54, 0.018), C.yellow, { p: [0.68, 0.97, 0] });
    k.add(cyl(0.2, 0.2, 0.05, 24), C.yellow, { p: [-0.62, 0.94, 0], r: [HALF, 0, 0] }).add(ring(0.2, 0.022), C.black, { p: [-0.62, 0.94, 0] });
    k.pair(() => box(0.045, 0.21, 0.02, 0.006), C.black, { p: [-0.6, 0.94, 0.028] }).add(box(0.05, 0.045, 0.076, 0.006), C.black, { p: [-0.635, 1.02, 0] });
    k.use('metal').add(cyl(0.02, 0.02, 0.1, 8), C.silver, { p: [-0.62, 0.74, 0] });
    for (const x of [-1.2, 0.05]) k.use('gloss').add(box(0.34, 0.05, 0.4, 0.02), '#9fd3ee', { p: [x, 0.73, 0] });
    // Ringhiere di prua, salvagenti, copertoni e passeggeri.
    k.use('metal');
    for (const [x, z] of [[1.08, 0.33], [1.32, 0.28], [1.55, 0.18]]) k.pair(() => rod([x, 0.32, z], [x, 0.55, z], 0.012), C.silver, {});
    k.pair(() => tube([[1.0, 0.55, 0.335], [1.32, 0.56, 0.285], [1.55, 0.57, 0.185], [1.7, 0.58, 0.0]], 0.014, 16), C.silver, {});
    k.pair(() => rod([-1.5, 0.52, 0.33], [-1.74, 0.52, 0.24], 0.014), C.silver, {});
    k.use('toy').pair(() => ring(0.082, 0.03), '#ff6a2a', { p: [1.02, 0.42, 0.335], r: [0, 0.12, 0] });
    k.use('matt');
    for (const x of [-1.2, -0.3, 0.6]) k.pair(() => ring(0.075, 0.036), '#2a2930', { p: [x, 0.1, 0.415] });
    for (const [x, z, c] of [[1.26, 0.1, '#e8432f'], [1.4, -0.08, '#3a8fd9'], [1.14, -0.14, '#59b65b']] as const) {
      k.add(pill(0.055, 0.1), c, { p: [x, 0.42, z] }).add(ball(0.055, 12), C.skin, { p: [x, 0.57, z] }).add(ball(0.057, 10), '#5b3820', { p: [x - 0.012, 0.585, z], s: [1, 0.9, 1] });
    }
    return { eyes: [0.74, 1.05, 0, 0.145], hat: [0.55, 0.98, 0, 0.5], mood: { drop: 0.55, tilt: -0.15, lid: '#ffd766' } };
  },
  incrociatore(k, L) {
    // Barca del mercato con tenda a righe.
    const S: HullShape = { sheer: 0.18, sternSheer: 0.07, belly: 0.05 };
    k.use('matt').add(hull(L, 0.66, 0.17, { belly: 0.04 }), C.blue, { p: [0, -0.17, 0] }).add(hull(L, 0.72, 0.28, S), C.wood);
    k.add(trim(L * 0.97, 0.7, 0.1, 0.012, { ...S, sheer: 0.07 }), '#7a4522');
    k.use('gloss').add(trim(L * 1.0, 0.72, 0.29, 0.028, S), '#ffffff').add(trim(L * 0.99, 0.725, 0.21, 0.02, { ...S, sheer: 0.13 }), '#2f9e8f');
    k.use('matt').add(hull(L * 0.93, 0.6, 0.02, { sheer: 0.1 }), C.plank, { p: [0, 0.265, 0] });
    for (let i = -2; i <= 2; i++) k.add(box(L * 0.7, 0.006, 0.008, 0.002), '#9c6836', { p: [-0.1, 0.305, i * 0.1] });
    crate(k, -0.42, 0.3, 0.155, '#ff8a1f', true);
    crate(k, -0.42, 0.3, -0.155, '#e23b2e', true);
    crate(k, 0.02, 0.3, 0.155, '#8bc34a');
    crate(k, 0.02, 0.3, -0.155, '#ffd21f');
    crate(k, -0.42, 0.47, 0.0, '#7a2f8f');
    // Tenda.
    k.use('metal');
    for (const x of [-1.16, -0.64]) k.pair(() => cyl(0.014, 0.014, 0.66, 8), C.silver, { p: [x, 0.6, 0.27] });
    k.use('matt');
    for (let i = 0; i < 6; i++) {
      const x = -1.19 + i * 0.116;
      k.add(new THREE.CylinderGeometry(0.33, 0.33, 0.116, 14, 1, false, HALF - 1.05, 2.1), i % 2 ? '#ffffff' : '#2f9e8f', { p: [x, 0.76, 0], r: [0, 0, HALF], s: [0.62, 1, 1.02] });
      k.pair(() => cyl(0.058, 0.058, 0.02, 12), i % 2 ? '#ffffff' : '#2f9e8f', { p: [x, 0.862, 0.292], r: [HALF - 0.3, 0, 0] });
    }
    // Botti e lanterna a prua.
    for (const [x, z] of [[0.5, 0.13], [0.5, -0.15], [0.78, 0]]) {
      k.use('matt').add(lathe([[0, 0], [0.092, 0], [0.118, 0.12], [0.092, 0.24], [0, 0.24]], 16), C.wood, { p: [x, 0.3, z] });
      for (const y of [0.05, 0.19]) k.add(cyl(0.114, 0.114, 0.02, 16), '#4a4652', { p: [x, 0.3 + y, z] }, 'metal');
    }
    k.use('gloss').add(ball(0.05, 10), '#6d1230', { p: [0.78, 0.55, 0], s: [1.4, 0.3, 1.4] });
    k.use('metal').add(tube([[1.16, 0.4, 0], [1.24, 0.66, 0], [1.38, 0.7, 0]], 0.014, 12), C.gold);
    k.light(ball(0.05, 10), '#ffd873', { p: [1.38, 0.62, 0] });
    k.add(cone(0.065, 0.06, 8), C.gold, { p: [1.38, 0.685, 0] });
    return { eyes: [0.42, 0.69, 0, 0.14], hat: [-0.95, 0.94, 0, 0.45], mood: { drop: 0.34, tilt: 0.08, lid: '#c98f52' } };
  },
  sottomarino(k, L) {
    // Il MOSE: paratoia gialla incernierata alla base, con un gabbiano di vedetta.
    k.use('matt').add(box(L, 0.24, 0.8, 0.06), C.concrete, { p: [0, -0.06, 0] });
    for (let i = 0; i < 5; i++) k.add(box(0.1, 0.05, 0.82, 0.015), i % 2 ? '#8b959c' : C.black, { p: [-L / 2 + 0.24 + i * 0.575, 0.05, 0] });
    for (let i = 0; i < 9; i++) k.add(ball(0.05, 7), '#5f9a5a', { p: [-1.2 + i * 0.3, -0.02 + (i % 3) * 0.02, 0.395], s: [1.4, 0.7, 0.5] });
    const lean = -0.5;
    const at = (x: number, up: number, out = 0): V3 => [x, 0.12 + up * Math.cos(lean) - out * Math.sin(lean), 0.2 + up * Math.sin(lean) + out * Math.cos(lean)];
    k.use('gloss').add(box(L * 0.94, 0.92, 0.17, 0.08), C.yellow, { p: at(0, 0.44), r: [lean, 0, 0] });
    for (const x of [-0.98, -0.33, 0.33, 0.98]) k.add(box(0.075, 0.8, 0.05, 0.022), '#eea400', { p: at(x, 0.44, 0.085), r: [lean, 0, 0] });
    for (const u of [0.18, 0.72]) k.add(box(L * 0.88, 0.05, 0.04, 0.018), '#eea400', { p: at(0, u, 0.09), r: [lean, 0, 0] });
    for (let i = 0; i < 9; i++) if (i % 2) k.add(box(0.2, 0.1, 0.02, 0.006), C.black, { p: at(-1.12 + i * 0.28, 0.84, 0.082), r: [lean, 0, -0.0] });
    k.use('metal');
    for (const x of [-0.98, 0, 0.98]) {
      k.add(cyl(0.08, 0.08, 0.17, 16), '#66727c', { p: [x, 0.1, 0.2], r: [0, 0, HALF] });
      k.add(rod([x, 0.08, 0.34], at(x, 0.38, 0.09), 0.026), C.silver);
    }
    for (const u of [0.1, 0.24, 0.38, 0.52, 0.66, 0.8]) k.add(rod(at(0.56, u, 0.12), at(0.74, u, 0.12), 0.011), C.silver);
    for (const x of [0.56, 0.74]) k.add(rod(at(x, 0.04, 0.12), at(x, 0.9, 0.12), 0.013), C.silver);
    // Fasce rosse e bianche, luci di posizione.
    k.use('matt');
    for (const s of [-1, 1]) {
      k.pair(() => cyl(0.045, 0.045, 0.14, 12), C.red, { p: [s * (L / 2 - 0.09), 0.12, 0.3] }).pair(() => cyl(0.045, 0.045, 0.14, 12), '#ffffff', { p: [s * (L / 2 - 0.09), 0.25, 0.3] });
      k.light(ball(0.055, 12), s > 0 ? '#5dff7f' : '#ff4b3a', { p: [s * (L / 2 - 0.09), 0.36, 0.3] }).light(ball(0.055, 12), s > 0 ? '#5dff7f' : '#ff4b3a', { p: [s * (L / 2 - 0.09), 0.36, -0.3] });
    }
    const g = at(-0.84, 0.94);
    gull(k, g[0], g[1], g[2]);
    return { eyes: [0.05, 0.99, -0.26, 0.155], hat: [-0.3, 0.92, -0.28, 0.45], mood: { drop: 0.62, tilt: 0.0, lid: '#eea400' } };
  },
  motovedetta(k, L) {
    // Gondola: scafo sottile e arcuato, ferro a pettine, cuscini e cavallini dorati.
    const S: HullShape = { bow: 0.52, stern: 0.44, taper: 0.45, sheer: 0.5, sternSheer: 0.42 };
    k.use('gloss').add(hull(L, 0.4, 0.2, S), C.black, { p: [0, -0.05, 0] });
    k.use('metal').add(trim(L * 0.99, 0.4, 0.16, 0.012, S), C.gold);
    k.use('matt').add(hull(L * 0.66, 0.3, 0.02, { bow: 0.5, stern: 0.4, sheer: 0.08, sternSheer: 0.06 }), C.wine, { p: [0, 0.165, 0] });
    k.add(box(0.2, 0.1, 0.27, 0.04), C.red, { p: [-0.06, 0.23, 0] }).add(box(0.06, 0.25, 0.28, 0.03), C.red, { p: [-0.18, 0.31, 0], r: [0, 0, 0.16] });
    k.use('metal').add(ring(0.12, 0.016, Math.PI), C.gold, { p: [-0.205, 0.4, 0], r: [0, HALF, 0] }).add(ball(0.025, 8), C.gold, { p: [-0.21, 0.53, 0] });
    for (const z of [-0.07, 0, 0.07]) k.add(ball(0.012, 6), C.gold, { p: [-0.145, 0.34, z] });
    k.pair(() => tube([[0.14, 0.2, 0.17], [0.19, 0.3, 0.17], [0.13, 0.36, 0.17], [0.19, 0.4, 0.17]], 0.014, 12), C.gold, {});
    // Ferro di prua.
    const px = L / 2 - 0.05;
    k.add(tube([[px - 0.1, 0.42, 0], [px + 0.0, 0.58, 0], [px - 0.01, 0.8, 0], [px + 0.05, 0.93, 0]], 0.024, 18), C.silver);
    for (let i = 0; i < 6; i++) k.add(box(0.13, 0.026, 0.026, 0.006), C.silver, { p: [px + 0.075, 0.55 + i * 0.048, 0] });
    k.add(box(0.1, 0.026, 0.026, 0.006), C.silver, { p: [px - 0.06, 0.68, 0] }).add(ball(0.075, 14), C.silver, { p: [px + 0.06, 0.94, 0], s: [1.35, 0.75, 0.3], r: [0, 0, 0.2] });
    k.add(tube([[-L / 2 + 0.1, 0.36, 0], [-L / 2 - 0.02, 0.5, 0], [-L / 2 + 0.03, 0.6, 0], [-L / 2 + 0.1, 0.56, 0]], 0.02, 12), C.silver);
    k.use('matt').add(tube([[-0.42, 0.2, 0.16], [-0.38, 0.34, 0.19], [-0.33, 0.4, 0.2]], 0.02, 8), C.wood);
    gondolier(k, -0.58, 0.24, 0.98);
    return { eyes: [0.34, 0.44, 0, 0.135], hat: [-0.58, 0.96, 0, 0.32], mood: { drop: 0.5, tilt: -0.25, lid: '#3a3846' } };
  },
  fregata(k, L) {
    // Bragozzo chioggiotto con le vele dipinte.
    const S: HullShape = { sheer: 0.22, sternSheer: 0.12, belly: 0.09, bow: 0.3, stern: 0.22 };
    k.use('matt').add(hull(L, 0.68, 0.18, { belly: 0.05, bow: 0.3, stern: 0.22 }), '#7a2a20', { p: [0, -0.18, 0] });
    k.use('gloss').add(hull(L, 0.76, 0.31, S), '#2a6fae').add(trim(L * 1.0, 0.77, 0.31, 0.034, S), '#ffffff').add(trim(L * 0.98, 0.785, 0.2, 0.024, { ...S, sheer: 0.14, sternSheer: 0.07 }), C.red);
    k.use('matt').add(hull(L * 0.95, 0.69, 0.02, S), C.plank, { p: [0, 0.345, 0] });
    for (let i = -2; i <= 2; i++) k.add(box(L * 0.66, 0.006, 0.008, 0.002), '#9c6836', { p: [-0.1, 0.382, i * 0.11] });
    const lug = (x: number, y: number, w: number, h: number, low: string, high: string, sign: 'sole' | 'stella') => {
      const yaw = -0.34;
      const cut = (from: number, to: number) => {
        const at = (u: number, v: number): [number, number] => [(u - 0.5) * w * (1 - 0.08 * v) - v * w * 0.1, v * h + (1 - u) * v * h * 0.24 - (1 - v) * u * h * 0.07];
        const s = new THREE.Shape();
        s.moveTo(...at(0, from));
        s.lineTo(...at(1, from));
        s.lineTo(...at(1, to));
        s.lineTo(...at(0, to));
        s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false }).translate(0, 0, -0.009).rotateY(yaw);
      };
      k.use('matt').add(cut(0, 0.36), low, { p: [x, y, 0] }).add(cut(0.36, 0.44), C.cream, { p: [x, y, 0] }).add(cut(0.44, 1), high, { p: [x, y, 0] });
      const world = (u: number, v: number): V3 => {
        const px = (u - 0.5) * w * (1 - 0.08 * v) - v * w * 0.1;
        return [x + px * Math.cos(yaw), y + v * h + (1 - u) * v * h * 0.24 - (1 - v) * u * h * 0.07, -px * Math.sin(yaw)];
      };
      for (const v of [0, 1]) k.add(rod(world(-0.05, v), world(1.05, v), 0.022, 0.018, 8), C.wood);
      const [cx, cy, cz] = world(0.48, 0.72);
      const r = h * 0.13;
      k.add(cyl(r, r, 0.034, 22), sign === 'sole' ? C.yellow : C.cream, { p: [cx, cy, cz], r: [HALF, 0, -yaw] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const d = r * 1.42;
        k.add(cone(r * 0.27, r * 0.62, 4), sign === 'sole' ? C.yellow : C.cream, { p: [cx + Math.cos(a) * d * Math.cos(yaw), cy + Math.sin(a) * d, cz - Math.cos(a) * d * Math.sin(yaw)], r: [0, yaw, a - HALF], s: [1, 1, 0.4] });
      }
    };
    k.add(cyl(0.028, 0.046, 1.72, 10), C.wood, { p: [-0.36, 1.16, 0] }).add(cyl(0.022, 0.036, 1.2, 10), C.wood, { p: [0.72, 0.92, 0] });
    lug(-0.36, 0.72, 1.12, 0.92, C.wine, '#ee8a2c', 'sole');
    lug(0.72, 0.66, 0.7, 0.62, '#2f9e8f', C.yellow, 'stella');
    k.add(rod([0.72, 1.5, 0], [L / 2 - 0.06, 0.58, 0], 0.007), '#d9bd8a').add(rod([-0.36, 2.0, 0], [-L / 2 + 0.06, 0.5, 0], 0.007), '#d9bd8a');
    // Timone grande, pesce fresco e reti.
    k.add(box(0.13, 0.5, 0.05, 0.02), C.wood, { p: [-L / 2 - 0.02, 0.2, 0], r: [0, 0, 0.14] }).add(rod([-L / 2, 0.5, 0], [-1.02, 0.56, 0.05], 0.022, 0.016, 8), C.wood);
    crate(k, -0.98, 0.33, 0, '#c9dbe6');
    for (let i = 0; i < 3; i++) k.use('gloss').add(ball(0.075, 12), ['#8fb7cf', '#b9d3e0', '#7fa6bf'][i], { p: [-1.05 + i * 0.07, 0.53, -0.06 + i * 0.06], s: [1.7, 0.6, 0.7], r: [0, 0.5 + i * 0.4, 0.3] });
    for (let i = 0; i < 9; i++) k.use('matt').add(ring(0.07 + (i % 3) * 0.018, 0.013), i % 2 ? '#e8862a' : '#c9702a', { p: [0.24 + (i % 3) * 0.045, 0.36 + i * 0.012, 0.17 - (i % 4) * 0.02], r: [HALF + 0.2 * Math.sin(i * 2), 0.3 * Math.cos(i), 0] });
    return { eyes: [1.02, 0.61, 0, 0.145], hat: [0.72, 1.5, 0, 0.36], mood: { drop: 0.4, tilt: 0.5, lid: '#2a6fae' } };
  },
  rimorchiatore(k, L) {
    // Motoscafo di mogano con il tassametro che corre.
    const S: HullShape = { bow: 0.52, stern: 0.08, sheer: 0.15, taper: 0.6, belly: 0.02 };
    k.use('gloss').add(hull(L, 0.62, 0.16, { bow: 0.52, stern: 0.08 }), '#ffffff', { p: [0, -0.14, 0] }).add(hull(L, 0.68, 0.29, S), '#8f431d');
    k.use('metal').add(trim(L * 0.995, 0.69, 0.29, 0.022, S), C.silver).add(trim(L * 0.97, 0.675, 0.09, 0.013, { ...S, sheer: 0.05 }), C.gold);
    k.use('gloss').add(hull(L * 0.94, 0.61, 0.02, S), '#c9803f', { p: [-0.01, 0.3, 0] });
    for (let i = -3; i <= 3; i++) k.use('matt').add(box(0.5 - Math.abs(i) * 0.05, 0.008, 0.009, 0.002), C.cream, { p: [0.44 - Math.abs(i) * 0.03, 0.352, i * 0.062], r: [0, 0, 0.07] });
    // Cabina con tendine, tetto e parabrezza.
    k.use('gloss').add(box(0.78, 0.13, 0.52, 0.04), '#ffffff', { p: [-0.26, 0.36, 0] }).add(box(0.74, 0.15, 0.49, 0.03), C.glass, { p: [-0.26, 0.48, 0] });
    for (const x of [-0.62, -0.38, -0.14, 0.1]) k.pair(() => box(0.035, 0.17, 0.03, 0.008), '#ffffff', { p: [x, 0.48, 0.24] });
    for (const x of [-0.5, -0.26, -0.02]) k.use('matt').pair(() => box(0.18, 0.045, 0.012, 0.004), C.red, { p: [x, 0.53, 0.247] });
    k.use('gloss').add(box(0.86, 0.045, 0.58, 0.02), '#8f431d', { p: [-0.26, 0.575, 0] }).add(box(0.03, 0.19, 0.46, 0.012), '#9fd3ee', { p: [0.24, 0.45, 0], r: [0, 0, 0.5] });
    k.use('metal').pair(() => rod([0.17, 0.35, 0.235], [0.29, 0.54, 0.235], 0.012), C.silver, {}).add(rod([0.19, 0.55, -0.235], [0.19, 0.55, 0.235], 0.012), C.silver);
    // Insegna gialla a scacchi con luce, tassametro.
    k.use('toy').add(box(0.4, 0.15, 0.17, 0.03), C.yellow, { p: [-0.36, 0.67, 0] });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) k.pair(() => box(0.042, 0.03, 0.01, 0.002), C.black, { p: [-0.507 + i * 0.042, 0.64 + j * 0.03 - 0.012, 0.086] });
    k.light(ball(0.045, 10), '#fff2b0', { p: [-0.36, 0.77, 0] });
    k.use('toy').add(box(0.1, 0.09, 0.16, 0.016), C.black, { p: [0.12, 0.62, 0.17] });
    for (let i = 0; i < 3; i++) k.light(box(0.012, 0.045, 0.025, 0.003), '#ff4b3a', { p: [0.172, 0.625, 0.128 + i * 0.042] });
    // Valigie in poppa.
    k.use('matt').add(box(0.13, 0.16, 0.24, 0.025), '#c98f52', { p: [-0.77, 0.4, 0.09] }).add(box(0.11, 0.13, 0.18, 0.025), '#3a8fd9', { p: [-0.77, 0.38, -0.14] }).add(box(0.136, 0.02, 0.246, 0.006), C.wine, { p: [-0.77, 0.42, 0.09] });
    return { eyes: [0.08, 0.75, 0, 0.14], hat: [-0.14, 0.62, 0, 0.4], flag: { at: [-L / 2 + 0.03, 0.66, 0], color: C.red, size: 0.22 }, mood: { drop: 0.52, tilt: 0.24, lid: '#c9803f' } };
  },
  scialuppa(k) {
    // Bricola: tre pali legati, un numero e un gabbiano che si crede il padrone.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const at = (r: number, y: number): V3 => [Math.cos(a) * r - 0.02, y, Math.sin(a) * r];
      const top = 0.84 - i * 0.1;
      k.use('matt').add(rod(at(0.25, -0.3), at(0.1, top), 0.1, 0.085, 14), i === 1 ? '#8a5a30' : C.wood).add(rod(at(0.253, -0.3), at(0.195, 0.12), 0.106, 0.103, 14), '#4f7d4a');
      k.add(cyl(0.075, 0.088, 0.03, 14), '#ffffff', { p: at(0.098, top + 0.005) }).add(cyl(0.05, 0.05, 0.036, 12), '#d9ab6a', { p: at(0.098, top + 0.008) });
      for (let j = 0; j < 4; j++) k.add(ball(0.024, 7), '#2f2a3a', { p: [Math.cos(a) * 0.2 - 0.02 + Math.cos(a + (j - 1.5) * 0.7) * 0.105, 0.06 + (j % 2) * 0.045, Math.sin(a) * 0.2 + Math.sin(a + (j - 1.5) * 0.7) * 0.105], s: [0.8, 1.3, 0.8] });
    }
    k.use('metal');
    for (const y of [0.3, 0.36, 0.42]) k.add(ring(0.268 - (y - 0.3) * 0.2, 0.022), '#5a5866', { p: [-0.02, y, 0], r: [HALF, 0, 0] });
    k.use('toy').add(box(0.03, 0.15, 0.2, 0.012), '#ffffff', { p: [0.21, 0.24, 0.0], r: [0, 0, 0.14] });
    k.add(box(0.012, 0.022, 0.09, 0.003), C.black, { p: [0.222, 0.285, 0], r: [0, 0, 0.14] }).add(box(0.012, 0.1, 0.022, 0.003), C.black, { p: [0.23, 0.24, -0.015], r: [0.35, 0, 0.14] });
    k.light(ball(0.045, 10), '#ffd873', { p: [0.06, 0.79, 0.15] });
    gull(k, -0.05, 0.87, -0.03);
    return { eyes: [0.2, 0.56, 0, 0.12], hat: [0.06, 1.1, -0.03, 0.22], mood: { drop: 0.62, tilt: -0.35, lid: '#c98f52' } };
  },
  canotto(k) {
    // Spritz con salvagente.
    k.use('gloss').add(ring(0.29, 0.095), C.red, { p: [0, 0.05, 0], r: [HALF, 0, 0] });
    for (let i = 0; i < 4; i++) k.add(ring(0.29, 0.098, 0.5), '#ffffff', { p: [0, 0.05, 0], r: [HALF, 0, i * HALF + 0.5] });
    k.add(lathe([[0, 0.05], [0.11, 0.07], [0.2, 0.17], [0.245, 0.32], [0.248, 0.47], [0, 0.475]], 30), '#ff7a1c');
    for (const [x, y, z, a] of [[0.08, 0.47, 0.09, 0.4], [-0.09, 0.48, 0.07, 1.1], [-0.02, 0.465, -0.12, 0.1]] as const) k.use('glass').add(box(0.13, 0.12, 0.13, 0.03), '#eefaff', { p: [x, y, z], r: [0.3, a, 0.25] });
    k.use('glass').add(lathe([[0.02, 0.02], [0.13, 0.045], [0.225, 0.16], [0.27, 0.32], [0.268, 0.5], [0.245, 0.62], [0.255, 0.62], [0.28, 0.5], [0.282, 0.32]], 32), '#ffffff');
    // Fetta d'arancia sul bordo, oliva e cannuccia.
    k.use('gloss').add(cyl(0.15, 0.15, 0.035, 24), '#ff9a1f', { p: [-0.05, 0.64, 0.21], r: [HALF, 0, 0.0] }).add(cyl(0.125, 0.125, 0.041, 24), '#ffc35c', { p: [-0.05, 0.64, 0.21], r: [HALF, 0, 0] });
    for (let i = 0; i < 4; i++) k.add(box(0.235, 0.012, 0.046, 0.003), '#fff0cf', { p: [-0.05, 0.64, 0.21], r: [0, 0, (i / 4) * Math.PI] });
    k.use('matt').add(rod([0.05, 0.4, -0.08], [-0.2, 0.92, -0.2], 0.014, 0.014, 8), '#d9ab6a');
    k.use('gloss').add(ball(0.075, 16), '#7f9c2c', { p: [-0.115, 0.745, -0.16], s: [1, 1.2, 1], r: [0.2, 0, 0.45] }).add(ball(0.027, 8), C.red, { p: [-0.155, 0.825, -0.178] });
    for (let i = 0; i < 7; i++) k.use('matt').add(rod([0.02 + i * 0.022, 0.4 + i * 0.075, -0.02 - i * 0.012], [0.042 + i * 0.022, 0.475 + i * 0.075, -0.032 - i * 0.012], 0.021, 0.021, 10), i % 2 ? '#ffffff' : C.red);
    for (let i = 0; i < 9; i++) k.light(ball(0.012, 6), '#ffe3b8', { p: [Math.cos(i * 2.1) * 0.243, 0.17 + ((i * 0.618) % 1) * 0.25, Math.sin(i * 2.1) * 0.243] });
    return { eyes: [0.24, 0.46, 0, 0.115], hat: [0.0, 0.62, 0, 0.34], mood: { drop: 0.6, tilt: -0.3, lid: '#ff9a4a' } };
  },
};
