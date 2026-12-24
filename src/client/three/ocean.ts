import * as THREE from 'three';
import { CELLS, SIZE } from '../../shared/rules';

/** Onde: direzione, lunghezza, ampiezza, velocità. Le stesse formule girano sulla scheda grafica e qui. */
const WAVES = [
  [0.86, 0.5, 7.5, 0.055, 1.0],
  [-0.45, 0.89, 4.6, 0.035, 1.25],
  [0.2, -0.98, 12.0, 0.06, 0.8],
] as const;

const vert = /* glsl */ `
uniform float uTime, uSwell, uLevel;
varying vec3 vWorld;
varying vec3 vNormal2;
varying float vHeight;
${WAVES.map(([, , len, amp, sp], i) => `const vec3 W${i} = vec3(${(6.28318 / len).toFixed(5)}, ${amp.toFixed(4)}, ${sp.toFixed(3)});`).join('\n')}
void main() {
  vec3 p = position;
  float far = smoothstep(150.0, 40.0, length(p.xz));
  float h = 0.0; vec2 d = vec2(0.0);
  ${WAVES.map(([x, z], i) => `{ vec2 dir = vec2(${x.toFixed(3)}, ${z.toFixed(3)}); float a = dot(dir, p.xz) * W${i}.x + uTime * W${i}.z; h += sin(a) * W${i}.y; d += cos(a) * W${i}.y * W${i}.x * dir; }`).join('\n  ')}
  p.y = h * uSwell * far + uLevel;
  vHeight = h;
  vNormal2 = normalize(vec3(-d.x * uSwell, 1.0, -d.y * uSwell));
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const frag = /* glsl */ `
uniform float uTime, uGrid, uParty;
uniform float uSide;          // caselle per lato
uniform float uAway;          // distanza in più della telecamera: non deve diventare foschia
uniform vec3 uDeep, uShallow, uFoam, uHorizon, uSunDir, uSunColor;
uniform vec4 uBoard[3];      // x, z, visibile, evidenziata
uniform sampler2D uCells;    // 100 x 3: r = stato, g = età del colpo
uniform vec4 uAim;           // griglia, colonna, riga, intensità
uniform vec4 uArea;          // caselle coperte da una mossa: prima colonna, prima riga, ultima colonna, ultima riga
uniform vec4 uEcho;          // quadrato ascoltato dal sonar, stesso ordine
uniform vec4 uMarks;         // griglia e intensità di uArea, griglia e risposta di uEcho (1 navi, 2 niente)
varying vec3 vWorld;
varying vec3 vNormal2;
varying float vHeight;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
// Distanza dal bordo delle celle: disegna le venature chiare dell'acqua.
float veins(vec2 p, float t) {
  vec2 n = floor(p), f = fract(p);
  float a = 8.0, b = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = 0.5 + 0.42 * sin(t + 6.2831 * hash2(n + g));
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }

