import type { MoveId, Ship, Side, StyleId } from './types';
import { CELLS, OUT, SIZE, SMALL, afloat, cellIndex, fits, inside, overlaps, shipCells, sizeOf } from './rules';

/** La nave che porta la mossa speciale, la più lunga della flotta: se affonda prima, la mossa va a fondo con lei. */
export const flagship = <T extends Pick<Ship, 'kind'>>(ships: readonly T[]): T => ships.reduce((a, b) => (sizeOf(b.kind) > sizeOf(a.kind) ? b : a));

export const MOVE_OF: Readonly<Record<StyleId, MoveId>> = {
  marina: 'sonar',
  pirati: 'catena',
  paperelle: 'esca',
  serenissima: 'marea',
  galattica: 'raggio',
  buffet: 'abbuffata',
};

export const moveOf = (ships: readonly Ship[]): MoveId => MOVE_OF[flagship(ships).style];
export const hasFlagship = (ships: readonly Ship[], shots: string): boolean => afloat(ships, shots).includes(flagship(ships));

/** Tiri in più dopo un'abbuffata andata a segno. */
export const FEAST = 2;
export const CHAIN = 3;
/** Segni di tiri a vuoto portati via dalla marea, compresi quelli sotto la nave spostata: così non dicono dov'è finita. */
export const TIDE_WASH = 12;
/** Nel mare piccolo ne bastano meno, ma almeno quante sono le caselle della nave più lunga. */
export const tideWash = (side: Side): number => (side === SMALL ? 4 : TIDE_WASH);
export const winsNeeded = (best: number): number => (best + 1) / 2;

const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));
/** Un quadrato di tre caselle per lato, sempre tutto dentro il mare. */
export const sonarCenter = (x: number, y: number, side: Side = SIZE): [number, number] => [clamp(x, 1, side - 2), clamp(y, 1, side - 2)];
export function sonarCells(x: number, y: number, side: Side = SIZE): number[] {
  const [cx, cy] = sonarCenter(x, y, side);
  return Array.from({ length: 9 }, (_, i) => cellIndex(cx - 1 + (i % 3), cy - 1 + Math.floor(i / 3)));
}

/** Le tre caselle della palla incatenata, con quella scelta al centro finché c'è posto. */
export function chainCells(x: number, y: number, vertical: boolean, side: Side = SIZE): number[] {
  const at = clamp((vertical ? y : x) - 1, 0, side - CHAIN);
  return Array.from({ length: CHAIN }, (_, i) => (vertical ? cellIndex(x, at + i) : cellIndex(at + i, y)));
}

/** La papera sta solo sull'acqua libera del proprio mare. */
export const decoyFits = (ships: readonly Ship[], shots: string, x: number, y: number): boolean =>
  inside(x, y) && shots[cellIndex(x, y)] === '.' && !ships.some((s) => shipCells(s).includes(cellIndex(x, y)));

/** Una nave si può spostare solo se nessuno l'ha ancora colpita. */
export const untouched = (ship: Ship, shots: string): boolean => shipCells(ship).every((c) => shots[c] === '.');

/** La nave spostata deve stare in acqua libera; i tiri a vuoto li porta via la marea. */
export function tideFits(moved: Ship, ships: readonly Ship[], shots: string): boolean {
  const old = ships.find((s) => s.kind === moved.kind);
  if (!old || !untouched(old, shots) || !fits(moved) || overlaps(moved, ships)) return false;
  if (old.x === moved.x && old.y === moved.y && (old.vertical === moved.vertical || sizeOf(old.kind) === 1)) return false;
  return shipCells(moved).every((c) => shots[c] === '.' || shots[c] === 'o');
}

/**
 * Una papera colpita sembra una nave ferita. Si scopre quando tutte le caselle vicine sono acqua o navi già affondate:
 * a quel punto chi spara potrebbe arrivarci da solo, quindi non si svela niente di nuovo.
 */
export function unmask(shots: string, decoy: number | null): string | null {
  if (decoy === null || shots[decoy] !== 'x') return null;
  const x = decoy % SIZE;
  const y = Math.floor(decoy / SIZE);
  const known = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => !inside(x + dx, y + dy) || `o#${OUT}`.includes(shots[cellIndex(x + dx, y + dy)]));
  return known ? shots.slice(0, decoy) + 'q' + shots.slice(decoy + 1) : null;
}

export const freeCells = (shots: string): number[] => Array.from({ length: CELLS }, (_, i) => i).filter((i) => shots[i] === '.');
