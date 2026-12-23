import * as THREE from 'three';
import { Kit, ball, box, cyl, dome, hull, lathe, pill, ring, rod, tube, type V3 } from './kit';

export interface Island {
  group: THREE.Group;
  beam: THREE.Mesh;
  lamp: THREE.Mesh;
  flag: THREE.Mesh;
  umbrella: THREE.Group;
}

/** Sasso o collina dal profilo irregolare. */
function rock(r: number, seed: number, rough = 0.16, seg = 14): THREE.BufferGeometry {
  const g = ball(r, seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
    const k = 1 + rough * (Math.sin(x * 4.1 + seed) * Math.cos(z * 3.7 - seed) + 0.6 * Math.sin(y * 6.3 + seed * 2 + x * 2.2));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Palma con tronco curvo ad anelli e foglie che ricadono. */
function palm(k: Kit, x: number, y: number, z: number, h: number, lean: number): void {
  const top: V3 = [x + lean, y + h, z];
  k.use('matt').add(tube([[x, y - 0.6, z], [x + lean * 0.15, y + h * 0.35, z], [x + lean * 0.55, y + h * 0.75, z], top], 0.3, 18), '#a8764a');
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    k.add(ring(0.3, 0.07), '#8a5c36', { p: [x + lean * t ** 1.6, y + h * t, z], r: [Math.PI / 2, 0, 0] });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const long = 2.7 + (i % 3) * 0.35;
    const at = (d: number, up: number): V3 => [top[0] + Math.cos(a) * d, top[1] + up, top[2] + Math.sin(a) * d];
    k.add(tube([at(0, 0), at(long * 0.4, 0.75), at(long * 0.78, 0.35), at(long, -0.75)], 0.24, 12), i % 2 ? '#3fa25a' : '#57b862');
  }
  for (const [dx, dz] of [[0.35, 0.2], [-0.25, 0.35], [0.05, -0.38]]) k.add(ball(0.32, 10), '#7b4a2b', { p: [top[0] + dx, top[1] - 0.3, top[2] + dz] });
}

/** Capanno da spiaggia a righe. */
function hut(k: Kit, x: number, y: number, z: number, color: string): void {
  for (let i = 0; i < 6; i++) k.use('matt').add(box(0.36, 2, 1.7, 0.03), i % 2 ? '#ffffff' : color, { p: [x - 0.9 + i * 0.36, y + 1, z] });
  k.add(cyl(0.02, 1.62, 1.1, 4), color, { p: [x, y + 2.5, z], r: [0, Math.PI / 4, 0] }).add(box(0.7, 1.4, 0.1, 0.03), '#6b4a34', { p: [x, y + 0.75, z + 0.86] });
}

/** L'isoletta all'orizzonte: faro, palme, capanni, ombrellone, barca a vela e un vulcano addormentato. */
export function makeIsland(): Island {
  const k = new Kit().use('matt');
  k.add(rock(9, 1.3, 0.05, 32), '#f6d998', { p: [0, -1.7, 0], s: [1.85, 0.36, 1.05] }).add(rock(6, 2.1, 0.12, 24), '#79c763', { p: [-3.4, 0.3, -2.4], s: [1.5, 0.46, 0.9] }).add(rock(3.4, 4.2, 0.14, 20), '#5fb356', { p: [-6.4, 1.8, -3], s: [1.2, 0.7, 1] });
  // Vulcano con il cratere acceso e la colata.
  k.add(lathe([[13.5, -1], [10.4, 1.2], [7.6, 4], [5.2, 7.4], [3.7, 10.4], [3.0, 12.2], [2.2, 11.8], [1.6, 11]], 26), '#8a7599', { p: [-21, -0.6, -12] });
  k.add(lathe([[4.05, 9.6], [3.75, 10.45], [3.05, 12.28], [2.15, 11.86]], 26), '#fff7ea', { p: [-21, -0.6, -12] });
  k.light(cyl(2, 1.6, 0.3, 20), '#ff8a3a', { p: [-21, 10.7, -12] });
  for (const [a, l] of [[0.9, 3.2], [1.6, 4.6], [2.3, 2.6]]) k.add(tube([[-21 + Math.cos(a) * 2.8, 11.5, -12 + Math.sin(a) * 2.8], [-21 + Math.cos(a) * 3.7, 11.4 - l * 0.6, -12 + Math.sin(a) * 3.7], [-21 + Math.cos(a) * 4.6, 11.2 - l, -12 + Math.sin(a) * 4.6]], 0.42, 10), '#fff7ea');
  k.add(rock(12, 6.2, 0.08, 24), '#6fbf5a', { p: [-21, -3.2, -12], s: [1.2, 0.38, 1.1] });
  for (let i = 0; i < 12; i++) {
    const a = i * 0.9;
    k.add(rock(1.5 + (i % 3) * 0.4, i, 0.14, 12), i % 2 ? '#4f9f52' : '#62b45a', { p: [-20 + Math.cos(a) * 9.5, 0.6, -10 + Math.sin(a) * 7.5] });
  }
  // Faro.
  for (let i = 0; i < 6; i++) k.use('toy').add(cyl(1.42 - (i + 1) * 0.105, 1.42 - i * 0.105, 1.6, 28), i % 2 ? '#ffffff' : '#e4402d', { p: [8.4, 1.9 + i * 1.6, 0] });
  k.add(cyl(1.7, 1.9, 0.9, 20), '#e9e2d3', { p: [8.4, 0.9, 0] }).add(cyl(1.3, 1.02, 0.35, 28), '#26384d', { p: [8.4, 10.9, 0] });
  k.use('metal').add(ring(1.24, 0.05), '#e9edf2', { p: [8.4, 11.75, 0], r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 14; i++) k.add(cyl(0.035, 0.035, 0.75, 6), '#e9edf2', { p: [8.4 + Math.cos(i * 0.449) * 1.24, 11.4, Math.sin(i * 0.449) * 1.24] });
  for (let i = 0; i < 8; i++) k.add(cyl(0.05, 0.05, 1.5, 6), '#26384d', { p: [8.4 + Math.cos(i * 0.785) * 0.74, 11.8, Math.sin(i * 0.785) * 0.74] });
  k.use('toy').add(dome(0.98, 24), '#e4402d', { p: [8.4, 12.5, 0] }).add(ball(0.16, 10), '#ffc82e', { p: [8.4, 13.55, 0] });
  for (const [h, r] of [[3.4, 1.27], [6.6, 1.06], [9, 0.9]]) k.add(box(0.5, 0.75, 0.2, 0.08), '#26384d', { p: [8.4 + 0.2, h, r] });
  k.add(box(0.8, 1.5, 0.2, 0.08), '#6b4a34', { p: [8.4, 1.6, 1.55] });
  // Casetta del guardiano.
  k.add(box(2.6, 1.7, 2.1, 0.06), '#fff7ea', { p: [11.3, 1.1, 0.4] }).add(cyl(0.02, 2.05, 1.2, 4), '#c9563c', { p: [11.3, 2.5, 0.4], r: [0, Math.PI / 4, 0] }).add(box(0.35, 1, 0.35, 0.03), '#c9563c', { p: [12, 2.8, 0] });
  k.add(box(0.6, 0.6, 0.12, 0.03), '#4a86b8', { p: [10.7, 1.25, 1.45] }).add(box(0.6, 0.6, 0.12, 0.03), '#4a86b8', { p: [11.9, 1.25, 1.45] });
  palm(k, -1.4, 1.3, 2.4, 6.2, -1.7);
  palm(k, -3.6, 1.5, 1.2, 4.8, 1.2);
  palm(k, -10.2, 0.6, 1.8, 4.6, -1.3);
  hut(k, -7.6, 0.8, 3.9, '#2f9e8f');
  hut(k, -4.9, 0.8, 4.5, '#ef7f2c');
  for (const [x, z, r, s] of [[13.6, 3.4, 1.4, 3], [15, 1.6, 1, 5], [12.2, 4.6, 0.8, 8], [-14.4, 3.2, 1.2, 1], [-13.2, 4.6, 0.7, 6]]) k.use('matt').add(rock(r, s, 0.18, 12), '#9a8f9c', { p: [x, 0, z] });
  // Barca a vela alla fonda e pontile.
  k.use('matt');
  for (let i = 0; i < 6; i++) k.add(box(0.75, 0.14, 1.3, 0.03), '#b98a56', { p: [2.6 + i * 0.05, 0.85, 7.2 + i * 1.02], r: [0, Math.PI / 2, 0] }).add(cyl(0.1, 0.1, 1.6, 8), '#8a5c36', { p: [2.05 + i * 0.05, 0.3, 7.2 + i * 1.02] }).add(cyl(0.1, 0.1, 1.6, 8), '#8a5c36', { p: [3.2 + i * 0.05, 0.3, 7.2 + i * 1.02] });
  k.use('toy').add(hull(3.8, 1.2, 0.6, { sheer: 0.3 }), '#ffffff', { p: [6.4, 0.3, 9.4] }).add(hull(3.84, 1.24, 0.12), '#2f6fe0', { p: [6.4, 0.5, 9.4] }).add(rod([6.5, 0.7, 9.4], [6.5, 6, 9.4], 0.07), '#b98a56');
  for (const [pts, c] of [[[6.35, 1.3, 9.4, 6.35, 5.8, 9.4, 4.5, 1.3, 9.9], '#ef3e2c'], [[6.65, 1.5, 9.4, 8.2, 1.2, 9.5, 6.6, 5.2, 9.4], '#fff7ea']] as const) {
    const g = new THREE.BufferGeometry();
    const v = [...pts];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...v.slice(0, 3), ...v.slice(6, 9), ...v.slice(3, 6)], 3));
    g.computeVertexNormals();
    k.add(g, c);
  }
  k.use('matt').add(pill(0.22, 0.5), '#ff7fae', { p: [5.2, 1.4, 5.4] }).add(ball(0.25, 12), '#f2b98c', { p: [5.2, 2.0, 5.4] });
  const group = k.build(false);
  group.position.set(36, -0.4, -78);

  // Risacca sulla spiaggia.
  const surf = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.06, 72), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }));
  surf.rotation.x = -Math.PI / 2;
  surf.scale.set(16.9, 9.7, 1);
  surf.position.y = 0.62;
  group.add(surf);

  const umbrella = new THREE.Group();
  const uk = new Kit().add(cyl(0.09, 0.09, 4.4, 8), '#ffffff', { p: [0, 0.4, 0] });
  for (let i = 0; i < 10; i++) uk.add(new THREE.ConeGeometry(2.5, 1.15, 3, 1, false, (i / 10) * Math.PI * 2, Math.PI / 5), i % 2 ? '#ffffff' : '#ef3e2c', { p: [0, 2.7, 0] });
  uk.add(ball(0.16, 10), '#ffc82e', { p: [0, 3.35, 0] }).add(box(2.6, 0.22, 1.1, 0.1), '#ffc82e', { p: [2.8, -1.2, 0.6], r: [0, 0, 0.12] }).add(box(0.9, 0.2, 1.1, 0.08), '#ffc82e', { p: [4.3, -0.8, 0.6], r: [0, 0, 0.9] });
  umbrella.add(uk.build(false));
  umbrella.position.set(1.4, 2.9, 5.4);
  umbrella.rotation.z = -0.14;
  group.add(umbrella);

  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), new THREE.MeshBasicMaterial({ color: '#fff3b0' }));
  lamp.position.set(8.4, 11.8, 0);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 5.5, 60, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.geometry.translate(0, -30, 0);
  beam.geometry.rotateZ(Math.PI / 2 - 0.04);
  beam.position.copy(lamp.position);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.7, 8, 2).translate(-1.3, -0.85, 0),
    new THREE.MeshStandardMaterial({ color: '#ffc82e', side: THREE.DoubleSide }),
  );
  flag.position.set(8.4, 15.6, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  pole.position.set(8.4, 14.6, 0);
  group.add(lamp, beam, flag, pole);
  return { group, beam, lamp, flag, umbrella };
}
