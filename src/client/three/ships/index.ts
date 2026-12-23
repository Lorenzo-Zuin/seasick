import * as THREE from 'three';
import { sizeOf } from '../../../shared/rules';
import type { Kind, StyleId } from '../../../shared/types';
import { Kit, ball, cone, ring, wave } from '../kit';
import { buffet } from './buffet';
import { Eyes } from './eyes';
import { Foam } from './foam';
import { galattica } from './galattica';
import { marina } from './marina';
import { paperelle } from './paperelle';
import { pirati } from './pirati';
import { serenissima } from './serenissima';
import { HALF, type Built, type Fleet } from './types';

const FLEETS: Record<StyleId, Fleet> = { marina, pirati, paperelle, serenissima, galattica, buffet };
/** Colore delle palpebre quando la nave non ne chiede uno suo. */
const LIDS: Record<StyleId, string> = { marina: '#9dbcd9', pirati: '#8a5427', paperelle: '#ffbf10', serenissima: '#d9a441', galattica: '#9a86f0', buffet: '#e29a45' };

function makeFlag(color: string, size: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(size * 1.5, size, 8, 2);
  geo.translate(-size * 0.75, -size / 2, 0);
  const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 }));
  flag.castShadow = true;
  return flag;
}

export interface Pose {
  roll: number;
  pitch: number;
  lift: number;
  yaw: number;
  squash: number;
}

export class ShipModel {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly eyes: Eyes;
  private readonly foam: Foam | null;
  readonly size: number;
  readonly hover: number;
  readonly seed = Math.random() * 100;
  readonly pose: Pose = { roll: 0, pitch: 0, lift: 0, yaw: 0, squash: 1 };
  private readonly spins: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
  private readonly flags: THREE.Mesh[] = [];
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  private hat: THREE.Group | null = null;
  private readonly hatAt: NonNullable<Built['hat']>;

  constructor(readonly kind: Kind, readonly style: StyleId, afloat = true) {
    this.size = sizeOf(kind);
    const kit = new Kit();
    const b = FLEETS[style][kind](kit, this.size - 0.22);
    this.hover = b.hover ?? 0;
    this.foam = afloat ? new Foam(`${style}/${kind}`, this.size, kit, this.hover > 0) : null;
    this.root.add(this.body);
    if (this.foam) this.root.add(this.foam.mesh);
    this.body.add(kit.build());

    this.eyes = new Eyes(b.eyes[3] * 0.98, b.eyes[3], { lid: LIDS[style], drop: 0.3, tilt: 0.1, ...b.mood });
    this.eyes.group.position.set(b.eyes[0], b.eyes[1], b.eyes[2]);
    this.body.add(this.eyes.group);

    for (const s of b.spin ?? []) {
      const obj = s.kit.build();
      obj.position.set(...s.at);
      this.body.add(obj);
      this.spins.push({ obj, axis: s.axis, speed: s.speed });
    }
    if (b.flag) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#f0d9a0', roughness: 0.4 }));
      pole.position.set(b.flag.at[0], b.flag.at[1] - 0.18, b.flag.at[2]);
      const flag = makeFlag(b.flag.color, b.flag.size);
      flag.position.set(...b.flag.at);
      this.body.add(pole, flag);
      this.flags.push(flag);
    }
    this.hatAt = b.hat ?? [b.eyes[0] - 0.2, b.eyes[1] + 0.05, b.eyes[2], 0.5];
    this.body.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m instanceof THREE.MeshStandardMaterial && !o.userData.shared) this.mats.push(m);
    });
  }

  /** Mette la nave sulle sue caselle. Le coordinate sono locali alla griglia (0-10). */
  putOn(x: number, y: number, vertical: boolean): void {
    const half = this.size / 2;
    this.root.position.set(x + (vertical ? 0.5 : half), 0, y + (vertical ? half : 0.5));
    this.root.rotation.y = vertical ? -HALF : 0;
  }

  tint(color: string, amount: number): void {
    for (const m of this.mats) {
      m.emissive.set(color);
      m.emissiveIntensity = amount;
    }
  }

  darken(k: number): void {
    for (const m of this.mats) m.color.setScalar(k);
  }

  santa(on: boolean): void {
    if (on === !!this.hat) return;
    if (this.hat) {
      this.hat.removeFromParent();
      this.hat = null;
      return;
    }
    const [x, y, z, s] = this.hatAt;
    this.hat = new Kit()
      .add(cone(0.24, 0.5, 14), '#e3262f', { p: [0, 0.24, 0] })
      .add(ring(0.22, 0.07), '#ffffff', { r: [HALF, 0, 0] })
      .add(ball(0.09, 10), '#ffffff', { p: [0, 0.52, 0] })
      .build();
    this.hat.position.set(x, y + 0.03, z);
    this.hat.rotation.z = 0.28;
    this.hat.scale.setScalar(s * 1.15);
    this.body.add(this.hat);
  }

  update(t: number, dt: number, water: number, lookAt: THREE.Vector3 | null, sway = 1): void {
    const p = this.pose;
    this.body.position.y = water + this.hover + p.lift + (this.hover ? Math.sin(t * 1.7 + this.seed) * 0.04 : 0);
    this.body.rotation.set(
      p.roll + Math.sin(t * 1.25 + this.seed) * 0.045 * sway,
      p.yaw,
      p.pitch + (Math.sin(t * 0.95 + this.seed * 2) * 0.05 * sway) / this.size,
    );
    this.body.scale.set(1 / Math.sqrt(p.squash), p.squash, 1 / Math.sqrt(p.squash));
    for (const s of this.spins) if (!this.eyes.dead) s.obj.rotation[s.axis] += s.speed * dt;
    for (const f of this.flags) wave(f, t + this.seed);
    this.foam?.update(t + this.seed, water, p.lift);
    this.eyes.update(t + this.seed, dt, lookAt);
  }
}
