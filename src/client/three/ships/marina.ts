import { Kit, ball, box, cone, cyl, dome, hull, lathe, pill, ring, rod, trim, tube, type HullShape, type V3 } from '../kit';
import { HALF, TAU, type Fleet } from './types';

const C = { hull: '#6b95bf', deck: '#dcb57c', plank: '#b98d56', white: '#fbfcfd', red: '#e8432f', dark: '#22354b', yellow: '#ffc531', steel: '#a9b8c6', glass: '#2f5f86' };
const SHAPE: HullShape = { sheer: 0.17, belly: 0.03 };

function base(k: Kit, L: number, w: number): void {
  k.use('toy').add(hull(L, w * 0.96, 0.17, { belly: 0.04 }), C.red, { p: [0, -0.17, 0] });
  k.add(hull(L, w, 0.27, SHAPE), C.hull);
  k.add(trim(L * 0.985, w * 0.99, 0.045, 0.013), '#ffffff');
  k.use('matt').add(hull(L * 0.92, w * 0.84, 0.025, SHAPE), C.deck, { p: [-0.02, 0.278, 0] });
  for (let i = -2; i <= 2; i++) k.add(box(L * 0.66, 0.006, 0.008, 0.002), C.plank, { p: [-L * 0.08, 0.318, i * w * 0.13] });
  k.use('toy').add(trim(L * 0.99, w * 0.98, 0.3, 0.02, SHAPE), '#ffffff');
  // Ringhiera.
  k.use('metal');
  const n = Math.round(L * 4.2);
  for (let i = 0; i <= n; i++) {
    const x = -L * 0.4 + (i / n) * L * 0.68;
    k.pair(() => cyl(0.008, 0.008, 0.12, 5), C.steel, { p: [x, 0.36, w * 0.47] });
  }
  k.pair(() => rod([-L * 0.4, 0.42, 0], [L * 0.28, 0.42, 0], 0.009), C.steel, { p: [0, 0, w * 0.47] });
  // Oblò e ancora.
  for (let i = 0; i < Math.round(L * 1.7); i++) {
    const x = -L * 0.36 + i * 0.52;
    k.pair(() => cyl(0.04, 0.04, 0.02, 14), C.steel, { p: [x, 0.165, w * 0.505], r: [HALF, 0, 0] });
    k.pair(() => cyl(0.026, 0.026, 0.026, 12), C.dark, { p: [x, 0.165, w * 0.508], r: [HALF, 0, 0] });
  }
  k.pair(() => ring(0.05, 0.014, Math.PI), C.dark, { p: [L * 0.35, 0.16, w * 0.33], r: [0.2, 0.62, Math.PI] });
  k.pair(() => cyl(0.011, 0.011, 0.12, 6), C.dark, { p: [L * 0.35, 0.18, w * 0.335] });
  k.use('toy');
}

function turret(k: Kit, x: number, y: number, s = 1, back = false): void {
  const d = back ? -1 : 1;
  k.use('metal').add(cyl(0.17 * s, 0.18 * s, 0.05 * s, 20), C.steel, { p: [x, y + 0.02 * s, 0] });
  k.use('toy').add(box(0.27 * s, 0.13 * s, 0.25 * s, 0.05), C.white, { p: [x, y + 0.1 * s, 0] });
  k.add(box(0.03 * s, 0.05 * s, 0.19 * s, 0.01), C.dark, { p: [x + d * 0.13 * s, y + 0.1 * s, 0] });
  k.use('metal');
  k.pair(() => cyl(0.022 * s, 0.03 * s, 0.34 * s, 10), '#52657a', { p: [x + d * 0.27 * s, y + 0.13 * s, 0.055 * s], r: [0, 0, d * (-HALF + 0.14)] });
  k.pair(() => cyl(0.031 * s, 0.031 * s, 0.04 * s, 10), C.dark, { p: [x + d * 0.43 * s, y + 0.152 * s, 0.055 * s], r: [0, 0, d * (-HALF + 0.14)] });
  k.use('toy');
}

