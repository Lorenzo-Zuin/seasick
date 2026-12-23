import * as THREE from 'three';
import type { Kit } from '../kit';

/** Distanza massima dallo scafo, in caselle, a cui arriva la schiuma. */
const REACH = 0.34;
const PX = 48;
const edges = new Map<string, THREE.CanvasTexture>();

/**
 * Mappa delle distanze dalla linea di galleggiamento: 1 sul bordo dello scafo, 0 a REACH.
 * Il contorno viene dal modello vero, quindi la schiuma segue anche papere e tranci di pizza.
 */
function edgeMap(key: string, w: number, h: number, kit: Kit, y: number): THREE.CanvasTexture {
  let tex = edges.get(key);
  if (tex) return tex;
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * PX);
  cv.height = Math.round(h * PX);
  const c = cv.getContext('2d')!;
  c.fillRect(0, 0, cv.width, cv.height);
  c.translate(cv.width / 2, cv.height / 2);
  c.scale(PX, PX);
  c.lineCap = 'round';
  const path = new Path2D();
  for (const [x1, z1, x2, z2] of kit.slice(y)) {
    path.moveTo(x1, z1);
    path.lineTo(x2, z2);
  }
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const v = Math.round((255 * i) / steps);
    c.strokeStyle = `rgb(${v},${v},${v})`;
    c.lineWidth = Math.max(0.02, 2 * REACH * (1 - i / steps));
    c.stroke(path);
  }
  tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  edges.set(key, tex);
  return tex;
}

const vert = /* glsl */ `
varying vec2 vAt;
varying vec2 vUv2;
void main() {
  vAt = position.xz;
  vUv2 = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const frag = /* glsl */ `
uniform float uTime, uPower, uGlow;
uniform sampler2D uEdge;
varying vec2 vAt;
varying vec2 vUv2;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float d = 1.0 - texture2D(uEdge, vUv2).r;
  float n = noise(vAt * 6.0 + vec2(uTime * 0.45, -uTime * 0.3)) * 0.6 + noise(vAt * 13.0 - uTime * 0.5) * 0.4;
  float collar = 1.0 - smoothstep(0.1, 0.24 + 0.34 * n * n + 0.04 * sin(uTime * 1.6 + vAt.x * 2.0), d);
  float bubbles = smoothstep(0.56, 0.68, n) * (1.0 - smoothstep(0.2, 0.62, d)) * 0.75;
  float go = fract(uTime * 0.22);
  float wave = (1.0 - smoothstep(0.02, 0.09, abs(d - 0.18 - go * 0.74))) * (1.0 - go) * smoothstep(0.2, 0.5, n) * 0.55;
  float foam = clamp(max(max(collar, bubbles), wave), 0.0, 1.0);
  float shade = (1.0 - smoothstep(0.0, 0.75, d)) * 0.3;
  vec4 wet = vec4(mix(vec3(0.01, 0.14, 0.22), vec3(1.0), foam), max(foam * 0.9, shade));
  float halo = pow(max(1.0 - d, 0.0), 1.5) * (0.62 + 0.14 * sin(uTime * 4.0 + vAt.x * 3.0));
  vec4 lit = vec4(vec3(0.5, 0.98, 1.0), clamp(halo + wave, 0.0, 1.0));
  gl_FragColor = mix(wet, lit, uGlow);
  gl_FragColor.a *= uPower;
  #include <colorspace_fragment>
}`;

/** Schiuma attorno allo scafo e ombra sull'acqua. Per le navi che fluttuano: alone di luce. */
export class Foam {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u: Record<string, THREE.IUniform>;

  constructor(key: string, size: number, kit: Kit, glow: boolean) {
    const w = size + 0.5;
    const h = 1.5;
    this.u = { uTime: { value: 0 }, uPower: { value: 1 }, uGlow: { value: glow ? 1 : 0 }, uEdge: { value: edgeMap(key, w, h, kit, glow ? 0.2 : 0.01) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: this.u, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    }));
    this.mesh.renderOrder = 1;
    this.mesh.raycast = () => {};
  }

  /** Sparisce quando la nave salta fuori dall'acqua o va a fondo. */
  update(t: number, water: number, lift: number): void {
    this.u.uTime.value = t;
    this.u.uPower.value = THREE.MathUtils.clamp(1 - Math.abs(lift) * (lift > 0 ? 3 : 0.9), 0, 1);
    this.mesh.position.y = water + 0.02;
    this.mesh.visible = this.u.uPower.value > 0.01;
  }
}
