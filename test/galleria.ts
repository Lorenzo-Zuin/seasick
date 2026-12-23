// Banco di prova dei modelli: npx vite, poi /test/galleria.html?stile=pirati&ora=giorno
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Kind, StyleId } from '../src/shared/types';
import { Ocean } from '../src/client/three/ocean';
import { ShipModel } from '../src/client/three/ships';
import { Sky, type Hour } from '../src/client/three/sky';

const q = new URLSearchParams(location.search);
const style = (q.get('stile') ?? 'marina') as StyleId;
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;
const ocean = new Ocean();
const sky = new Sky();
ocean.look(sky.set((q.get('ora') ?? 'giorno') as Hour));
scene.add(ocean.mesh, sky.group);
const spots: [Kind, number, number][] = [
  ['ammiraglia', -2.7, -1.6], ['corazzata', 2.6, -1.6], ['incrociatore', -4.4, 0.6], ['sottomarino', -0.6, 0.6], ['motovedetta', 2.7, 0.6],
  ['fregata', -3.6, 3.1], ['rimorchiatore', -0.5, 3.1], ['scialuppa', 1.8, 3.1], ['canotto', 3.6, 3.1],
];
const ships = spots.map(([k, x, z]) => {
  const m = new ShipModel(k, style);
  m.root.position.set(x, 0, z);
  m.root.rotation.y = -0.35;
  scene.add(m.root);
  return m;
});
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 400);
const top = q.has('alto');
cam.position.set(0, top ? 14 : 5.6, top ? 9 : 13.4);
// ?nuove inquadra da vicino la fila davanti.
if (q.has('nuove')) {
  cam.position.set(-0.3, top ? 10 : 4.3, top ? 7 : 11.6);
  cam.lookAt(-0.3, 0.2, 3.1);
} else cam.lookAt(0, 0.4, 0.9);
sky.follow(new THREE.Vector3());
let last = 0;
renderer.setAnimationLoop((ms) => {
  const t = ms / 1000;
  const dt = Math.min(0.05, t - last);
  last = t;
  ocean.update(dt);
  sky.update(t, dt);
  for (const m of ships) m.update(t, dt, ocean.height(m.root.position.x, m.root.position.z), cam.position, 0.6);
  renderer.render(scene, cam);
});

// Peso dei modelli, da leggere nella console: triangoli e millisecondi di costruzione.
if (q.has('peso')) {
  const rows: string[] = [];
  for (const s of ['marina', 'pirati', 'paperelle', 'serenissima', 'galattica', 'buffet'] as const) {
    for (const [k] of spots) {
      const t0 = performance.now();
      const m = new ShipModel(k, s);
      const ms = performance.now() - t0;
      let tri = 0;
      m.body.traverse((o) => { tri += ((o as THREE.Mesh).geometry?.attributes.position.count ?? 0) / 3; });
      const box = new THREE.Box3().setFromObject(m.body);
      rows.push(`${s}/${k} tri ${Math.round(tri)} ms ${ms.toFixed(0)} x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} z ${box.min.z.toFixed(2)}..${box.max.z.toFixed(2)}`);
    }
  }
  console.log(rows.join('\n'));
}