void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  float dist = max(0.0, length(cameraPosition - vWorld) - uAway);
  float near = smoothstep(75.0, 12.0, dist);

  vec2 w = vWorld.xz + vec2(sin(vWorld.z * 0.6 + uTime * 0.5), cos(vWorld.x * 0.55 + uTime * 0.4)) * 0.22;
  float v1 = veins(w * 0.62, uTime * 0.7);
  float v2 = veins(w * 0.27 + 7.3, uTime * 0.45);
  float tone = smoothstep(-0.13, 0.15, vHeight) * 0.55 + v2 * 0.55;
  vec3 col = mix(uDeep, uShallow, clamp(tone, 0.0, 1.0));
  float play = 0.0;
  for (int b = 0; b < 3; b++) {
    vec2 q = abs(vWorld.xz - uBoard[b].xy);
    play = max(play, uBoard[b].z * smoothstep(uSide * 0.5 + 1.4, uSide * 0.5 - 0.2, max(q.x, q.y)));
  }
  float line = (1.0 - smoothstep(0.015, 0.07, v1)) * near;
  // Le venature si accendono a chiazze, come la luce del sole sul fondo.
  line *= 0.18 + 0.82 * smoothstep(0.12, 0.5, v2) * smoothstep(-0.12, 0.06, vHeight);
  col = mix(col, mix(uShallow, uFoam, 0.62), line * mix(0.36, 0.16, max(play, uGrid * 0.45)));

  if (uParty > 0.001) {
    vec2 tile = floor(vWorld.xz);
    float beat = floor(uTime * 2.1);
    vec3 disco = hue(fract(hash2(tile + beat).x + beat * 0.13));
    col = mix(col, disco * 0.9 + 0.08, uParty * 0.62 * smoothstep(60.0, 18.0, dist));
  }

  vec3 n = normalize(vNormal2 + vec3(v1 - 0.4, 0.0, v2 - 0.4) * 0.12 * near);
  float fres = pow(1.0 - max(dot(n, view), 0.0), 3.2);
  col = mix(col, uHorizon, fres * 0.62);
  vec3 r = reflect(-view, n);
  float glint = pow(max(dot(r, uSunDir), 0.0), 60.0);
  float spark = smoothstep(0.55, 0.8, v1) * smoothstep(0.1, 0.6, glint);
  col += uSunColor * (spark * 0.5 + glint * 0.16);

  // Griglie di gioco, disegnate direttamente sull'acqua.
  for (int b = 0; b < 3; b++) {
    if (uBoard[b].z < 0.01) continue;
    vec2 g = vWorld.xz - uBoard[b].xy + uSide * 0.5;
    vec2 out2 = max(max(-g, g - uSide), 0.0);
    if (max(out2.x, out2.y) > 0.05) continue;
    float on = uGrid * uBoard[b].z;
    float hi = uBoard[b].w;
    vec2 cell = clamp(floor(g), 0.0, uSide - 1.0), f = g - cell - 0.5;
    float checker = mod(cell.x + cell.y, 2.0);
    col = mix(col, mix(uShallow, uFoam, 0.18), on * (0.34 + 0.2 * checker) * (0.5 + 0.5 * hi));
    vec2 fw = fwidth(vWorld.xz) * 1.25;
    vec2 e = abs(0.5 - abs(f));
    vec2 l = 1.0 - smoothstep(vec2(0.02), vec2(0.02) + fw, e);
    col = mix(col, vec3(1.0), max(l.x, l.y) * on * (0.32 + 0.34 * hi));

    vec4 st = texture2D(uCells, vec2((cell.y * ${SIZE}.0 + cell.x + 0.5) / ${CELLS}.0, (float(b) + 0.5) / 3.0));
    float kind = floor(st.r * 4.0 + 0.5);
    float d = length(f);
    if (kind == 1.0) {
      float ringA = smoothstep(0.05, 0.0, abs(d - 0.30 - 0.015 * sin(uTime * 2.0 + cell.x * 1.7 + cell.y)));
      col = mix(col, uDeep * 0.75, 0.34 * on);
      col = mix(col, vec3(1.0), ringA * 0.85 * on);
    } else if (kind >= 2.0) {
      vec3 hot = kind == 2.0 ? vec3(1.0, 0.24, 0.1) : vec3(0.10, 0.07, 0.13);
      float pulse = kind == 2.0 ? 0.78 + 0.16 * sin(uTime * 4.0 + cell.x + cell.y * 2.0) : 0.66;
      vec2 q = smoothstep(vec2(0.5), vec2(0.40), abs(f));
      col = mix(col, hot, q.x * q.y * pulse * on);
    }
    if (uAim.w > 0.0 && float(b) == uAim.x) {
      float cross2 = max(step(abs(cell.x - uAim.y), 0.1), step(abs(cell.y - uAim.z), 0.1));
      col = mix(col, vec3(1.0, 0.86, 0.35), cross2 * 0.26 * uAim.w);
      if (cell.x == uAim.y && cell.y == uAim.z) {
        float edge = smoothstep(0.36, 0.42, max(abs(f.x), abs(f.y)));
        col = mix(col, vec3(1.0, 0.8, 0.1), (0.28 + edge * 0.72) * uAim.w);
      }
    }
    if (uMarks.w > 0.0 && float(b) == uMarks.z && all(greaterThanEqual(cell, uEcho.xy)) && all(lessThanEqual(cell, uEcho.zw))) {
      vec2 lo = g - uEcho.xy, up = uEcho.zw + 1.0 - g;
      float rim = min(min(lo.x, lo.y), min(up.x, up.y));
      vec3 tint = uMarks.w < 1.5 ? vec3(0.42, 1.0, 0.55) : vec3(0.72, 0.82, 0.88);
      col = mix(col, tint, (0.16 + 0.76 * (1.0 - smoothstep(0.07, 0.12, rim))) * on);
    }
    if (uMarks.y > 0.0 && float(b) == uMarks.x && all(greaterThanEqual(cell, uArea.xy)) && all(lessThanEqual(cell, uArea.zw))) {
      float edge = smoothstep(0.36, 0.42, max(abs(f.x), abs(f.y)));
      col = mix(col, vec3(1.0, 0.8, 0.1), (0.3 + edge * 0.6) * uMarks.y);
    }
  }

  col = mix(col, uHorizon, smoothstep(45.0, 150.0, dist));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** Il rettangolo che contiene le caselle. */
