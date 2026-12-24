import type { Kind, Ship, Side, StyleId } from './types';

export const SIZE = 10;
export const CELLS = SIZE * SIZE;
/**
 * La mappa ha sempre dieci caselle per riga. Il mare piccolo ne occupa l'angolo in alto a sinistra
 * e le altre valgono OUT: chi cerca caselle libere ('.') non le trova mai.
 */
export const SMALL = 5;
export const OUT = ' ';
export const emptySea = (side: Side): string =>
  Array.from({ length: CELLS }, (_, i) => (i % SIZE < side && i < side * SIZE ? '.' : OUT)).join('');
export const sideOf = (shots: string): Side => (shots.includes(OUT) ? SMALL : SIZE);
export const TURN_MS = 30_000;
export const PLACE_MS = 90_000;
export const NICK_MAX = 16;

export const FLEET: readonly { kind: Kind; size: number }[] = [
  { kind: 'ammiraglia', size: 5 },
  { kind: 'corazzata', size: 4 },
  { kind: 'incrociatore', size: 3 },
  { kind: 'sottomarino', size: 3 },
  { kind: 'fregata', size: 3 },
  { kind: 'motovedetta', size: 2 },
  { kind: 'rimorchiatore', size: 2 },
  { kind: 'scialuppa', size: 1 },
  { kind: 'canotto', size: 1 },
];
/** Nel mare piccolo ci sono quattro navi: otto caselle su venticinque. */
const SMALL_FLEET = FLEET.filter(({ kind }) => ['incrociatore', 'motovedetta', 'rimorchiatore', 'scialuppa'].includes(kind));
export const fleetOf = (side: Side): typeof FLEET => (side === SMALL ? SMALL_FLEET : FLEET);
export const KINDS = FLEET.map((f) => f.kind);
export const STYLES: readonly StyleId[] = ['marina', 'pirati', 'paperelle', 'serenissima', 'galattica', 'buffet'];
export const EMOTES = ['ciao', 'risata', 'pianto', 'rabbia', 'paura', 'cuore', 'pomodoro', 'nanna'] as const;
export const isEmote = (id: unknown): id is string => (EMOTES as readonly unknown[]).includes(id);
/** Easter egg che si vedono sullo schermo di tutta la stanza. */
export const SHARED_EGGS = ['kraken', 'spritz', 'acquaalta', 'disco', 'cocco', 'papera', 'ufo'] as const;

export const POINTS = { hit: 10, sunk: 30, win2: 100, win3: 150, second3: 50 } as const;

export const sizeOf = (kind: Kind): number => FLEET.find((f) => f.kind === kind)!.size;
export const cellIndex = (x: number, y: number): number => y * SIZE + x;
export const cellName = (x: number, y: number): string => 'ABCDEFGHIJ'[x] + (y + 1);
export const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export function shipCells(s: Pick<Ship, 'kind' | 'x' | 'y' | 'vertical'>): number[] {
  return Array.from({ length: sizeOf(s.kind) }, (_, i) =>
    s.vertical ? cellIndex(s.x, s.y + i) : cellIndex(s.x + i, s.y),
  );
}

export function fits(s: Pick<Ship, 'kind' | 'x' | 'y' | 'vertical'>, side: Side = SIZE): boolean {
  const len = sizeOf(s.kind) - 1;
  return inside(s.x, s.y) && s.x + (s.vertical ? 0 : len) < side && s.y + (s.vertical ? len : 0) < side;
}

export function overlaps(a: Ship, others: readonly Ship[]): boolean {
  const cells = new Set(shipCells(a));
  return others.some((o) => o.kind !== a.kind && shipCells(o).some((c) => cells.has(c)));
}

/** Verifica una flotta ricevuta dalla rete e la restituisce ripulita, oppure null. */
export function parseFleet(raw: unknown, side: Side = SIZE): Ship[] | null {
  const kinds = fleetOf(side);
  if (!Array.isArray(raw) || raw.length !== kinds.length) return null;
  const fleet: Ship[] = [];
  for (const { kind } of kinds) {
    const r = raw.find((s) => s && typeof s === 'object' && s.kind === kind);
    if (!r || !Number.isInteger(r.x) || !Number.isInteger(r.y) || typeof r.vertical !== 'boolean') return null;
    if (!STYLES.includes(r.style)) return null;
    const ship: Ship = { kind, x: r.x, y: r.y, vertical: r.vertical, style: r.style };
    if (!fits(ship, side) || overlaps(ship, fleet)) return null;
    fleet.push(ship);
  }
  return fleet;
}

