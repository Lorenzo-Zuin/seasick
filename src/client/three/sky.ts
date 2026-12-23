import * as THREE from 'three';
import { makeIsland } from './island';
import { Kit, ball, box, canvasTexture, ring, wave } from './kit';
import type { OceanLook } from './ocean';

export type Hour = 'alba' | 'giorno' | 'tramonto' | 'notte';

interface Theme {
  top: string;
  mid: string;
  horizon: string;
  sun: string;
  cloud: string;
  cloudShade: string;
  sunPos: [number, number, number];
  key: number;
  keyColor: string;
  hemi: number;
  hemiSky: string;
  hemiGround: string;
  deep: string;
  shallow: string;
  foam: string;
  stars: number;
}

export const THEMES: Record<Hour, Theme> = {
  alba: {
    top: '#6fb1e8', mid: '#ffc9b8', horizon: '#ffe3b0', sun: '#fff1b8', cloud: '#fff4ec', cloudShade: '#ffb7a8',
    sunPos: [-9, 9.5, -124], key: 2.6, keyColor: '#ffd9ae', hemi: 1.15, hemiSky: '#ffe6dc', hemiGround: '#3f8d9b',
    deep: '#1a7f97', shallow: '#4fc4bd', foam: '#fff3e2', stars: 0,
  },
  giorno: {
    top: '#2b8fe0', mid: '#7cc9f5', horizon: '#d6f2f4', sun: '#ffe07a', cloud: '#ffffff', cloudShade: '#bfe0f3',
    sunPos: [-9, 14, -124], key: 3.0, keyColor: '#fff3d6', hemi: 1.25, hemiSky: '#e4f5ff', hemiGround: '#2f97a3',
    deep: '#0f86a8', shallow: '#33c6c0', foam: '#f2fffb', stars: 0,
  },
  tramonto: {
    top: '#4a4fa8', mid: '#f2768a', horizon: '#ffc069', sun: '#ffe08a', cloud: '#ffd0b5', cloudShade: '#d9688f',
    sunPos: [-9, 7, -124], key: 2.6, keyColor: '#ffb27a', hemi: 1.1, hemiSky: '#ffc3b8', hemiGround: '#4a4a8f',
    deep: '#33479a', shallow: '#5b94c4', foam: '#ffdccb', stars: 0.25,
  },
  notte: {
    top: '#0d1440', mid: '#27367d', horizon: '#5a72b8', sun: '#fdf6d8', cloud: '#5e70b4', cloudShade: '#33427f',
    sunPos: [-9, 14.5, -124], key: 1.7, keyColor: '#c9d8ff', hemi: 1.05, hemiSky: '#8fa6ff', hemiGround: '#1c2c66',
    deep: '#123a6b', shallow: '#23708f', foam: '#cfe8ff', stars: 1,
  },
};