function funnel(k: Kit, x: number, y: number, h = 0.34, r = 0.1): void {
  k.add(cyl(r, r * 1.15, h, 20), C.red, { p: [x, y + h / 2, 0], r: [0, 0, 0.12] });
  k.add(cyl(r * 1.03, r * 1.05, h * 0.18, 20), '#ffffff', { p: [x - h * 0.035, y + h * 0.66, 0], r: [0, 0, 0.12] });
  k.add(cyl(r * 1.1, r * 1.04, h * 0.2, 20), C.dark, { p: [x - h * 0.06, y + h, 0], r: [0, 0, 0.12] });
  k.add(cyl(r * 0.8, r * 0.8, 0.012, 16), '#0d1722', { p: [x - h * 0.075, y + h * 1.105, 0], r: [0, 0, 0.12] });
}

/** Piano di sovrastruttura con finestre una per una. */
function cabin(k: Kit, x: number, y: number, w: number, h: number, d: number, panes: number): void {
  k.use('toy').add(box(w, h, d, 0.045), C.white, { p: [x, y + h / 2, 0] });
  k.add(box(w + 0.05, 0.03, d + 0.05, 0.012), C.hull, { p: [x, y + h, 0] });
  k.use('gloss');
  for (let i = 0; i < panes; i++) {
    const px = x - w / 2 + (w * (i + 0.7)) / (panes + 0.4);
    k.pair(() => box((w / panes) * 0.56, h * 0.4, 0.016, 0.006), C.glass, { p: [px, y + h * 0.56, d / 2] });
  }
  for (const z of [-0.26, 0, 0.26]) k.add(box(0.016, h * 0.4, d * 0.21, 0.006), C.glass, { p: [x + w / 2, y + h * 0.56, z * d] });
  k.use('toy');
}

const buoy = (k: Kit, x: number, y: number, z: number, r = 0.062) => {
  k.pair(() => ring(r, 0.022), '#ff6a2a', { p: [x, y, z] });
  for (const a of [0, HALF]) k.pair(() => box(r * 2.5, 0.02, 0.046, 0.006), '#ffffff', { p: [x, y, z], r: [0, 0, a + 0.78] });
};

function jet(k: Kit, x: number, z: number, yaw: number, color: string): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (dx: number, dy: number, dz: number): [number, number, number] => [x + dx * c + dz * s, 0.44 + dy, z - dx * s + dz * c];
  k.use('gloss').add(pill(0.042, 0.26), color, { p: at(0, 0, 0), r: [0, yaw, HALF] });
  k.add(cone(0.042, 0.13, 12), '#ffffff', { p: at(0.21, 0, 0), r: [0, yaw, -HALF] });
  k.add(cone(0.21, 0.3, 3), color, { p: at(-0.04, -0.005, 0), r: [0, yaw, -HALF], s: [0.07, 1, 1] });
  k.add(ball(0.035, 10), C.glass, { p: at(0.08, 0.035, 0), s: [1.5, 0.8, 0.8] });
  for (const d of [-1, 1]) k.add(box(0.09, 0.09, 0.014, 0.004), '#ffffff', { p: at(-0.16, 0.06, d * 0.045), r: [d * 0.3, yaw, 0.35] });
  k.use('toy');
}

/** Automobilina, o furgoncino con il carico sul tetto. */
function car(k: Kit, x: number, z: number, color: string, van = false): void {
  k.use('gloss').add(box(0.32, 0.09, 0.17, 0.035), color, { p: [x, 0.385, z] });
  const cab = van ? 0.26 : 0.17;
  k.add(box(cab, 0.09, 0.15, 0.03), color, { p: [x - 0.015, 0.46, z] }).add(box(cab + 0.012, 0.05, 0.156, 0.012), C.glass, { p: [x - 0.015, 0.462, z] });
  k.add(box(cab - 0.03, 0.02, 0.145, 0.008), color, { p: [x - 0.015, 0.505, z] });
  for (const dx of [-0.1, 0.1]) for (const d of [-1, 1]) k.use('matt').add(cyl(0.038, 0.038, 0.03, 12), '#23262b', { p: [x + dx, 0.345, z + d * 0.08], r: [HALF, 0, 0] });
  for (const d of [-1, 1]) k.light(ball(0.016, 6), '#fff3c0', { p: [x + 0.16, 0.39, z + d * 0.055] });
  if (van) {
    k.use('matt').add(box(0.13, 0.06, 0.11, 0.012), '#b9773b', { p: [x - 0.04, 0.545, z] }).add(box(0.13, 0.012, 0.012, 0.003), '#f3e2b8', { p: [x - 0.04, 0.58, z] });
    k.use('gloss').add(ring(0.045, 0.02), '#ff5ea0', { p: [x + 0.07, 0.535, z], r: [HALF, 0, 0] });
  }
  k.use('toy');
}

