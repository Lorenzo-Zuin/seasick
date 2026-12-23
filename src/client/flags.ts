/** Le bandiere dei giocatori sono vere bandiere del codice nautico: Hotel, Lima e Juliett. */
export const FLAGS = [
  { name: 'Hotel', color: '#ef3e2c' },
  { name: 'Lima', color: '#ffc82e' },
  { name: 'Juliett', color: '#2f6fe0' },
] as const;

type Rect = [x: number, y: number, w: number, h: number, color: string];

const PATTERNS: Rect[][] = [
  [[0, 0, 0.5, 1, '#ffffff'], [0.5, 0, 0.5, 1, '#ef3e2c']],
  [[0, 0, 0.5, 0.5, '#ffc82e'], [0.5, 0, 0.5, 0.5, '#23202a'], [0, 0.5, 0.5, 0.5, '#23202a'], [0.5, 0.5, 0.5, 0.5, '#ffc82e']],
  [[0, 0, 1, 0.34, '#2f6fe0'], [0, 0.33, 1, 0.34, '#ffffff'], [0, 0.66, 1, 0.34, '#2f6fe0']],
];

export function drawFlag(c: CanvasRenderingContext2D, flag: number, w: number, h: number): void {
  for (const [x, y, rw, rh, color] of PATTERNS[flag]) {
    c.fillStyle = color;
    c.fillRect(x * w, y * h, rw * w, rh * h);
  }
}

export function flagSvg(flag: number): string {
  const rects = PATTERNS[flag].map(([x, y, w, h, c]) => `<rect x="${x * 30}" y="${y * 20}" width="${w * 30}" height="${h * 20}" fill="${c}"/>`);
  return `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${rects.join('')}</svg>`;
}