const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)];

export function randomFleet(style?: (kind: Kind) => StyleId, rnd: () => number = Math.random, side: Side = SIZE): Ship[] {
  const kinds = fleetOf(side);
  for (;;) {
    const fleet: Ship[] = [];
    for (const { kind, size } of kinds) {
      for (let attempt = 0; attempt < 200; attempt++) {
        const vertical = rnd() < 0.5;
        const long = Math.floor(rnd() * (side - size + 1));
        const across = Math.floor(rnd() * side);
        const ship: Ship = {
          kind,
          vertical,
          x: vertical ? across : long,
          y: vertical ? long : across,
          style: style ? style(kind) : pick(STYLES, rnd),
        };
        if (!overlaps(ship, fleet)) {
          fleet.push(ship);
          break;
        }
      }
    }
    if (fleet.length === kinds.length) return fleet;
  }
}

/** Applica un tiro e aggiorna la mappa dei colpi. */
export function resolveShot(
  ships: readonly Ship[],
  shots: string,
  x: number,
  y: number,
): { shots: string; result: 'miss' | 'hit' | 'sunk'; ship?: Ship } | null {
  const at = cellIndex(x, y);
  if (!inside(x, y) || shots[at] !== '.') return null;
  const map = shots.split('');
  const ship = ships.find((s) => shipCells(s).includes(at));
  if (!ship) {
    map[at] = 'o';
    return { shots: map.join(''), result: 'miss' };
  }
  map[at] = 'x';
  const cells = shipCells(ship);
  if (!cells.every((c) => map[c] === 'x')) return { shots: map.join(''), result: 'hit' };
  for (const c of cells) map[c] = '#';
  return { shots: map.join(''), result: 'sunk', ship };
}

export const isSunk = (ship: Ship, shots: string): boolean => shipCells(ship).every((c) => shots[c] === '#');
export const afloat = (ships: readonly Ship[], shots: string): Ship[] => ships.filter((s) => !isSunk(s, shots));

/** Scelta del bot: completa le navi già colpite, altrimenti cerca a scacchiera. Usa solo la mappa pubblica. */
export function botAim(shots: string, afloatKinds: readonly Kind[], rnd: () => number = Math.random): number {
  const free = (x: number, y: number) => inside(x, y) && shots[cellIndex(x, y)] === '.';
  const hit = (x: number, y: number) => inside(x, y) && shots[cellIndex(x, y)] === 'x';
  const lined: number[] = [];
  const near: number[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!hit(x, y)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!free(x + dx, y + dy)) continue;
        (hit(x - dx, y - dy) ? lined : near).push(cellIndex(x + dx, y + dy));
      }
    }
  }
  if (lined.length) return pick(lined, rnd);
  if (near.length) return pick(near, rnd);

  // Le navi da una casella non aiutano a scegliere dove cercare: contano solo quando restano da sole.
  const sizes = afloatKinds.map(sizeOf);
  const long = sizes.filter((n) => n > 1);
  const smallest = Math.min(...(long.length ? long : sizes), 5);
  const all: number[] = [];
  const parity: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (shots[i] !== '.') continue;
    all.push(i);
    if (((i % SIZE) + Math.floor(i / SIZE)) % smallest === 0) parity.push(i);
  }
  return pick(parity.length ? parity : all, rnd);
}

/** Toglie caratteri invisibili e a capo, poi accorcia. */
function tidy(raw: unknown, max: number): string {
  const s = typeof raw === 'string' ? raw : '';
  const clean = s
    .normalize('NFC')
    .replace(/[\p{Zl}\p{Zp}\t\n\r]/gu, ' ')
    // Il carattere U+200D resta: tiene insieme le faccine composte.
    .replace(/(?!\u200d)\p{C}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...clean].slice(0, max).join('').trim();
}

export const cleanNick = (raw: unknown): string => tidy(raw, NICK_MAX).replace(/\u200d/g, '').trim() || 'Mozzo';

export const CHAT_MAX = 140;
/** Pausa minima tra due messaggi della stessa persona. */
export const CHAT_GAP_MS = 500;

export const cleanChat = (raw: unknown): string => {
  const text = tidy(raw, CHAT_MAX);
  return /[^\s\u200d]/u.test(text) ? text : '';
};
