import * as THREE from 'three';
import { KINDS, STYLES } from '../../shared/rules';
import { ShipModel } from './ships';
import { dispose } from './kit';

/** Fotografa le 54 navi una per fotogramma, così l'avvio non si blocca. Chiave: stile/nave. */
export async function makeThumbs(onReady: (key: string, url: string) => void): Promise<void> {
  const w = 192;
  const h = 128;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(w, h, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff3d6', 3.4);
  sun.position.set(-2, 5, 4);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#6db7c4', 2));
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 60);
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const mid = new THREE.Vector3();
  for (const kind of KINDS) {
    for (const style of STYLES) {
      const m = new ShipModel(kind, style, false);
      scene.add(m.root);
      m.root.rotation.y = -0.5;
      m.update(0.4, 1, 0, new THREE.Vector3(1, 3, 12), 0);
      box.setFromObject(m.root, true);
      box.getSize(size);
      box.getCenter(mid);
      const d = Math.max(size.x / cam.aspect, size.y * 1.05) * 2.45 + size.z * 0.4;
      cam.position.set(mid.x, mid.y + d * 0.3, mid.z + d);
      cam.lookAt(mid);
      renderer.render(scene, cam);
      onReady(`${style}/${kind}`, renderer.domElement.toDataURL('image/png'));
      dispose(m.root);
      await new Promise((r) => setTimeout(r, 12));
    }
  }
  renderer.dispose();
  renderer.forceContextLoss();
}
