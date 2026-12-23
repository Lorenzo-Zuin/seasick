import type { PlayerView, RoomView } from '../shared/types';
import { cellName } from '../shared/rules';
import { drawFlag } from './flags';
import { SHIP_NAMES } from './texts';

const W = 1080;
const H = 1350;
/** Bordo bianco e altezza della fotografia. */
const EDGE = 34;
const PHOTO = 812;
export const PHOTO_SIZE = [W - EDGE * 2, PHOTO - EDGE] as const;

const NAVY = '#0a3350';
const SOFT = '#4d6c82';
const SUN = '#ffc82e';
const RED = '#ef3e2c';
const text = (weight: number, size: number) => `${weight} ${size}px "Gabarito Variable", sans-serif`;
const display = (size: number) => `400 ${size}px "Shrikhand", serif`;

const aim = (p: PlayerView) => (p.stats.fired ? `${Math.round((p.stats.hits / p.stats.fired) * 100)}%` : '–');
const luckText = ({ lucky: l }: RoomView): string =>
  l ? `Colpo più fortunato: ${l.by} in ${cellName(l.x, l.y)} trova «${SHIP_NAMES[l.style][l.kind]}» di ${l.to}. Una probabilità su ${l.odds}.` : '';

/** La cartolina a parole, per chi non vede l'immagine. */
export function describe(room: RoomView): string {
  const best = room.players.find((p) => p.id === room.winner);
  return `Cartolina di seasick. Vince ${best?.nick ?? 'il mare'}. ${room.players.map((p) => `Mira di ${p.nick}: ${aim(p)}.`).join(' ')} ${luckText(room)}`.trim();
}

/** Scrive un testo andando a capo; restituisce la riga sotto l'ultima. */
function lines(c: CanvasRenderingContext2D, s: string, x: number, y: number, w: number, lead: number): number {
  let row = '';
  for (const word of s.split(' ')) {
    const next = row ? `${row} ${word}` : word;
    if (row && c.measureText(next).width > w) {
      c.fillText(row, x, y);
      y += lead;
      row = word;
    } else row = next;
  }
  c.fillText(row, x, y);
  return y + lead;
}

/** Riduce il carattere finché il testo sta nella larghezza. */
function fit(c: CanvasRenderingContext2D, s: string, font: (size: number) => string, size: number, w: number): void {
  do c.font = font(size);
  while (c.measureText(s).width > w && (size -= 2) > 18);
}

/** Francobollo dentellato con la bandiera di chi ha vinto. */
function stamp(c: CanvasRenderingContext2D, flag: number, x: number, y: number, w: number, h: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(0.035);
  c.fillStyle = '#ffffff';
  c.shadowColor = 'rgb(10 51 80 / 0.35)';
  c.shadowBlur = 8;
  c.shadowOffsetY = 3;
  c.beginPath();
  const r = 6.5;
  const [nx, ny] = [Math.round(w / 21), Math.round(h / 21)];
  c.moveTo(0, 0);
  // I buchini della dentellatura: archi verso l'interno lungo i quattro lati.
  for (let i = 0; i < nx; i++) c.arc(((i + 0.5) * w) / nx, 0, r, Math.PI, 0, true);
  c.lineTo(w, 0);
  for (let i = 0; i < ny; i++) c.arc(w, ((i + 0.5) * h) / ny, r, -Math.PI / 2, Math.PI / 2, true);
  c.lineTo(w, h);
  for (let i = nx - 1; i >= 0; i--) c.arc(((i + 0.5) * w) / nx, h, r, 0, Math.PI, true);
  c.lineTo(0, h);
  for (let i = ny - 1; i >= 0; i--) c.arc(0, ((i + 0.5) * h) / ny, r, Math.PI / 2, -Math.PI / 2, true);
  c.closePath();
  c.fill();
  c.shadowColor = 'transparent';
  c.fillStyle = '#bfe6ea';
  c.fillRect(18, 18, w - 36, h - 36);
  c.save();
  c.translate(34, 40);
  drawFlag(c, flag, w - 68, (w - 68) * 0.68);
  c.lineWidth = 3;
  c.strokeStyle = NAVY;
  c.strokeRect(0, 0, w - 68, (w - 68) * 0.68);
  c.restore();
  c.fillStyle = NAVY;
  c.textAlign = 'center';
  c.font = display(30);
  c.fillText('seasick', w / 2, h - 58);
  c.font = text(700, 20);
  c.fillText('posta di mare', w / 2, h - 32);
  c.restore();
}

