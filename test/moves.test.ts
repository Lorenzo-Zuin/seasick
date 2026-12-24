import { describe, expect, it } from 'vitest';
import { CELLS, FLEET, STYLES, cellIndex, emptySea, randomFleet, shipCells } from '../src/shared/rules';
import { MOVE_OF, chainCells, decoyFits, hasFlagship, moveOf, sonarCells, tideFits, unmask, untouched } from '../src/shared/moves';
import type { Ship, StyleId } from '../src/shared/types';

const empty = '.'.repeat(CELLS);
/** Una nave per riga, tutte da A: 5, 4, 3, 3, 3, 2, 2, 1, 1. */
const line = (style: StyleId = 'marina'): Ship[] => FLEET.map(({ kind }, y) => ({ kind, x: 0, y, vertical: false, style }));
const mark = (cells: Record<string, number[]>, from = empty) => {
  const s = [...from];
  for (const [c, list] of Object.entries(cells)) for (const i of list) s[i] = c;
  return s.join('');
};

describe('mosse speciali', () => {
  it('ogni stile ne ha una diversa, e la decide la nave da cinque', () => {
    expect(new Set(Object.values(MOVE_OF)).size).toBe(STYLES.length);
    const mixed = line('pirati').map((s) => (s.kind === 'ammiraglia' ? { ...s, style: 'buffet' as const } : s));
    expect(moveOf(mixed)).toBe('abbuffata');
    expect(hasFlagship(mixed, empty)).toBe(true);
    expect(hasFlagship(mixed, mark({ '#': [0, 1, 2, 3, 4] }))).toBe(false);
  });

  it('sonar e palla incatenata restano sempre dentro il mare', () => {
    for (let i = 0; i < CELLS; i++) {
      const [x, y] = [i % 10, Math.floor(i / 10)];
      const area = sonarCells(x, y);
      expect(new Set(area).size).toBe(9);
      expect(area).toContain(i);
      for (const vertical of [true, false]) {
        const c = chainCells(x, y, vertical);
        expect(c).toContain(i);
        expect(c.map((k) => (vertical ? k % 10 : Math.floor(k / 10)))).toEqual([0, 0, 0].map(() => (vertical ? x : y)));
        expect(c[2] - c[0]).toBe(vertical ? 20 : 2);
      }
    }
  });

  it('nel mare piccolo le mosse restano nelle venticinque caselle', () => {
    const sea = emptySea(5);
    for (let i = 0; i < CELLS; i++) {
      if (sea[i] !== '.') continue;
      const [x, y] = [i % 10, Math.floor(i / 10)];
      for (const cells of [sonarCells(x, y, 5), chainCells(x, y, true, 5), chainCells(x, y, false, 5)]) {
        expect(cells).toContain(i);
        expect(cells.every((c) => sea[c] === '.')).toBe(true);
      }
    }
    expect(decoyFits([], sea, 5, 0)).toBe(false);
    // Sull'angolo del mare piccolo le caselle fuori contano come note.
    expect(unmask(mark({ x: [44], o: [43, 34] }, sea), 44)![44]).toBe('q');
  });

  it('la papera esca sta solo in acqua libera', () => {
    expect(decoyFits(line(), empty, 9, 9)).toBe(true);
    expect(decoyFits(line(), empty, 0, 0)).toBe(false);
    expect(decoyFits(line(), mark({ o: [99] }), 9, 9)).toBe(false);
    expect(decoyFits(line(), empty, 10, 0)).toBe(false);
  });

  it('la papera si scopre solo quando chi spara potrebbe già capirlo', () => {
    const at = cellIndex(5, 5);
    expect(unmask(mark({ x: [at], o: [54, 56, 45] }), at)).toBeNull();
    expect(unmask(mark({ x: [at], o: [54, 56, 45, 65] }), at)![at]).toBe('q');
    expect(unmask(mark({ x: [at], o: [54, 56, 45], '#': [65] }), at)![at]).toBe('q');
    // Accanto a una nave ferita potrebbe essere un suo pezzo: resta coperta.
    expect(unmask(mark({ x: [at, 65], o: [54, 56, 45] }), at)).toBeNull();
    expect(unmask(mark({ x: [0], o: [1, 10] }), 0)![0]).toBe('q');
    expect(unmask(mark({ o: [54, 56, 45, 65] }), at)).toBeNull();
    expect(unmask(empty, null)).toBeNull();
  });

  it('la marea sposta solo navi intere, in acqua libera o dove si è già sparato a vuoto', () => {
    const ships = line();
    const [big] = ships;
    const to = (o: Partial<Ship>, shots = empty) => tideFits({ ...big, ...o }, ships, shots);
    expect(to({ x: 5, y: 9 })).toBe(true);
    expect(to({ x: 9, y: 0, vertical: true })).toBe(true);
    expect(to({ x: 6, y: 9 })).toBe(false);
    expect(to({ x: 0, y: 1 })).toBe(false);
    expect(to({})).toBe(false);
    expect(to({ x: 5, y: 9 }, mark({ o: [95, 96] }))).toBe(true);
    expect(to({ x: 5, y: 9 }, mark({ q: [95] }))).toBe(false);
    expect(to({ x: 5, y: 9 }, mark({ x: [2] }))).toBe(false);
    expect(untouched(big, mark({ x: [2] }))).toBe(false);
  });

  it('una nave da una casella girata sul posto non è spostata', () => {
    const ships = randomFleet();
    const small = ships.find((s) => s.kind === 'canotto')!;
    expect(tideFits({ ...small, vertical: !small.vertical }, ships, empty)).toBe(false);
    expect(shipCells(small)).toHaveLength(1);
  });
});
