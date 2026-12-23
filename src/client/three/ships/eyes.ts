import * as THREE from 'three';
import type { Mood } from './types';

const ballGeo = new THREE.SphereGeometry(1, 22, 16);
const lidGeo = new THREE.SphereGeometry(1.07, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const crossGeo = new THREE.BoxGeometry(1.5, 0.3, 0.3);
const whiteMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
const pupilMat = new THREE.MeshStandardMaterial({ color: '#17151c', roughness: 0.12 });
const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const lidMats = new Map<string, THREE.MeshStandardMaterial>();

const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const dir = new THREE.Vector3();
const up = new THREE.Vector3();
const pole = new THREE.Vector3();
const inner = new THREE.Vector3();
const inv = new THREE.Quaternion();

function lidMaterial(color: string): THREE.MeshStandardMaterial {
  let m = lidMats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide });
    lidMats.set(color, m);
  }
  return m;
}

/** Coppia di occhi: segue un punto, sbatte le palpebre, ha un'espressione e, da affondata, diventa una coppia di X. */
export class Eyes {
  readonly group = new THREE.Group();
  private readonly eyes: { root: THREE.Group; pupil: THREE.Mesh; shine: THREE.Mesh; lid: THREE.Mesh; cross: THREE.Group; side: number }[] = [];
  private blinkAt = Math.random() * 4;
  private lidAngle = 1;
  private readonly look = new THREE.Vector3(0, 0.6, 0.8);
  dead = false;
  asleep = false;

  constructor(gap: number, r: number, private readonly mood: Mood) {
    for (const side of [-1, 1]) {
      const root = new THREE.Group();
      const white = new THREE.Mesh(ballGeo, whiteMat);
      white.castShadow = true;
      const pupil = new THREE.Mesh(ballGeo, pupilMat);
      pupil.scale.setScalar(0.54);
      const shine = new THREE.Mesh(ballGeo, shineMat);
      shine.scale.setScalar(0.15);
      const lid = new THREE.Mesh(lidGeo, lidMaterial(mood.lid));
      const cross = new THREE.Group();
      for (const a of [-1, 1]) {
        const bar = new THREE.Mesh(crossGeo, pupilMat);
        bar.rotation.z = (a * Math.PI) / 4;
        cross.add(bar);
      }
      cross.visible = false;
      for (const o of [white, pupil, shine, lid, ...cross.children]) o.userData.shared = true;
      root.add(white, pupil, shine, lid, cross);
      root.position.z = side * gap;
      root.scale.setScalar(r);
      this.group.add(root);
      this.eyes.push({ root, pupil, shine, lid, cross, side });
    }
  }

  update(t: number, dt: number, target: THREE.Vector3 | null): void {
    if (t > this.blinkAt + 0.13) this.blinkAt = t + 1.6 + Math.random() * 4.5;
    const closed = this.asleep || t > this.blinkAt;
    // Angolo della palpebra: 40° è spalancato, 155° chiuso.
    this.lidAngle += ((closed ? 2.7 : 0.6 + this.mood.drop * 0.62) - this.lidAngle) * Math.min(1, dt * 30);
    for (const { root, pupil, shine, lid, cross, side } of this.eyes) {
      root.getWorldPosition(dir);
      if (target) dir.subVectors(target, dir).normalize();
      else dir.set(0, 0.75, 0.66);
      root.parent!.getWorldQuaternion(inv).invert();
      dir.applyQuaternion(inv);
      dir.y = Math.max(dir.y, 0.28);
      const f = this.look.lerp(dir.normalize(), 1 - Math.exp(-dt * 9)).normalize();
      pupil.visible = shine.visible = lid.visible = !this.dead;
      cross.visible = this.dead;
      if (this.dead) {
        cross.position.copy(f).multiplyScalar(0.92);
        cross.quaternion.setFromUnitVectors(FRONT, f);
        continue;
      }
      up.copy(UP).addScaledVector(f, -f.y).normalize();
      pupil.position.copy(f).multiplyScalar(0.58);
      shine.position.copy(f).multiplyScalar(1.02).addScaledVector(up, 0.2).addScaledVector(inner.crossVectors(up, f), 0.17);
      inner.set(0, 0, -side).addScaledVector(f, side * f.z);
      pole.copy(f).multiplyScalar(-Math.cos(this.lidAngle)).addScaledVector(up, Math.sin(this.lidAngle)).addScaledVector(inner, closed ? 0 : this.mood.tilt);
      lid.quaternion.setFromUnitVectors(UP, pole.normalize());
    }
  }
}
