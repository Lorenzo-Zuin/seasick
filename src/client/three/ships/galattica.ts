import * as THREE from 'three';
import { Kit, ball, box, cone, cyl, dome, lathe, pill, ring, rod, tube, type V3 } from '../kit';
import { HALF, TAU, type Fleet } from './types';

const C = { white: '#eef1fa', grey: '#c3cade', violet: '#6a48e0', dark: '#2a2350', cyan: '#4df3ff', pink: '#ff5ad1', red: '#ff4b4b', green: '#7dff6b', blue: '#2450c8', gold: '#f5b52b', steel: '#8f9bb8', window: '#ffe9a3' };

const engine = (k: Kit, x: number, y: number, z: number, r: number, color = C.cyan) => {
  k.use('metal').add(cyl(r * 1.25, r * 0.85, r * 1.6, 20), C.steel, { p: [x, y, z], r: [0, 0, HALF] }).add(ring(r * 1.22, r * 0.16), C.dark, { p: [x - r * 0.8, y, z], r: [0, HALF, 0] });
  k.light(ball(r, 14), color, { p: [x - r * 0.72, y, z], s: [0.55, 1, 1] }).light(cone(r * 0.6, r * 2.2, 12), '#e8fdff', { p: [x - r * 1.7, y, z], r: [0, 0, HALF] });
};

const curve = (pts: [number, number][], n = 30): [number, number][] =>
  new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(n).map((p) => [Math.max(0, p.x), p.y]);

const porthole = (k: Kit, x: number, y: number, z: number, r: number, tilt: number, rim = C.gold) => {
  k.use('metal').pair(() => ring(r, r * 0.26), rim, { p: [x, y, z], r: [tilt, 0, 0] });
  k.pair(() => ball(r * 0.95, 14), '#58c8ff', { p: [x, y - 0.006, z - 0.02], s: [1, 1, 0.45], r: [tilt, 0, 0] });
};

