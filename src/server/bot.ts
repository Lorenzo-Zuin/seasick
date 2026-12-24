import type { Echo, Held, MoveId, Ship } from '../shared/types';
import { CELLS, OUT, SIZE, SMALL, afloat, botAim, shipCells, sideOf } from '../shared/rules';
import { chainCells, decoyFits, flagship, freeCells, sonarCells, tideFits, untouched } from '../shared/moves';

/** Quello che un bot può guardare: il proprio mare e la mappa pubblica degli altri. */
export interface Seen {
  id: string;
  ships: Ship[];
  shots: string;
  held: Held | null;
}
export interface Me extends Seen {
  fired: number;
  echo: Echo | null;
}
export interface Choice {
  target?: string;
  x?: number;
  y?: number;
  vertical?: boolean;
  kind?: Ship['kind'];
}

const any = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
const at = (i: number) => ({ x: i % SIZE, y: Math.floor(i / SIZE) });

/** Dove tira il bot. Se ha usato il sonar tiene conto della risposta. */
export function aimAt(foe: Seen, echo: Echo | null): number {
  let shots = foe.shots;
  if (echo?.target === foe.id && !shots.includes('x')) {
    const cells = sonarCells(echo.x, echo.y);
    const free = cells.filter((c) => shots[c] === '.');
    if (echo.ships && free.length && cells.every((c) => shots[c] === '.' || shots[c] === 'o')) return any(free);
    if (!echo.ships && freeCells(shots).length > free.length) shots = [...shots].map((c, i) => (free.includes(i) ? 'o' : c)).join('');
  }
  return botAim(shots, afloat(foe.ships, foe.shots).map((q) => q.kind));
}

/** Decide se è il momento della mossa speciale. Null: per ora si spara e basta. */
export function botMove(id: MoveId, me: Me, foes: readonly Seen[]): Choice | null {
  const side = sideOf(me.shots);
  /** Tiri da fare prima di una mossa: nel mare piccolo la partita dura molto meno. */
  const after = (n: number) => me.fired >= (side === SMALL ? Math.ceil(n / 3) : n);
  // Con la nave ammiraglia già colpita conviene sbrigarsi.
  const hurry = !untouched(flagship(me.ships), me.shots);
  const chance = (p: number) => hurry || Math.random() < p;
  const wounded = foes.filter((f) => f.shots.includes('x'));
  const foe = any(foes);

  switch (id) {
    case 'esca': {
      const near = new Set(me.ships.flatMap(shipCells).flatMap((c) => [c - SIZE, c + SIZE, c % SIZE ? c - 1 : c, c % SIZE < SIZE - 1 ? c + 1 : c]));
      const free = freeCells(me.shots).filter((c) => decoyFits(me.ships, me.shots, at(c).x, at(c).y));
      const far = free.filter((c) => !near.has(c));
      return free.length ? at(any(far.length ? far : free)) : null;
    }
    case 'raggio': {
      const loose = foes.filter((f) => !f.held);
      return after(5) && loose.length && chance(0.35) ? { target: any(loose).id } : null;
    }
    case 'sonar': {
      if (wounded.length || !after(6) || !chance(0.5)) return null;
      let best = { x: 1, y: 1, n: -1 };
      for (let y = 1; y < side - 1; y++) {
        for (let x = 1; x < side - 1; x++) {
          const n = sonarCells(x, y, side).filter((c) => foe.shots[c] === '.').length + Math.random();
          if (n > best.n) best = { x, y, n };
        }
      }
      return { target: foe.id, x: best.x, y: best.y };
    }
    case 'catena': {
      if (wounded.length || !after(4) || !chance(0.5)) return null;
      const lines = Array.from({ length: CELLS * 2 }, (_, i) => ({ ...at(i % CELLS), vertical: i >= CELLS }))
        .map((l) => ({ ...l, n: chainCells(l.x, l.y, l.vertical, side).filter((c) => foe.shots[c] === '.').length }));
      const most = Math.max(...lines.map((l) => l.n));
      const { x, y, vertical } = any(lines.filter((l) => l.n === most));
      return { target: foe.id, x, y, vertical };
    }
    case 'marea': {
      if ([...me.shots].filter((c) => c !== '.' && c !== OUT).length < (side === SMALL ? 7 : 26) || !chance(0.5)) return null;
      const spots = me.ships.filter((s) => untouched(s, me.shots)).flatMap((s) =>
        Array.from({ length: CELLS * 2 }, (_, i) => ({ ...s, ...at(i % CELLS), vertical: i >= CELLS })).filter((m) => tideFits(m, me.ships, me.shots)));
      // Dove l'avversario ha già sparato a vuoto non guarda più.
      const seen = (s: Ship) => shipCells(s).filter((c) => me.shots[c] === 'o').length / shipCells(s).length;
      const most = Math.max(...spots.map(seen));
      if (!spots.length) return null;
      const { kind, x, y, vertical } = any(spots.filter((s) => seen(s) === most));
      return { kind, x, y, vertical };
    }
    case 'abbuffata': {
      const prey = wounded[0] ?? (hurry ? foe : null);
      return prey && chance(0.7) ? { target: prey.id, ...at(aimAt(prey, me.echo)) } : null;
    }
  }
}