function bounds(cells: readonly number[]): THREE.Vector4 {
  const x = cells.map((c) => c % SIZE);
  const y = cells.map((c) => Math.floor(c / SIZE));
  return new THREE.Vector4(Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y));
}

export interface OceanLook {
  deep: string;
  shallow: string;
  foam: string;
  horizon: string;
  sun: string;
  sunDir: THREE.Vector3;
}

export class Ocean {
  readonly mesh: THREE.Mesh;
  readonly u: Record<string, THREE.IUniform>;
  private readonly cells = new Uint8Array(CELLS * 3 * 4);
  private readonly tex: THREE.DataTexture;
  swell = 1;
  level = 0;
  private time = 0;

  constructor(segments = 150) {
    const geo = new THREE.PlaneGeometry(2, 2, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    // Maglia fitta vicino alle griglie e rada verso l'orizzonte.
    const far = (v: number) => Math.sign(v) * (Math.abs(v) * 26 + Math.abs(v) ** 5 * 174);
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, far(pos.getX(i)));
      pos.setZ(i, far(pos.getZ(i)));
    }
    this.tex = new THREE.DataTexture(this.cells, CELLS, 3, THREE.RGBAFormat);
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    this.tex.needsUpdate = true;
    const vec = () => new THREE.Vector4(0, 0, 0, 0);
    this.u = {
      uTime: { value: 0 }, uSwell: { value: 1 }, uLevel: { value: 0 }, uGrid: { value: 0 }, uParty: { value: 0 }, uAway: { value: 0 }, uSide: { value: SIZE },
      uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uBoard: { value: [vec(), vec(), vec()] },
      uCells: { value: this.tex },
      uAim: { value: new THREE.Vector4(-1, 0, 0, 0) },
      uArea: { value: vec() }, uEcho: { value: vec() }, uMarks: { value: vec() },
    };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.u }));
    this.mesh.frustumCulled = false;
  }

  /** Altezza dell'acqua in un punto: serve a far galleggiare tutto il resto. */
  height(x: number, z: number): number {
    let h = 0;
    for (const [dx, dz, len, amp, sp] of WAVES) h += Math.sin(((dx * x + dz * z) * 6.28318) / len + this.time * sp) * amp;
    return h * this.swell + this.level;
  }

  setCells(board: number, shots: string): void {
    for (let i = 0; i < CELLS; i++) {
      const c = shots[i];
      this.cells[(board * CELLS + i) * 4] = c === 'o' || c === 'q' ? 64 : c === 'x' ? 128 : c === '#' ? 191 : 0;
    }
    this.tex.needsUpdate = true;
  }

  setBoard(i: number, x: number, z: number, visible: number, highlight: number): void {
    (this.u.uBoard.value as THREE.Vector4[])[i].set(x, z, visible, highlight);
  }

  aim(board: number, x: number, y: number, power: number): void {
    (this.u.uAim.value as THREE.Vector4).set(board, x, y, power);
  }

  /** Evidenzia le caselle che la mossa coprirà. Senza caselle spegne l'evidenziazione. */
  area(board: number, cells: readonly number[] | null): void {
    if (cells) (this.u.uArea.value as THREE.Vector4).copy(bounds(cells));
    const m = this.u.uMarks.value as THREE.Vector4;
    m.x = board;
    m.y = cells ? 1 : 0;
  }

  /** Il quadrato ascoltato dal sonar resta segnato per tutta la partita. */
  echo(board: number, cells: readonly number[] | null, found = false): void {
    if (cells) (this.u.uEcho.value as THREE.Vector4).copy(bounds(cells));
    const m = this.u.uMarks.value as THREE.Vector4;
    m.z = board;
    m.w = cells ? (found ? 1 : 2) : 0;
  }

  look(l: OceanLook): void {
    this.u.uDeep.value.set(l.deep);
    this.u.uShallow.value.set(l.shallow);
    this.u.uFoam.value.set(l.foam);
    this.u.uHorizon.value.set(l.horizon);
    this.u.uSunColor.value.set(l.sun);
    this.u.uSunDir.value.copy(l.sunDir);
  }

  update(dt: number): void {
    this.time += dt;
    this.u.uTime.value = this.time;
    this.u.uSwell.value = this.swell;
    this.u.uLevel.value = this.level;
  }
}