export const galattica: Fleet = {
  ammiraglia(k, L) {
    // Navetta spaziale con la stiva aperta e una mucca prelevata per errore.
    const y = 0.26;
    const body = curve([[0.2, -2.1], [0.3, -1.9], [0.315, -1], [0.315, 1.2], [0.27, 1.72], [0.17, 2.08], [0.06, 2.3], [0, 2.34]], 44);
    k.use('gloss').add(lathe(body, 36), C.white, { r: [0, 0, -HALF], p: [0, y, 0], s: [1, 1, 1] });
    k.use('matt').add(lathe(body.map(([r, x]) => [r * 1.02, x]), 36).scale(1, 0.995, 1), '#2b2a38', { r: [0, 0, -HALF], p: [0, y - 0.05, 0], s: [1, 1, 0.97] });
    k.add(ball(0.13, 20), '#2b2a38', { p: [2.2, y - 0.01, 0], s: [1.35, 0.98, 1] });
    // Ali a delta con il bordo d'attacco scuro.
    const wing = (grow: number, d: number) => {
      const s = new THREE.Shape();
      s.moveTo(1.1 + grow, 0);
      s.quadraticCurveTo(0.2, 0.2, -0.7 + grow, 0.31);
      s.quadraticCurveTo(-1.2 + grow, 0.4, -1.5 + grow, 0.46 + grow * 0.2);
      s.lineTo(-2.05, 0.46 + grow * 0.2);
      s.lineTo(-2.1, 0);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 });
    };
    for (const s of [-1, 1]) {
      k.use('matt').add(wing(0.05, 0.03), '#2b2a38', { p: [0, y - 0.12, 0], r: [s * HALF, 0, 0] });
      k.use('gloss').add(wing(0, 0.03), C.white, { p: [0, y - (s > 0 ? 0.07 : 0.1), 0], r: [s * HALF, 0, 0] });
      k.use('toy').add(box(0.34, 0.02, 0.36, 0.008), C.violet, { p: [-1.84, y - 0.055, s * 0.27] }).add(box(0.05, 0.022, 0.36, 0.008), C.pink, { p: [-1.6, y - 0.055, s * 0.27] });
      k.light(ball(0.032, 8), s > 0 ? C.green : C.red, { p: [-1.5, y - 0.05, s * 0.47] });
    }
    // Cabina con vetri a spicchi.
    k.use('gloss');
    for (const a of [-0.78, -0.26, 0.26, 0.78]) k.add(box(0.16, 0.02, 0.105, 0.012), '#1d3a63', { p: [1.83, y + Math.cos(a) * 0.243, Math.sin(a) * 0.243], r: [a, 0, -0.42] });
    k.pair(() => box(0.15, 0.1, 0.02, 0.012), '#1d3a63', { p: [1.58, y + 0.13, 0.262], r: [-0.45, 0.1, 0] });
    // Fasce colorate sui fianchi e finestrini accesi.
    k.use('gloss').pair(() => box(2.7, 0.035, 0.014, 0.005), C.violet, { p: [-0.25, y + 0.07, 0.309], r: [-0.2, 0, 0] }).pair(() => box(2.7, 0.02, 0.014, 0.005), C.pink, { p: [-0.25, y + 0.025, 0.314], r: [-0.08, 0, 0] });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.light(box(0.06, 0.035, 0.014, 0.005), C.window, { p: [-1.45 + i * 0.3, y + 0.125, s * 0.29] });
    // Stiva aperta.
    k.use('toy').add(box(1.42, 0.05, 0.36, 0.02), '#59617c', { p: [0.42, y + 0.27, 0] });
    for (let i = 0; i < 6; i++) k.add(box(0.03, 0.03, 0.36, 0.008), C.steel, { p: [-0.2 + i * 0.25, y + 0.3, 0] });
    for (const s of [-1, 1]) {
      k.use('gloss').add(new THREE.CylinderGeometry(0.3, 0.3, 1.42, 14, 1, true, 0, 0.95), C.white, { p: [0.42, y + 0.2, s * 0.03], r: [s * (HALF + 0.35) + (s < 0 ? 0.95 : 0), 0, HALF] });
      k.use('metal').add(rod([-0.29, y + 0.3, s * 0.2], [1.13, y + 0.3, s * 0.2], 0.022), C.gold);
    }
    k.use('toy').add(ball(0.13, 18), C.white, { p: [0.36, y + 0.46, 0], s: [1.5, 1, 1] }).add(ball(0.1, 16), C.white, { p: [0.6, y + 0.58, 0], s: [1.1, 1, 0.95] }).add(ball(0.068, 14), '#ffb3b8', { p: [0.69, y + 0.55, 0], s: [0.9, 0.8, 1.15] });
    for (const [x, h, z, r] of [[0.28, 0.55, 0.07, 0.07], [0.44, 0.48, -0.11, 0.06], [0.22, 0.44, -0.1, 0.06], [0.42, 0.42, 0.12, 0.055], [0.6, 0.66, -0.04, 0.05]]) k.add(ball(r, 12), C.dark, { p: [x, y + h, z], s: [1, 0.8, 0.7] });
    k.pair(() => ball(0.017, 8), C.dark, { p: [0.68, y + 0.62, 0.05] }).pair(() => ball(0.04, 10), C.white, { p: [0.57, y + 0.63, 0.115], s: [0.6, 0.5, 1.2] }).pair(() => cone(0.018, 0.06, 8), C.gold, { p: [0.58, y + 0.69, 0.05] });
    for (const x of [0.24, 0.48]) k.pair(() => cyl(0.03, 0.03, 0.12, 8), C.white, { p: [x, y + 0.34, 0.07] });
    k.use('glass').add(ball(0.2, 24), '#c9f4ff', { p: [0.62, y + 0.6, 0] });
    k.use('metal').add(tube([[1.02, y + 0.3, 0.12], [0.96, y + 0.62, 0.16], [0.7, y + 0.86, 0.1], [0.6, y + 0.82, 0.04]], 0.022, 18), C.steel).add(ball(0.04, 10), C.gold, { p: [0.96, y + 0.62, 0.16] }).add(ball(0.04, 10), C.gold, { p: [0.6, y + 0.82, 0.04] });
    // Deriva, serbatoi di coda e motori.
    const fin = new THREE.Shape();
    fin.moveTo(0.62, 0);
    fin.quadraticCurveTo(0.2, 0.1, -0.12, 0.66);
    fin.lineTo(-0.4, 0.7);
    fin.lineTo(-0.3, 0);
    fin.closePath();
    k.use('gloss').add(new THREE.ExtrudeGeometry(fin, { depth: 0.045, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.022), C.white, { p: [-1.72, y + 0.26, 0] });
    k.pair(() => box(0.26, 0.1, 0.012, 0.004), C.violet, { p: [-1.93, y + 0.74, 0.044] }).pair(() => box(0.28, 0.035, 0.012, 0.004), C.pink, { p: [-1.9, y + 0.64, 0.044] });
    k.pair(() => pill(0.1, 0.36), C.white, { p: [-1.86, y + 0.19, 0.18], r: [0, 0, HALF] });
    engine(k, -L / 2 + 0.24, y + 0.12, 0, 0.1);
    engine(k, -L / 2 + 0.24, y - 0.09, 0.13, 0.09);
    engine(k, -L / 2 + 0.24, y - 0.09, -0.13, 0.09);
    return { eyes: [1.36, 0.68, 0, 0.175], hat: [1.2, 0.66, 0, 0.5], hover: 0.12, mood: { drop: 0.3, tilt: 0.14 } };
  },
  corazzata(k, L) {
    // Razzo da fumetto.
    const y = 0.24;
    k.use('gloss').add(lathe(curve([[0.21, -L / 2 + 0.34], [0.33, -0.9], [0.385, -0.05], [0.33, 0.75], [0.25, 1.12]]), 30), C.white, { r: [0, 0, -HALF], p: [0, y, 0] });
    k.add(lathe(curve([[0.252, 1.1], [0.2, 1.35], [0.11, 1.62], [0.03, 1.8], [0, 1.84]], 16), 26), C.red, { r: [0, 0, -HALF], p: [0, y, 0] });
    k.use('metal').add(ring(0.254, 0.022), C.gold, { p: [1.11, y, 0], r: [0, HALF, 0] }).add(cyl(0.014, 0.026, 0.2, 8), C.gold, { p: [L / 2 + 0.02, y, 0], r: [0, 0, -HALF] }).add(ball(0.035, 10), C.gold, { p: [L / 2 + 0.12, y, 0] });
    // Fascia a scacchi.
    k.use('gloss');
    for (let row = 0; row < 2; row++) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.add(box(0.1, 0.012, 0.155, 0.003), (i + row) % 2 ? C.red : C.white, { p: [-0.62 + row * 0.1, y + Math.cos(a) * 0.375, Math.sin(a) * 0.375], r: [a, 0, 0] });
    }
    k.use('metal').add(ring(0.362, 0.014), C.steel, { p: [-0.69, y, 0], r: [0, HALF, 0] }).add(ring(0.385, 0.014), C.steel, { p: [-0.45, y, 0], r: [0, HALF, 0] });
    // Pinne curve.
    const s = new THREE.Shape();
    s.moveTo(0.5, 0.02);
    s.quadraticCurveTo(0.2, 0.16, -0.12, 0.4);
    s.quadraticCurveTo(-0.3, 0.44, -0.34, 0.3);
    s.quadraticCurveTo(-0.2, 0.18, -0.22, 0.02);
    s.closePath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const fin = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.02);
      k.use('gloss').add(fin, C.red, { p: [-L / 2 + 0.62, y + Math.cos(a) * 0.2, Math.sin(a) * 0.2], r: [a, 0, 0] });
      k.use('metal').add(ball(0.045, 10), C.gold, { p: [-L / 2 + 0.29, y + Math.cos(a) * 0.56, Math.sin(a) * 0.56] });
    }
    k.use('metal').add(lathe([[0.12, 0], [0.13, 0.06], [0.2, 0.18], [0.22, 0.22]], 22), C.dark, { r: [0, 0, HALF], p: [-L / 2 + 0.4, y, 0] });
    k.light(ball(0.17, 16), '#ffdf6b', { p: [-L / 2 + 0.18, y, 0], s: [0.7, 1, 1] }).light(cone(0.13, 0.36, 14), '#ff9a2e', { p: [-L / 2 + 0.0, y, 0], r: [0, 0, HALF] });
    porthole(k, 0.62, y + 0.17, 0.3, 0.105, -0.55);
    porthole(k, 0.16, y + 0.17, 0.33, 0.085, -0.5);
    porthole(k, -0.2, y + 0.17, 0.335, 0.085, -0.5);
    return { eyes: [0.5, 0.68, 0, 0.165], hat: [0.02, 0.62, 0, 0.55], hover: 0.14, mood: { drop: 0.24, tilt: 0.26, lid: '#ff7a7a' } };
  },
  incrociatore(k) {
    // Disco volante con pilota verde sotto la cupola.
    k.use('metal').add(lathe(curve([[0.0, -0.1], [0.42, -0.06], [0.86, 0.02], [1.0, 0.09], [0.86, 0.17], [0.5, 0.26], [0.36, 0.3]], 34), 44), '#cfd6ea', { p: [0, 0.14, 0], s: [1.3, 1, 0.44] });
    k.use('gloss').add(ring(1.0, 0.045), C.violet, { p: [0, 0.23, 0], r: [HALF, 0, 0], s: [1.3, 0.44, 1] });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.light(ball(0.045, 8), [C.cyan, C.pink, C.window, C.green][i % 4], { p: [Math.cos(a) * 1.13, 0.29, Math.sin(a) * 0.385] });
      if (i % 2) k.use('metal').add(rod([Math.cos(a) * 0.56, 0.4, Math.sin(a) * 0.2], [Math.cos(a) * 1.04, 0.32, Math.sin(a) * 0.36], 0.009), C.steel);
    }
    k.use('metal').add(ring(0.42, 0.04), C.gold, { p: [0, 0.42, 0], r: [HALF, 0, 0], s: [1.08, 0.86, 1] });
    // Pilota.
    k.use('toy').add(ball(0.21, 20), '#6fe05c', { p: [0, 0.6, 0], s: [1.02, 1.05, 1.05] }).add(ball(0.17, 14), C.violet, { p: [0, 0.4, 0], s: [1.2, 0.7, 1] });
    k.pair(() => tube([[0, 0.78, 0.07], [-0.02, 0.9, 0.12], [0.02, 0.96, 0.18]], 0.014, 8), '#6fe05c', {});
    for (const z of [-0.18, 0.18]) k.light(ball(0.036, 8), C.pink, { p: [0.02, 0.97, z] });
    k.pair(() => tube([[0.1, 0.46, 0.14], [0.24, 0.5, 0.16], [0.28, 0.44, 0.06]], 0.024, 10), '#6fe05c', {});
    k.use('glass').add(dome(0.44, 30), '#c9f4ff', { p: [0, 0.43, 0], s: [1.05, 1.42, 0.84] });
    const beam = new Kit().light(ring(0.3, 0.03), C.cyan, { r: [HALF, 0, 0] });
    for (let i = 0; i < 5; i++) beam.light(ball(0.045, 8), i % 2 ? C.pink : C.green, { p: [Math.cos((i / 5) * TAU) * 0.3, 0, Math.sin((i / 5) * TAU) * 0.3] });
    return { eyes: [0.09, 0.69, 0, 0.125], hat: [-0.02, 1.02, 0, 0.36], hover: 0.2, spin: [{ kit: beam, at: [0, 0.02, 0], axis: 'y', speed: 3 }], mood: { drop: 0.4, tilt: -0.2, lid: '#58c046' } };
  },
  sottomarino(k) {
    // Satellite spia: corpo in pellicola dorata e pannelli solari.
    k.use('metal').add(new THREE.CylinderGeometry(0.31, 0.31, 0.62, 8, 3), C.gold, { p: [0, 0.27, 0], r: [0, Math.PI / 8, HALF] });
    for (const x of [-0.31, 0.31]) k.add(cyl(0.25, 0.3, 0.07, 8), '#d2932a', { p: [x * 1.1, 0.27, 0], r: [0, 0, x > 0 ? -HALF : HALF] });
    k.use('toy').add(cyl(0.325, 0.325, 0.1, 8), C.white, { p: [0.05, 0.27, 0], r: [0, Math.PI / 8, HALF] });
    for (let i = 0; i < 9; i++) k.use('metal').add(box(0.1, 0.02, 0.08, 0.006), '#ffcf5e', { p: [-0.18, 0.27 + Math.cos(i * 0.7) * 0.3, Math.sin(i * 0.7) * 0.3], r: [i * 0.7, 0, 0.2] });
    for (const s of [-1, 1]) {
      k.use('metal').add(rod([s * 0.36, 0.27, 0], [s * 0.56, 0.27, 0], 0.03), C.steel);
      const put = (dx: number, dy: number, dz: number): V3 => [s * (0.95 + dx), 0.27 + dy * Math.cos(0.38) - dz * Math.sin(0.38), dy * Math.sin(0.38) + dz * Math.cos(0.38)];
      k.use('gloss').add(box(0.8, 0.03, 0.72, 0.012), '#1b3da8', { p: put(0, 0, 0), r: [0.38, 0, 0] });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.add(box(0.17, 0.014, 0.2, 0.004), (i + j) % 2 ? '#3a6bf0' : '#2d5be0', { p: put(-0.29 + i * 0.193, 0.017, -0.226 + j * 0.226), r: [0.38, 0, 0] });
      k.use('metal');
      for (const z of [-0.36, 0.36]) k.add(box(0.83, 0.045, 0.03, 0.01), C.white, { p: put(0, 0, z), r: [0.38, 0, 0] });
      for (const x of [-0.4, 0.4]) k.add(box(0.03, 0.045, 0.74, 0.01), C.white, { p: put(x, 0, 0), r: [0.38, 0, 0] });
    }
    // Parabola, antenne, obiettivo.
    k.add(cyl(0.024, 0.03, 0.2, 10), C.steel, { p: [-0.2, 0.62, 0] });
    k.pair(() => rod([-0.3, 0.5, 0.12], [-0.6, 0.84, 0.3], 0.011), C.steel, {}).pair(() => ball(0.03, 8), C.red, { p: [-0.61, 0.85, 0.305] });
    k.use('toy').add(cyl(0.12, 0.14, 0.13, 20), C.dark, { p: [0.16, 0.14, 0.33], r: [HALF - 0.3, 0, 0] });
    k.use('gloss').add(ball(0.09, 14), '#8f7bff', { p: [0.16, 0.12, 0.395], s: [1, 1, 0.4] });
    k.light(ball(0.035, 8), C.red, { p: [0.3, 0.46, 0.2] }).light(ball(0.035, 8), C.green, { p: [0.3, 0.46, -0.2] });
    const dish = new Kit().use('toy').add(lathe(curve([[0.02, 0], [0.12, 0.025], [0.2, 0.08], [0.24, 0.14]], 10), 26), C.white, { r: [0, 0, -0.75] }).use('metal').add(rod([0, 0, 0], [0.14, 0.15, 0], 0.01), C.steel).add(ball(0.03, 8), C.red, { p: [0.15, 0.16, 0] });
    dish.use('toy').add(lathe(curve([[0.0, -0.015], [0.12, 0.012], [0.205, 0.07], [0.25, 0.135]], 10), 26), C.grey, { r: [0, 0, -0.75] });
    return { eyes: [0.12, 0.62, 0, 0.145], hat: [0.08, 0.64, 0, 0.42], hover: 0.18, spin: [{ kit: dish, at: [-0.2, 0.74, 0], axis: 'y', speed: 0.9 }], mood: { drop: 0.5, tilt: 0.1, lid: C.gold } };
  },
  motovedetta(k) {
    // Capsula di rientro con scudo termico e astronauta che saluta.
    const y = 0.27;
    k.use('toy').add(lathe(curve([[0.4, -0.34], [0.36, -0.12], [0.27, 0.22], [0.2, 0.42], [0.15, 0.5]], 18), 32), C.white, { r: [0, 0, -HALF], p: [0.06, y, 0] });
    k.use('matt').add(lathe(curve([[0.0, -0.16], [0.24, -0.12], [0.4, 0.0], [0.42, 0.05], [0.4, 0.07]], 14), 32), '#4b3b46', { r: [0, 0, -HALF], p: [-0.33, y, 0] });
    k.use('metal').add(ring(0.408, 0.024), C.gold, { p: [-0.27, y, 0], r: [0, HALF, 0] }).add(ring(0.31, 0.016), C.steel, { p: [0.16, y, 0], r: [0, HALF, 0] });
    k.use('gloss').add(lathe([[0, 0.0], [0.15, 0.0], [0.17, 0.06], [0.12, 0.16], [0, 0.18]], 22), C.red, { r: [0, 0, -HALF], p: [0.54, y, 0] });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.use('toy').add(box(0.42, 0.012, 0.012, 0.003), C.grey, { p: [-0.02, y + Math.cos(a) * 0.362, Math.sin(a) * 0.362], r: [a, 0, -0.27] });
      if (i % 2) k.use('gloss').add(box(0.12, 0.014, 0.1, 0.006), C.violet, { p: [-0.18, y + Math.cos(a) * 0.402, Math.sin(a) * 0.402], r: [a, 0, -0.2] });
    }
    porthole(k, 0.08, y + 0.16, 0.285, 0.085, -0.55);
    k.use('metal').pair(() => rod([-0.2, y + 0.3, 0.2], [-0.42, y + 0.62, 0.38], 0.011), C.steel, {}).pair(() => rod([0.66, y, 0.08], [0.82, y, 0.2], 0.012), C.steel, {});
    for (const s of [-1, 1]) k.light(ball(0.036, 8), C.pink, { p: [-0.43, y + 0.63, s * 0.385] });
    // Astronauta legato con il cavo.
    k.use('toy').add(pill(0.07, 0.09), C.white, { p: [-0.44, 0.52, -0.02], r: [0, 0, 0.5] }).add(box(0.07, 0.13, 0.12, 0.025), C.grey, { p: [-0.52, 0.53, -0.02], r: [0, 0, 0.5] }).add(ball(0.09, 16), C.white, { p: [-0.5, 0.7, -0.02] });
    k.use('gloss').add(ball(0.072, 14), '#ffb03a', { p: [-0.465, 0.705, 0.012], s: [1, 0.85, 1] });
    k.use('toy').add(rod([-0.42, 0.58, 0.06], [-0.34, 0.74, 0.16], 0.026, 0.024, 8), C.white).add(ball(0.034, 8), C.red, { p: [-0.33, 0.76, 0.17] }).add(tube([[-0.42, 0.48, -0.08], [-0.2, 0.68, -0.16], [0, 0.6, -0.1]], 0.01, 14), C.gold);
    k.light(ball(0.13, 14), C.cyan, { p: [-0.5, y, 0], s: [0.4, 1.3, 1.3] });
    return { eyes: [0.26, 0.58, 0, 0.14], hat: [-0.02, 0.62, 0, 0.42], hover: 0.14, mood: { drop: 0.2, tilt: -0.1 } };
  },
  fregata(k, L) {
    // Caccia a quattro ali, con cerotti e un robottino di scorta.
    const y = 0.28;
    k.use('gloss').add(lathe(curve([[0.14, -1.12], [0.22, -0.95], [0.25, -0.35], [0.21, 0.3], [0.13, 0.95], [0.06, 1.26], [0, 1.31]], 40), 32), C.white, { r: [0, 0, -HALF], p: [0, y, 0] });
    k.add(lathe(curve([[0.138, 0.92], [0.102, 1.12], [0.06, 1.27], [0, 1.325]], 16), 28), C.red, { r: [0, 0, -HALF], p: [0, y, 0] });
    k.use('metal').add(ring(0.142, 0.014), C.steel, { p: [0.9, y, 0], r: [0, HALF, 0] }).add(ring(0.232, 0.018), C.steel, { p: [-0.02, y, 0], r: [0, HALF, 0] });
    const plane = new THREE.Shape();
    plane.moveTo(0.02, 0.1);
    plane.lineTo(-0.4, 0.42);
    plane.lineTo(-0.98, 0.42);
    plane.lineTo(-0.92, 0.1);
    plane.closePath();
    const band = new THREE.Shape();
    band.moveTo(-0.245, 0.3);
    band.lineTo(-0.35, 0.38);
    band.lineTo(-0.975, 0.38);
    band.lineTo(-0.957, 0.3);
    band.closePath();
    const flat = (s: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).translate(0, 0, -d / 2);
    for (const s of [-1, 1]) for (const up of [-1, 1]) {
      const tilt = 0.36;
      const r: V3 = [s * (HALF - up * tilt), 0, 0];
      const at = (q: number): [number, number] => [y + up * q * Math.sin(tilt), s * q * Math.cos(tilt)];
      k.use('gloss').add(flat(plane, 0.028), C.white, { p: [0, y, 0], r }).add(flat(band, 0.044), up > 0 ? C.red : C.violet, { p: [0, y, 0], r });
      const [ey, ez] = at(0.24);
      engine(k, -0.98, ey, ez, 0.075, up > 0 ? C.pink : C.cyan);
      k.use('gloss').add(pill(0.075, 0.42), C.grey, { p: [-0.68, ey, ez], r: [0, 0, HALF] });
      const [gy, gz] = at(0.43);
      k.use('metal').add(rod([-0.98, gy, gz], [-0.02, gy, gz], 0.026, 0.016, 10), C.dark).add(cyl(0.036, 0.036, 0.2, 12), C.steel, { p: [-0.72, gy, gz], r: [0, 0, HALF] });
      k.light(ball(0.024, 8), up > 0 ? C.red : C.green, { p: [0.0, gy, gz] });
    }
    // Abitacolo con pilota e robottino dietro.
    k.use('toy').add(ball(0.1, 16), '#6fe05c', { p: [0.2, y + 0.27, 0] }).add(ball(0.106, 14), '#ff8a1f', { p: [0.185, y + 0.295, 0], s: [1, 0.85, 1.04] }).pair(() => ball(0.018, 8), C.dark, { p: [0.288, y + 0.255, 0.035] });
    k.use('glass').add(ball(0.19, 26), '#c9f4ff', { p: [0.24, y + 0.19, 0], s: [1.6, 1.1, 0.86] });
    k.use('metal').add(ring(0.17, 0.014, Math.PI), C.gold, { p: [0.14, y + 0.19, 0], r: [0, HALF, 0], s: [0.96, 1.22, 1] });
    k.use('toy').add(cyl(0.09, 0.09, 0.12, 18), C.white, { p: [-0.26, y + 0.26, 0] }).add(dome(0.09, 18), '#3a6bf0', { p: [-0.26, y + 0.32, 0] }).add(ring(0.091, 0.012), C.steel, { p: [-0.26, y + 0.32, 0], r: [HALF, 0, 0] });
    k.light(ball(0.024, 8), C.red, { p: [-0.185, y + 0.36, 0.03] });
    // Cerotti incrociati.
    for (const s of [-1, 1]) for (const a of [0.7, -0.7]) k.use('matt').add(box(0.18, 0.045, 0.012, 0.005), '#ffd9a8', { p: [0.5, y + 0.03, s * 0.185], r: [0, 0, a] });
    return { eyes: [0.68, y + 0.27, 0, 0.145], hat: [-0.26, y + 0.4, 0, 0.36], hover: 0.17, mood: { drop: 0.44, tilt: 0.5, lid: '#ff7a7a' } };
  },
  rimorchiatore(k) {
    // Rover a sei ruote, finito in acqua per una svista del navigatore.
    for (const x of [-0.58, 0, 0.58]) {
      k.use('matt').pair(() => cyl(0.18, 0.18, 0.15, 22), '#3a3650', { p: [x, 0.08, 0.35], r: [HALF, 0, 0] });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        k.pair(() => box(0.03, 0.05, 0.16, 0.008), '#5a5478', { p: [x + Math.cos(a) * 0.178, 0.08 + Math.sin(a) * 0.178, 0.35], r: [0, 0, a + HALF] });
      }
      k.use('metal').pair(() => cyl(0.1, 0.1, 0.16, 18), C.grey, { p: [x, 0.08, 0.35], r: [HALF, 0, 0] }).pair(() => ball(0.045, 10), C.gold, { p: [x, 0.08, 0.43], s: [1, 1, 0.6] });
      k.pair(() => rod([x, 0.1, 0.27], [x * 0.55, 0.34, 0.2], 0.026), C.steel, {});
    }
    k.use('metal').add(box(1.06, 0.12, 0.42, 0.04), C.gold, { p: [0, 0.31, 0] });
    for (let i = 0; i < 7; i++) k.pair(() => box(0.1, 0.05, 0.02, 0.008), '#ffcf5e', { p: [-0.42 + i * 0.14, 0.31 + (i % 2) * 0.02, 0.212], r: [0, 0, (i % 3) * 0.3 - 0.3] });
    k.use('gloss').add(box(1.14, 0.12, 0.48, 0.045), C.white, { p: [0, 0.42, 0] }).pair(() => box(0.7, 0.028, 0.012, 0.004), C.violet, { p: [-0.1, 0.43, 0.242] });
    k.add(box(0.72, 0.03, 0.54, 0.01), '#1b3da8', { p: [-0.24, 0.5, 0] });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.add(box(0.155, 0.014, 0.155, 0.004), (i + j) % 2 ? '#3a6bf0' : '#2d5be0', { p: [-0.5 + i * 0.173, 0.518, -0.172 + j * 0.172] });
    // Testa con le telecamere e braccio con un fiore appena raccolto.
    k.use('metal').add(cyl(0.032, 0.045, 0.38, 12), C.steel, { p: [0.36, 0.66, 0] });
    k.use('gloss').add(box(0.17, 0.15, 0.4, 0.05), C.white, { p: [0.36, 0.88, 0] });
    k.use('metal').add(rod([0.54, 0.42, 0.14], [0.68, 0.62, 0.14], 0.026, 0.024, 8), C.steel).add(rod([0.68, 0.62, 0.14], [0.84, 0.46, 0.12], 0.022, 0.018, 8), C.steel).add(ball(0.036, 10), C.gold, { p: [0.68, 0.62, 0.14] });
    k.use('matt').add(rod([0.84, 0.4, 0.12], [0.83, 0.64, 0.12], 0.01), '#4c9a3a').add(ball(0.03, 8), C.gold, { p: [0.83, 0.66, 0.12] });
    for (let i = 0; i < 6; i++) k.add(ball(0.03, 8), C.pink, { p: [0.83 + Math.cos(i * 1.047) * 0.048, 0.66 + Math.sin(i * 1.047) * 0.048, 0.12], s: [1, 1, 0.5] });
    k.light(ball(0.028, 8), C.red, { p: [-0.6, 0.5, 0.2] }).light(ball(0.028, 8), C.green, { p: [-0.6, 0.5, -0.2] });
    k.use('metal').add(cyl(0.016, 0.02, 0.2, 8), C.steel, { p: [-0.42, 0.62, 0] });
    const dish = new Kit().use('toy').add(lathe(curve([[0.02, 0], [0.1, 0.02], [0.16, 0.065], [0.19, 0.11]], 10), 24), C.white, { r: [0, 0, -0.75] }).add(lathe(curve([[0, -0.014], [0.1, 0.008], [0.165, 0.055], [0.2, 0.105]], 10), 24), C.grey, { r: [0, 0, -0.75] }).use('metal').add(rod([0, 0, 0], [0.11, 0.12, 0], 0.009), C.steel).add(ball(0.024, 8), C.red, { p: [0.115, 0.125, 0] });
    return { eyes: [0.45, 0.93, 0, 0.14], hat: [0.3, 0.96, 0, 0.4], hover: 0.08, spin: [{ kit: dish, at: [-0.42, 0.73, 0], axis: 'y', speed: 1.1 }], mood: { drop: 0.3, tilt: -0.32 } };
  },
  scialuppa(k) {
    // Pianetino con anello e luna personale.
    const y = 0.34;
    k.use('gloss').add(ball(0.275, 30), '#ffb75e', { p: [0, y, 0] });
    for (const [h, w, c] of [[0.13, 0.035, '#ff8f4d'], [0.03, 0.03, '#ffe0a3'], [-0.08, 0.045, '#ff8f4d'], [-0.18, 0.03, '#ffe0a3']] as const) k.add(cyl(Math.sqrt(0.277 ** 2 - (h + w / 2) ** 2), Math.sqrt(0.277 ** 2 - (h - w / 2) ** 2), w, 34), c, { p: [0, y + h, 0] });
    k.add(ball(0.06, 14), '#ff7a4d', { p: [0.13, y - 0.02, 0.235], s: [1.3, 0.8, 0.35], r: [0, 0.5, 0] });
    for (const [a, b, c] of [[0.325, 0.36, C.violet], [0.368, 0.405, C.pink], [0.412, 0.435, C.cyan]] as const) k.use('metal').add(lathe([[a, -0.008], [b, -0.008], [b, 0.008], [a, 0.008], [a, -0.008]], 46), c, { p: [0, y, 0], r: [0.26, 0, -0.16] });
    for (let i = 0; i < 6; i++) k.light(ball(0.014, 6), C.window, { p: [Math.cos(i * 1.05 + 0.3) * 0.388, y + 0.012 - Math.sin(i * 1.05 + 0.3) * 0.1 - Math.cos(i * 1.05 + 0.3) * 0.062, Math.sin(i * 1.05 + 0.3) * 0.375] });
    const moon = new Kit().use('matt').add(ball(0.06, 14), '#dfe5f5', { p: [0.36, 0, 0] }).add(ball(0.018, 8), '#aab3cc', { p: [0.4, 0.03, 0.025] }).add(ball(0.013, 8), '#aab3cc', { p: [0.37, 0.05, -0.02] });
    return { eyes: [0.13, y + 0.25, 0, 0.12], hat: [-0.04, y + 0.27, 0, 0.36], hover: 0.12, spin: [{ kit: moon, at: [0, y + 0.3, 0], axis: 'y', speed: 1.5 }], mood: { drop: 0.42, tilt: -0.15, lid: '#ff9b52' } };
  },
  canotto(k) {
    // Meteorite con la coda ancora calda.
    const y = 0.26;
    const rock = new THREE.IcosahedronGeometry(0.3, 2).toNonIndexed();
    const pos = rock.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const q = 1 + 0.1 * Math.sin(px * 13 + 1) * Math.cos(pz * 11) + 0.07 * Math.sin(py * 17 + pz * 9);
      pos.setXYZ(i, px * q * 1.06, py * q * 0.95, pz * q);
    }
    rock.computeVertexNormals();
    k.use('matt').add(rock, '#8471a8', { p: [0.08, y, 0] });
    for (const [a, h, r] of [[0.5, 0.12, 0.075], [1.5, -0.03, 0.09], [2.4, 0.16, 0.06], [-0.7, 0.06, 0.08], [-1.7, 0.1, 0.07], [0.1, -0.1, 0.055]] as const) {
      const q = Math.sqrt(0.29 ** 2 - h * h);
      k.add(ball(r, 14), '#584878', { p: [0.08 + Math.cos(a) * q, y + h, Math.sin(a) * q], s: [0.4, 1, 1], r: [0, -a, 0] }).add(ring(r * 0.98, r * 0.24), '#9d8bc2', { p: [0.08 + Math.cos(a) * q * 1.02, y + h, Math.sin(a) * q * 1.02], r: [0, HALF - a, 0] });
    }
    // Fiamme.
    for (const [dx, dy, dz, r, h, c] of [[0, 0, 0, 0.2, 0.42, '#ff6a2a'], [0.02, 0.1, 0.09, 0.11, 0.32, '#ff9a2e'], [0.02, 0.08, -0.11, 0.11, 0.3, '#ff9a2e'], [0.02, -0.1, 0.05, 0.1, 0.27, '#ffb02e'], [-0.02, 0.02, 0.02, 0.11, 0.46, '#ffe27a']] as const) {
      k.light(cone(r, h, 12), c, { p: [-0.2 - h * 0.24 + dx, y + dy + 0.02, dz], r: [0, 0, HALF - 0.12] });
    }
    for (const [x, h, z] of [[-0.36, 0.4, 0.13], [-0.4, 0.22, -0.12], [-0.33, 0.47, -0.05]]) k.light(ball(0.022, 8), '#ffd873', { p: [x, h, z] });
    return { eyes: [0.24, y + 0.22, 0, 0.12], hat: [0.04, y + 0.28, 0, 0.36], hover: 0.14, mood: { drop: 0.5, tilt: -0.5, lid: '#6d5a94' } };
  },
};