export const marina: Fleet = {
  ammiraglia(k, L) {
    k.add(hull(L, 0.62, 0.18, { belly: 0.04 }), C.red, { p: [0, -0.18, 0] });
    k.add(hull(L * 0.98, 0.68, 0.28, { belly: 0.03, sheer: 0, sternSheer: 0 }), C.hull);
    k.add(trim(L * 0.985, 0.67, 0.045, 0.013), '#ffffff');
    for (let i = 0; i < 9; i++) k.pair(() => box(0.1, 0.05, 0.02, 0.008), C.dark, { p: [-1.8 + i * 0.42, 0.18, 0.345] });
    // Ponte di volo con pista obliqua.
    k.use('matt').add(box(L * 0.99, 0.07, 0.8, 0.03), '#3a4a5c', { p: [0, 0.35, 0] });
    k.add(box(2.6, 0.07, 0.24, 0.03), '#3a4a5c', { p: [-0.7, 0.35, 0.42] });
    k.use('toy').add(box(L * 0.995, 0.03, 0.83, 0.012), C.white, { p: [0, 0.31, 0] });
    for (let i = 0; i < 9; i++) k.add(box(0.26, 0.008, 0.035, 0.003), '#ffffff', { p: [-L / 2 + 0.4 + i * 0.5, 0.389, 0.14], r: [0, 0.07, 0] });
    k.add(box(L * 0.92, 0.008, 0.018, 0.003), C.yellow, { p: [0, 0.389, 0.34] });
    for (let i = 0; i < 4; i++) k.add(box(0.03, 0.008, 0.62, 0.003), C.yellow, { p: [L / 2 - 0.13 - i * 0.075, 0.389, 0] });
    k.add(ring(0.17, 0.014), '#ffffff', { p: [1.42, 0.385, 0.05], r: [HALF, 0, 0] });
    for (const z of [-0.05, 0.05]) k.add(box(0.13, 0.008, 0.022, 0.003), '#ffffff', { p: [1.42, 0.389, 0.05 + z] });
    k.add(box(0.022, 0.008, 0.1, 0.003), '#ffffff', { p: [1.42, 0.389, 0.05] });
    for (let i = 0; i < 11; i++) k.light(ball(0.017, 6), i % 2 ? '#7dffb0' : '#ffe27a', { p: [-L / 2 + 0.24 + i * 0.44, 0.4, 0.385] });
    // Isola di comando.
    cabin(k, 0.32, 0.38, 0.86, 0.2, 0.27, 5);
    cabin(k, 0.38, 0.59, 0.56, 0.17, 0.25, 3);
    k.add(box(0.36, 0.06, 0.22, 0.02), C.white, { p: [0.36, 0.8, 0] });
    funnel(k, -0.02, 0.58, 0.24, 0.075);
    k.use('metal').add(cyl(0.016, 0.022, 0.5, 8), C.steel, { p: [0.16, 1.0, 0] });
    for (const y of [0.92, 1.04]) k.add(rod([0.16, y, -0.13], [0.16, y, 0.13], 0.01), C.steel);
    k.use('toy');
    jet(k, -1.95, 0.12, 0.45, C.yellow);
    jet(k, -1.42, 0.16, 0.45, '#ff7a4d');
    jet(k, 1.0, -0.2, 0.1, '#4fc3f7');
    jet(k, 1.92, 0.12, 0, C.red);
    const radar = new Kit().use('metal').add(box(0.03, 0.09, 0.3, 0.012), C.steel).add(cyl(0.012, 0.012, 0.1, 6), C.steel, { p: [0, -0.07, 0] });
    return {
      eyes: [0.5, 0.92, 0, 0.12], hat: [0.3, 0.86, 0, 0.42], spin: [{ kit: radar, at: [0.16, 1.3, 0], axis: 'y', speed: 1.8 }],
      flag: { at: [-L / 2 + 0.06, 0.8, 0], color: C.red, size: 0.26 }, mood: { drop: 0.3, tilt: 0.16 },
    };
  },
  corazzata(k, L) {
    base(k, L, 0.78);
    cabin(k, -0.12, 0.3, 1.34, 0.17, 0.5, 7);
    cabin(k, 0.06, 0.48, 0.78, 0.16, 0.4, 4);
    k.add(box(0.36, 0.1, 0.56, 0.03), C.white, { p: [0.24, 0.7, 0] });
    funnel(k, -0.2, 0.62, 0.36, 0.1);
    funnel(k, -0.52, 0.46, 0.38, 0.1);
    turret(k, 0.82, 0.29, 1.15);
    turret(k, 1.24, 0.31, 0.92);
    turret(k, -1.12, 0.29, 1.12, true);
    buoy(k, 0.3, 0.38, 0.27);
    // Scialuppe, albero e gran pavese.
    k.pair(() => hull(0.36, 0.13, 0.09), '#ff8a3c', { p: [-0.52, 0.5, 0.29] });
    k.use('metal').add(cyl(0.016, 0.026, 0.72, 8), C.steel, { p: [0.0, 1.0, 0] });
    k.add(rod([0, 1.18, -0.16], [0, 1.18, 0.16], 0.011), C.steel);
    k.add(rod([0, 1.34, 0], [1.72, 0.5, 0], 0.006), C.dark).add(rod([0, 1.34, 0], [-1.72, 0.52, 0], 0.006), C.dark);
    k.use('matt');
    for (let i = 0; i < 9; i++) {
      const t = (i + 1) / 10;
      for (const [ex, ey] of [[1.72, 0.5], [-1.72, 0.52]]) {
        k.add(cone(0.055, 0.1, 3), [C.red, C.yellow, '#ffffff', '#2f6fe0'][i % 4], { p: [ex * t, 1.34 + (ey - 1.34) * t - 0.05, 0], r: [Math.PI, 0, 0], s: [1, 1, 0.2] });
      }
    }
    k.use('toy');
    return { eyes: [0.32, 0.86, 0, 0.14], hat: [0.1, 0.76, 0, 0.45], flag: { at: [-1.76, 0.74, 0], color: C.red, size: 0.3 }, mood: { drop: 0.42, tilt: 0.32 } };
  },
  incrociatore(k, L) {
    base(k, L, 0.68);
    cabin(k, -0.12, 0.3, 0.92, 0.17, 0.44, 5);
    cabin(k, 0.08, 0.48, 0.48, 0.16, 0.36, 3);
    funnel(k, -0.32, 0.46, 0.32, 0.095);
    turret(k, 0.7, 0.29, 1.02);
    buoy(k, -0.12, 0.38, 0.24);
    k.use('metal');
    for (const [a, b] of [[-0.08, -0.08], [-0.08, 0.08], [0.08, 0]]) k.add(rod([-0.86 + a, 0.3, b], [-0.86, 0.84, 0], 0.014), C.steel);
    k.add(cyl(0.05, 0.05, 0.02, 12), C.steel, { p: [-0.86, 0.84, 0] });
    k.add(cyl(0.03, 0.04, 0.06, 10), C.dark, { p: [1.08, 0.36, 0] });
    k.use('toy');
    const radar = new Kit().use('metal').add(dome(0.17), '#ffffff', { r: [0, 0, HALF], s: [0.45, 1, 1] }).add(rod([0, 0, 0], [-0.15, 0, 0], 0.01), C.steel).add(ball(0.03, 8), C.red, { p: [-0.16, 0, 0] });
    return { eyes: [0.2, 0.76, 0, 0.13], hat: [0.0, 0.66, 0, 0.42], spin: [{ kit: radar, at: [-0.86, 0.98, 0], axis: 'y', speed: 1.6 }], mood: { drop: 0.25, tilt: 0.1 } };
  },
  sottomarino(k, L) {
    k.use('gloss').add(pill(0.32, L - 0.64), C.yellow, { r: [0, 0, HALF], p: [0, 0.02, 0] });
    k.add(cyl(0.327, 0.327, 0.09, 28), C.red, { p: [0.98, 0.02, 0], r: [0, 0, HALF] });
    k.add(cyl(0.327, 0.327, 0.09, 28), C.red, { p: [-0.86, 0.02, 0], r: [0, 0, HALF] });
    k.use('matt').add(box(L * 0.62, 0.035, 0.22, 0.012), C.plank, { p: [0.05, 0.335, 0] });
    for (let i = 0; i < 9; i++) k.add(box(0.012, 0.012, 0.22, 0.003), '#8d6636', { p: [-0.75 + i * 0.2, 0.352, 0] });
    k.use('gloss').add(box(0.62, 0.32, 0.27, 0.13), C.yellow, { p: [0.12, 0.48, 0] });
    k.add(box(0.66, 0.05, 0.31, 0.024), C.red, { p: [0.12, 0.635, 0] });
    k.use('metal').add(cyl(0.028, 0.028, 0.46, 10), C.steel, { p: [-0.1, 0.84, 0] });
    k.add(cyl(0.045, 0.045, 0.17, 12), C.steel, { p: [-0.05, 1.07, 0], r: [0, 0, HALF] });
    k.use('gloss').add(cyl(0.036, 0.036, 0.012, 12), '#7fe3ff', { p: [0.04, 1.07, 0], r: [0, 0, HALF] });
    for (const x of [-0.5, 0.0, 0.5]) {
      k.use('metal').pair(() => ring(0.085, 0.022), C.steel, { p: [x, 0.13, 0.3], r: [-0.35, 0, 0] });
      k.use('gloss').pair(() => ball(0.075, 12), '#7fe3ff', { p: [x, 0.125, 0.275], s: [1, 1, 0.5] });
    }
    k.use('metal');
    for (let i = 0; i < 12; i++) for (const x of [0.98, -0.86]) k.add(ball(0.014, 6), '#ffe9b0', { p: [x, 0.02 + Math.cos((i / 12) * TAU) * 0.33, Math.sin((i / 12) * TAU) * 0.33] });
    k.use('gloss').add(box(0.2, 0.52, 0.05, 0.02), C.red, { p: [-L / 2 + 0.12, 0.14, 0], r: [0, 0, 0.12] });
    k.add(box(0.2, 0.05, 0.62, 0.02), C.red, { p: [-L / 2 + 0.14, 0.02, 0] });
    k.pair(() => box(0.22, 0.04, 0.2, 0.018), C.red, { p: [0.66, 0.12, 0.36], r: [0, 0, 0.15] });
    const prop = new Kit().use('metal').add(ball(0.06, 10), '#d9a441');
    for (let i = 0; i < 4; i++) prop.add(ball(0.12, 10), '#e8b85a', { p: [0, Math.cos(i * HALF) * 0.14, Math.sin(i * HALF) * 0.14], s: [0.22, i % 2 ? 0.6 : 1.1, i % 2 ? 1.1 : 0.6], r: [0, 0.5, 0] });
    return { eyes: [0.3, 0.75, 0, 0.13], hat: [0.08, 0.66, 0, 0.42], spin: [{ kit: prop, at: [-L / 2 - 0.05, 0.02, 0], axis: 'x', speed: 7 }], mood: { drop: 0.36, tilt: -0.12, lid: '#ffd766' } };
  },
  motovedetta(k, L) {
    k.add(hull(L, 0.6, 0.15), C.dark, { p: [0, -0.15, 0] });
    k.use('gloss').add(hull(L, 0.64, 0.25, { sheer: 0.14, belly: 0.03 }), C.white);
    k.add(trim(L * 0.99, 0.65, 0.12, 0.028, { sheer: 0.14 }), C.red);
    k.use('matt').add(hull(L * 0.86, 0.5, 0.02, { sheer: 0.1 }), C.deck, { p: [-0.02, 0.27, 0] });
    k.use('toy').add(box(0.62, 0.2, 0.42, 0.06), C.red, { p: [-0.14, 0.37, 0] });
    k.use('gloss').add(box(0.44, 0.13, 0.38, 0.045), C.glass, { p: [-0.08, 0.5, 0] });
    k.use('toy').add(box(0.54, 0.045, 0.44, 0.02), C.white, { p: [-0.12, 0.58, 0] });
    k.light(ball(0.05, 10), '#5fd4ff', { p: [-0.32, 0.64, 0] });
    k.use('metal').add(cyl(0.055, 0.055, 0.025, 12), C.steel, { p: [-0.32, 0.6, 0] });
    k.pair(() => rod([0.15, 0.42, 0.2], [0.66, 0.46, 0.09], 0.01), C.steel, {});
    for (const [x, z] of [[0.3, 0.17], [0.5, 0.125]]) k.pair(() => cyl(0.008, 0.008, 0.14, 5), C.steel, { p: [x, 0.36, z] });
    k.add(cyl(0.035, 0.045, 0.07, 10), C.yellow, { p: [0.58, 0.33, 0] });
    buoy(k, -0.4, 0.38, 0.23, 0.055);
    k.use('toy').pair(() => pill(0.045, 0.08), '#2b2f36', { p: [0.1, 0.1, 0.335] }).pair(() => pill(0.045, 0.08), '#2b2f36', { p: [-0.5, 0.1, 0.33] });
    k.add(box(0.14, 0.26, 0.13, 0.04), C.dark, { p: [-L / 2 + 0.0, 0.2, 0] });
    return { eyes: [0.06, 0.7, 0, 0.13], hat: [-0.16, 0.62, 0, 0.4], flag: { at: [-0.7, 0.7, 0], color: C.red, size: 0.24 }, mood: { drop: 0.16, tilt: 0.22 } };
  },
  fregata(k, L) {
    // Traghetto con le auto sul ponte e il portellone di prua già mezzo aperto.
    const S: HullShape = { bow: 0.3, stern: 0.12, sheer: 0.1 };
    k.use('toy').add(hull(L, 0.7, 0.17, { bow: 0.3, stern: 0.12 }), C.dark, { p: [0, -0.17, 0] });
    k.use('gloss').add(hull(L, 0.76, 0.27, S), '#1f9c8c');
    k.add(trim(L * 0.985, 0.76, 0.15, 0.03, { ...S, sheer: 0.05 }), '#ffffff').add(trim(L, 0.77, 0.29, 0.026, S), C.yellow);
    k.use('matt').add(hull(L * 0.95, 0.69, 0.02, S), '#5d6b78', { p: [0, 0.285, 0] });
    for (const z of [-0.115, 0.115]) for (let i = 0; i < 9; i++) k.add(box(0.15, 0.006, 0.018, 0.002), '#ffffff', { p: [-1.15 + i * 0.26, 0.323, z] });
    car(k, 0.92, -0.01, '#ffc531', true);
    car(k, 0.5, 0.215, C.red);
    car(k, 0.52, -0.215, '#4fa8e8');
    car(k, -0.98, 0.2, '#ff8fb3');
    car(k, -1.0, -0.2, '#9bd05a', true);
    // Ponte sopraelevato con plancia, su quattro gambe.
    for (const x of [-0.62, 0.12]) k.use('toy').pair(() => box(0.1, 0.42, 0.06, 0.02), C.white, { p: [x, 0.5, 0.34] });
    k.add(box(0.98, 0.05, 0.78, 0.022), C.white, { p: [-0.25, 0.71, 0] }).add(box(1.0, 0.026, 0.8, 0.01), '#1f9c8c', { p: [-0.25, 0.685, 0] });
    cabin(k, -0.2, 0.735, 0.6, 0.18, 0.5, 4);
    funnel(k, -0.52, 0.76, 0.28, 0.085);
    k.use('metal').add(cyl(0.012, 0.018, 0.34, 8), C.steel, { p: [-0.3, 1.08, 0] }).add(rod([-0.3, 1.17, -0.11], [-0.3, 1.17, 0.11], 0.009), C.steel);
    buoy(k, -0.62, 0.8, 0.36, 0.05);
    k.use('toy').add(box(0.4, 0.045, 0.42, 0.016), C.yellow, { p: [L / 2 - 0.08, 0.45, 0], r: [0, 0, 0.72] });
    for (let i = 0; i < 4; i++) k.add(box(0.02, 0.05, 0.34, 0.006), C.dark, { p: [L / 2 - 0.19 + i * 0.075, 0.36 + i * 0.065, 0], r: [0, 0, 0.72] });
    return { eyes: [0.02, 1.02, 0, 0.14], hat: [-0.16, 0.92, 0, 0.42], flag: { at: [-L / 2 + 0.1, 0.68, 0], color: C.yellow, size: 0.24 }, mood: { drop: 0.6, tilt: -0.1 } };
  },
  rimorchiatore(k, L) {
    // Piccolo, tozzo e circondato di copertoni.
    const S: HullShape = { bow: 0.46, stern: 0.3, sheer: 0.17, belly: 0.05 };
    k.use('toy').add(hull(L, 0.7, 0.18, { bow: 0.46, stern: 0.3 }), C.red, { p: [0, -0.18, 0] });
    k.use('gloss').add(hull(L, 0.78, 0.3, S), '#27507d').add(trim(L * 0.995, 0.79, 0.3, 0.04, S), C.yellow);
    k.use('matt').add(hull(L * 0.93, 0.7, 0.02, S), C.deck, { p: [-0.01, 0.315, 0] });
    for (const x of [-0.56, -0.2, 0.16]) k.pair(() => ring(0.083, 0.042), '#25282e', { p: [x, 0.14, 0.425] });
    k.add(tube([[0.5, 0.27, 0.3], [0.78, 0.33, 0.14], [L / 2, 0.36, 0], [0.78, 0.33, -0.14], [0.5, 0.27, -0.3]], 0.075, 22), '#2d3138');
    cabin(k, 0.12, 0.31, 0.68, 0.21, 0.48, 3);
    cabin(k, 0.2, 0.55, 0.42, 0.2, 0.38, 2);
    funnel(k, -0.16, 0.52, 0.38, 0.12);
    // Verricello e gancio da traino.
    k.use('metal').add(cyl(0.1, 0.1, 0.24, 18), C.steel, { p: [-0.52, 0.43, 0], r: [HALF, 0, 0] }).pair(() => cyl(0.14, 0.14, 0.03, 18), C.dark, { p: [-0.52, 0.43, 0.135], r: [HALF, 0, 0] });
    k.use('matt');
    for (let i = 0; i < 5; i++) k.add(ring(0.104, 0.016), '#e2c48c', { p: [-0.52, 0.43, -0.08 + i * 0.04] });
    k.add(tube([[-0.52, 0.54, 0], [-0.72, 0.5, 0.02], [-0.86, 0.4, 0]], 0.016, 10), '#e2c48c');
    k.use('metal').add(ring(0.045, 0.016, Math.PI * 1.5), C.yellow, { p: [-0.87, 0.35, 0] });
    k.light(ball(0.034, 8), '#ff5a4a', { p: [0.14, 0.82, 0.16] }).light(ball(0.034, 8), '#5dff7f', { p: [0.14, 0.82, -0.16] });
    buoy(k, -0.12, 0.42, 0.26, 0.055);
    return { eyes: [0.33, 0.88, 0, 0.145], hat: [0.12, 0.8, 0, 0.42], mood: { drop: 0.34, tilt: 0.42 } };
  },
  scialuppa(k) {
    // Boa di segnalazione con un serpente che ci si è affezionato.
    k.use('gloss').add(lathe([[0, -0.22], [0.26, -0.18], [0.36, -0.04], [0.37, 0.1], [0.3, 0.19], [0, 0.21]], 28), C.red);
    k.add(cyl(0.374, 0.374, 0.075, 28), '#ffffff', { p: [0, 0.045, 0] });
    k.use('metal');
    for (const a of [0.78, 2.36, 3.93, 5.5]) k.add(rod([Math.cos(a) * 0.23, 0.18, Math.sin(a) * 0.23], [Math.cos(a) * 0.07, 0.74, Math.sin(a) * 0.07], 0.018), C.steel);
    k.add(ring(0.14, 0.013), C.steel, { p: [0, 0.48, 0], r: [HALF, 0, 0] }).add(cyl(0.11, 0.11, 0.04, 18), C.yellow, { p: [0, 0.75, 0] });
    k.light(ball(0.055, 12), '#ffe27a', { p: [-0.05, 0.81, 0] });
    const coil = Array.from({ length: 30 }, (_, i): V3 => {
      const t = i / 29;
      const a = 2.6 + t * 13.2;
      const q = 0.33 - 0.2 * t;
      return [Math.cos(a) * q, 0.23 + 0.46 * t, Math.sin(a) * q];
    });
    const [hx, , hz] = coil[29];
    k.use('gloss').add(tube([...coil, [hx * 0.4 + 0.06, 0.8, hz * 0.4], [0.1, 0.9, 0]], 0.052, 120), '#5cbd3f');
    for (let i = 1; i < 29; i += 2) k.add(ball(0.03, 8), '#ffd84a', { p: [coil[i][0] * 1.13, coil[i][1] + 0.028, coil[i][2] * 1.13], s: [1, 0.7, 1] });
    k.add(cone(0.045, 0.12, 10), '#5cbd3f', { p: [coil[0][0] + 0.03, coil[0][1] - 0.01, coil[0][2] - 0.05], r: [-HALF, 0, 0.5] });
    k.add(ball(0.12, 18), '#5cbd3f', { p: [0.13, 0.9, 0], s: [1.3, 0.72, 1.05] });
    k.add(tube([[0.27, 0.87, 0], [0.33, 0.85, 0], [0.37, 0.87, 0.02]], 0.011, 8), '#ff3b52');
    return { eyes: [0.13, 0.99, 0, 0.095], hat: [0.03, 0.98, 0, 0.3], mood: { drop: 0.45, tilt: 0.05, lid: '#3f9a2c' } };
  },
  canotto(k) {
    // Gommone rattoppato con un fuoribordo troppo grande.
    k.use('gloss').add(tube([[-0.36, 0.06, 0.24], [-0.1, 0.06, 0.265], [0.14, 0.08, 0.24], [0.31, 0.12, 0.12], [0.35, 0.14, 0], [0.31, 0.12, -0.12], [0.14, 0.08, -0.24], [-0.1, 0.06, -0.265], [-0.36, 0.06, -0.24]], 0.105, 54), '#ff7a2a');
    k.pair(() => ball(0.105, 14), '#ff7a2a', { p: [-0.36, 0.06, 0.24] }).pair(() => cone(0.075, 0.12, 14), '#e5611a', { p: [-0.42, 0.06, 0.24], r: [0, 0, HALF] });
    k.pair(() => tube([[-0.36, 0.165, 0.27], [-0.1, 0.168, 0.3], [0.14, 0.186, 0.275]], 0.016, 14), '#ffffff', {});
    k.use('matt').add(box(0.6, 0.04, 0.42, 0.016), '#3c4c5d', { p: [-0.05, 0.02, 0] }).add(box(0.12, 0.035, 0.44, 0.014), C.deck, { p: [-0.02, 0.17, 0] });
    // Toppe con i punti.
    for (const [x, z, a, c] of [[-0.16, 0.31, 0.2, '#ffd84a'], [0.24, 0.24, -0.7, '#7fd0ff'], [-0.24, -0.3, 0.1, '#ff9ec4']] as const) {
      k.add(box(0.13, 0.012, 0.11, 0.005), c, { p: [x, 0.158, z], r: [z > 0 ? 0.5 : -0.5, a, 0] });
      for (const d of [-0.045, 0, 0.045]) k.add(box(0.012, 0.016, 0.03, 0.003), C.dark, { p: [x + d, 0.166, z + (z > 0 ? 0.045 : -0.045)], r: [z > 0 ? 0.5 : -0.5, a, 0] });
    }
    // Motore.
    k.use('toy').add(box(0.05, 0.22, 0.34, 0.015), C.dark, { p: [-0.3, 0.14, 0] });
    k.use('gloss').add(box(0.17, 0.2, 0.19, 0.06), C.white, { p: [-0.38, 0.38, 0] }).add(box(0.176, 0.05, 0.196, 0.02), C.red, { p: [-0.38, 0.35, 0] });
    k.use('metal').add(cyl(0.03, 0.03, 0.4, 10), C.dark, { p: [-0.39, 0.12, 0] }).add(rod([-0.3, 0.33, 0], [-0.12, 0.38, 0.05], 0.014), C.steel);
    k.use('matt').add(ball(0.026, 8), C.dark, { p: [-0.12, 0.38, 0.05], s: [1.6, 1, 1] });
    // Pompa a pedale, indispensabile.
    k.use('gloss').add(dome(0.075, 14), C.yellow, { p: [0.07, 0.05, 0.09] });
    k.use('matt').add(tube([[0.1, 0.07, 0.09], [0.17, 0.09, 0.02], [0.2, 0.12, -0.1]], 0.012, 10), C.dark);
    return { eyes: [0.24, 0.31, 0, 0.12], hat: [-0.38, 0.48, 0, 0.3], mood: { drop: 0.5, tilt: -0.3, lid: '#ff9d5c' } };
  },
};