export function hourNow(d = new Date()): Hour {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5.5 && h < 8.5) return 'alba';
  if (h >= 8.5 && h < 16.5) return 'giorno';
  if (h >= 16.5 && h < 20) return 'tramonto';
  return 'notte';
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Sky {
  readonly group = new THREE.Group();
  readonly key = new THREE.DirectionalLight('#ffffff', 3);
  readonly hemi = new THREE.HemisphereLight('#ffffff', '#3388aa', 1.2);
  readonly sun = new THREE.Group();
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly clouds: THREE.Mesh[] = [];
  private readonly stars: THREE.Points;
  private readonly disc: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly halo: THREE.Sprite;
  private readonly glasses: THREE.Group;
  private readonly beam: THREE.Mesh;
  private readonly lamp: THREE.Mesh;
  private readonly flag: THREE.Mesh;
  private readonly umbrella: THREE.Group;
  private glassesOn = 0;
  private wantGlasses = false;
  hour: Hour = 'giorno';

  constructor() {
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(190, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uTop,uMid,uHor; varying vec3 vP;
          void main(){ float h = clamp(vP.y, 0.0, 1.0);
          vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.2, h)); c = mix(c, uTop, smoothstep(0.14, 0.62, h));
          gl_FragColor = vec4(c,1.0);
          #include <colorspace_fragment>
          }`,
      }),
    );
    this.group.add(this.dome);

    const n = 420;
    const sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rnd(-1, 1), rnd(0.08, 1), rnd(-1, 0.6)).normalize().multiplyScalar(180);
      sp.set([v.x, v.y, v.z], i * 3);
    }
    this.stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)),
      new THREE.PointsMaterial({ color: '#ffffff', size: 1.5, sizeAttenuation: true, transparent: true, depthWrite: false }),
    );
    this.group.add(this.stars);

    this.disc = new THREE.Mesh(new THREE.SphereGeometry(6.2, 28, 20), new THREE.MeshBasicMaterial({ color: '#fff' }));
    this.disc.name = 'sole';
    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: canvasTexture(256, 256, (c) => {
          const g = c.createRadialGradient(128, 128, 20, 128, 128, 128);
          g.addColorStop(0, 'rgba(255,255,255,.75)');
          g.addColorStop(0.35, 'rgba(255,255,255,.2)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 256);
        }),
        transparent: true, depthWrite: false,
      }),
    );
    this.halo.scale.setScalar(34);
    this.glasses = new Kit()
      .pairX(() => box(4.6, 3.1, 0.7, 1.1), '#17151c', [2.9, 0.6, 6.2])
      .add(box(2, 0.6, 0.6, 0.2), '#17151c', { p: [0, 1.4, 6.3] })
      .pairX(() => box(1.6, 0.5, 0.2, 0.1), '#6f7a8c', [2.2, 1.3, 6.6])
      .add(ring(2.2, 0.28, Math.PI * 0.8), '#b0472e', { p: [0, -1.1, 5.9], r: [0, 0, Math.PI * 1.1] })
      .build(false);
    this.glasses.visible = false;
    this.sun.add(this.halo, this.disc, this.glasses);
    this.group.add(this.sun);

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.02;
    const cam = this.key.shadow.camera;
    cam.left = -15; cam.right = 15; cam.top = 15; cam.bottom = -15; cam.near = 1; cam.far = 90;
    this.group.add(this.key, this.key.target, this.hemi);

    this.addClouds();
    const isle = makeIsland();
    this.group.add(isle.group);
    this.beam = isle.beam;
    this.lamp = isle.lamp;
    this.flag = isle.flag;
    this.umbrella = isle.umbrella;
  }

  private addClouds(): void {
    for (let i = 0; i < 11; i++) {
      const kit = new Kit();
      const n = 4 + Math.floor(Math.random() * 4);
      for (let j = 0; j < n; j++) {
        const r = rnd(2.2, 4.6) * (1 - Math.abs(j - n / 2) / n);
        kit.add(ball(r, 14), '#ffffff', { p: [(j - n / 2) * 3.3, r * 0.45, rnd(-1.4, 1.4)], s: [1.2, 0.82, 1] });
      }
      const g = kit.build(false);
      const mesh = g.children[0] as THREE.Mesh;
      mesh.material = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: false });
      const a = rnd(-1.25, 1.25);
      const d = rnd(105, 150);
      mesh.position.set(Math.sin(a) * d, rnd(17, 46), -Math.cos(a) * d);
      mesh.scale.setScalar(rnd(0.8, 1.7));
      this.clouds.push(mesh);
      this.group.add(mesh);
    }
  }

  set(hour: Hour): OceanLook {
    this.hour = hour;
    const t = THEMES[hour];
    const u = this.dome.material.uniforms;
    u.uTop.value.set(t.top);
    u.uMid.value.set(t.mid);
    u.uHor.value.set(t.horizon);
    this.disc.material.color.set(t.sun);
    this.halo.material.color.set(t.sun);
    this.halo.material.opacity = hour === 'notte' ? 0.45 : 0.9;
    this.sun.position.set(...t.sunPos).normalize().multiplyScalar(125);
    this.sun.lookAt(0, 6, 10);
    this.key.color.set(t.keyColor);
    this.key.intensity = t.key;
    this.key.position.set(-11, 26, 10);
    this.hemi.color.set(t.hemiSky);
    this.hemi.groundColor.set(t.hemiGround);
    this.hemi.intensity = t.hemi;
    for (const c of this.clouds) {
      const m = c.material as THREE.MeshStandardMaterial;
      m.color.set(t.cloud);
      m.emissive.set(t.cloudShade);
      m.emissiveIntensity = 0.42;
    }
    (this.stars.material as THREE.PointsMaterial).opacity = t.stars;
    this.stars.visible = t.stars > 0;
    this.beam.visible = hour === 'notte' || hour === 'tramonto';
    this.lamp.visible = this.beam.visible;
    return {
      deep: t.deep, shallow: t.shallow, foam: t.foam, horizon: t.horizon, sun: t.sun,
      sunDir: this.sun.position.clone().normalize(),
    };
  }

  putGlasses(on: boolean): void {
    this.wantGlasses = on;
  }
  get cool(): boolean {
    return this.wantGlasses;
  }

  /** Sposta la luce che fa le ombre sopra la zona inquadrata. */
  follow(target: THREE.Vector3): void {
    this.key.target.position.set(target.x, 0, target.z);
    this.key.position.set(target.x - 11, 26, target.z + 10);
  }

  update(t: number, dt: number): void {
    for (const [i, c] of this.clouds.entries()) {
      c.position.x += dt * (0.35 + (i % 3) * 0.2);
      if (c.position.x > 150) c.position.x = -150;
    }
    this.glassesOn += ((this.wantGlasses ? 1 : 0) - this.glassesOn) * Math.min(1, dt * 5);
    this.glasses.visible = this.glassesOn > 0.02;
    this.glasses.position.y = (1 - this.glassesOn) * 14;
    this.sun.rotation.z = this.wantGlasses ? Math.sin(t * 2.2) * 0.09 : 0;
    this.halo.scale.setScalar(34 + Math.sin(t * 1.3) * 1.6);
    this.beam.rotation.y = t * 0.7;
    this.umbrella.rotation.z = -0.14 + Math.sin(t * 0.8) * 0.03;
    wave(this.flag, t, 0.2);
  }
}