function postmark(c: CanvasRenderingContext2D, x: number, y: number, when: Date): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.2);
  c.globalAlpha = 0.72;
  c.strokeStyle = c.fillStyle = NAVY;
  c.lineWidth = 4;
  for (const r of [70, 47]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.textAlign = 'center';
  c.font = text(800, 24);
  c.fillText(when.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }), 0, 0);
  c.fillText(String(when.getFullYear()), 0, 25);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    for (let k = 0; k <= 40; k++) c.lineTo(76 + k * 3.9, -33 + i * 22 + Math.sin(k * 0.62) * 6);
    c.stroke();
  }
  c.restore();
}

/** Compone la cartolina. `photo` disegna la flotta sul mare nel riquadro richiesto. */
export async function makePostcard(room: RoomView, photo: (c: CanvasRenderingContext2D, x: number, y: number) => void): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(display(80), 'Saluti'), document.fonts.load(text(800, 40), 'Saluti')]);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);
  photo(c, EDGE, EDGE);

  const win = room.winner === room.you;
  const best = room.players.find((p) => p.id === room.winner) ?? room.players[0];
  const title = win ? 'Saluti dal podio!' : 'Saluti dal fondale!';
  c.textAlign = 'center';
  fit(c, title, display, 118, PHOTO_SIZE[0] - 80);
  c.save();
  c.translate(W / 2, 165);
  c.rotate(-0.03);
  c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = NAVY;
  c.lineWidth = 26;
  c.strokeText(title, 0, 8);
  c.fillText(title, 0, 8);
  c.fillStyle = SUN;
  c.fillText(title, 0, 0);
  c.restore();

  // Il retro: a sinistra i saluti, a destra francobollo e indirizzo.
  const mid = 668;
  const top = PHOTO + 66;
  const left = EDGE + 26;
  const wide = mid - left - 40;
  c.textAlign = 'left';
  c.fillStyle = RED;
  const headline = room.champion ? `${best.nick} vince la serie!` : `Vince ${best.nick}!`;
  fit(c, headline, display, 56, wide);
  c.fillText(headline, left, top);
  let y = top + 62;
  for (const p of [...room.players].sort((a, b) => a.place - b.place)) {
    c.save();
    c.translate(left, y - 28);
    drawFlag(c, p.flag, 51, 34);
    c.lineWidth = 3;
    c.strokeStyle = NAVY;
    c.strokeRect(0, 0, 51, 34);
    c.restore();
    c.fillStyle = NAVY;
    c.textAlign = 'right';
    c.font = text(800, 34);
    const score = `${room.best > 1 ? `${p.sets} ${p.sets === 1 ? 'vinta' : 'vinte'}, ` : ''}mira ${aim(p)}`;
    c.fillText(score, left + wide, y);
    const room4 = wide - 70 - c.measureText(score).width - 20;
    c.textAlign = 'left';
    fit(c, p.nick, (s) => text(700, s), 34, room4);
    c.fillText(p.nick, left + 70, y);
    y += 56;
  }
  c.fillStyle = SOFT;
  c.font = text(600, 32);
  if (room.lucky) lines(c, luckText(room), left, y + 22, wide, 42);

  c.strokeStyle = '#c4dde2';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(mid, PHOTO + 30);
  c.lineTo(mid, H - EDGE - 26);
  c.stroke();

  stamp(c, best.flag, 838, PHOTO + 24, 190, 214);
  postmark(c, 800, PHOTO + 190, new Date());

  c.textAlign = 'left';
  const rows = ['A chi si crede', 'un ammiraglio', 'seasick.lorenzozuin.com'];
  rows.forEach((row, i) => {
    const at = PHOTO + 338 + i * 70;
    c.fillStyle = i === 2 ? RED : NAVY;
    fit(c, row, (s) => text(i === 2 ? 800 : 650, s), 36, W - EDGE - 26 - mid - 36);
    c.fillText(row, mid + 36, at);
    c.beginPath();
    c.moveTo(mid + 36, at + 15);
    c.lineTo(W - EDGE - 26, at + 15);
    c.stroke();
  });
  return cv;
}
