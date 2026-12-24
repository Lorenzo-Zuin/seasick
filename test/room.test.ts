import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELLS, FLEET, fleetOf, isSunk, randomFleet, shipCells } from '../src/shared/rules';
import { MOVE_OF, TIDE_WASH, freeCells, flagship, moveOf, tideFits, untouched } from '../src/shared/moves';
import type { ScoreEntry } from '../src/server/scores';
import type { ClientMsg, GameEvent, MoveId, RoomView, ServerMsg, Ship, Side, StyleId } from '../src/shared/types';

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown, readonly env: unknown) {} } }));
vi.stubGlobal('WebSocketRequestResponsePair', class {});
const { Room } = await import('../src/server/room');

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];

/** Una connessione finta: tiene l'ultimo stato e tutti gli eventi ricevuti. */
class Seat {
  tag: unknown = null;
  room!: RoomView;
  ev: GameEvent[] = [];
  errors: string[] = [];
  syncs = 0;
  closed = false;
  constructor(readonly table: Table, readonly n: number) {}
  serializeAttachment(v: unknown) { this.tag = structuredClone(v); }
  deserializeAttachment() { return this.tag; }
  close() { this.closed = true; }
  send(raw: string) {
    const m = JSON.parse(raw) as ServerMsg;
    if (m.t === 'error') this.errors.push(m.code);
    if (m.t !== 'sync') return;
    this.syncs++;
    this.room = m.room;
    this.ev.push(...m.ev);
    this.table.audit(this, m.ev);
  }
  /** Il tempo passa un po' a ogni messaggio: altrimenti sembrerebbe una raffica. */
  say(m: ClientMsg) {
    vi.setSystemTime(Date.now() + this.table.pace);
    return this.table.room.webSocketMessage(this as never, JSON.stringify(m));
  }
  get me() { return this.room.players.find((p) => p.id === this.room.you)!; }
  get foes() { return this.room.players.filter((p) => p.id !== this.room.you && !p.out); }
  get turn() { return this.room.turn === this.room.you; }
}

/** Una stanza vera con intorno un Cloudflare finto. */
class Table {
  seats: Seat[] = [];
  alarmAt: number | null = null;
  /** Gli orari passati a setAlarm, uno per chiamata: ognuna conta come una riga scritta. */
  alarms: number[] = [];
  saves = 0;
  /** Quanto passa prima di ogni messaggio. */
  pace = 150;
  scores: unknown[] = [];
  ready = Promise.resolve();
  room: InstanceType<typeof Room>;
  private store = new Map<string, unknown>();
  constructor() {
    const stub = { getByName: () => ({ report: async () => {}, add: async (e: unknown) => void this.scores.push(e) }) };
    const ctx = {
      storage: {
        get: async (k: string) => structuredClone(this.store.get(k)), put: async (k: string, v: unknown) => {
          if (k === 'room') this.saves++;
          this.store.set(k, structuredClone(v));
        },
        getAlarm: async () => this.alarmAt, setAlarm: async (t: number) => void this.alarms.push((this.alarmAt = t)), deleteAlarm: async () => void (this.alarmAt = null), deleteAll: async () => {
          this.store.clear();
          this.alarmAt = null;
        },
      },
      getWebSockets: () => this.seats, acceptWebSocket: (ws: Seat) => void this.seats.push(ws), setWebSocketAutoResponse: () => {}, blockConcurrencyWhile: (f: () => Promise<void>) => (this.ready = f()), waitUntil: () => {},
    };
    this.room = new Room(ctx as never, { PORT: stub, SCORES: stub } as never);
  }
  /** Vero finché la stanza ha qualcosa di salvato. */
  get saved() { return this.store.size > 0; }
  async open(mode: 2 | 3, side: Side = 10) {
    await this.ready;
    await this.room.init('PROVA-100', mode, side, false, true);
  }
  async sit(n: number) {
    const seat = new Seat(this, n);
    this.seats.push(seat);
    await seat.say({ t: 'join', token: uuid(n), lid: uuid(n + 50), nick: `Prova ${n}` });
    return seat;
  }
  /** Fa suonare la sveglia. */
  async ring() {
    vi.setSystemTime(this.alarmAt!);
    // Come su Cloudflare: quando suona, la sveglia non è più fissata.
    this.alarmAt = null;
    await this.room.alarm();
  }
  /** Fa scattare la prossima scadenza: la sveglia può suonare una volta in anticipo. */
  async tick() {
    const { saves } = this;
    await this.ring();
    if (this.saves === saves && this.alarmAt !== null) await this.ring();
  }
  /** Nessun messaggio deve raccontare più di quanto il gioco permette. */
  audit(seat: Seat, ev: GameEvent[]) {
    const { room } = seat;
    for (const p of room.players) {
      if (p.id === room.you || room.phase === 'over') continue;
      expect(p.ships.every((s) => isSunk(s, p.shots))).toBe(true);
      expect(p.ships.length).toBe(fleetOf(room.side).length - p.afloat.length);
      expect(p.decoy).toBeNull();
      if (p.move === 'esca') expect(p.shots).toContain('q');
    }
    for (const e of ev) {
      if (e.t === 'move' && e.by !== room.you) {
        expect(e.ships).toBeUndefined();
        expect(e.id).not.toBe('esca');
        if (e.id === 'marea') expect(Object.keys(e).sort()).toEqual(['by', 'id', 't']);
      }
      if (e.t === 'shot' && e.target !== room.you) expect(e.decoy).toBeUndefined();
    }
    if (room.phase !== 'over') expect(room.lucky).toBeNull();
    if (room.phase === 'playing') expect(room.players.filter((p) => p.id === room.turn && !p.out)).toHaveLength(1);
  }
}

const rows = (flagship: StyleId): Ship[] => FLEET.map(({ kind }, y) => ({ kind, x: 0, y, vertical: false, style: kind === 'ammiraglia' ? flagship : 'marina' }));
const flagshipOf = (id: MoveId) => (Object.keys(MOVE_OF) as StyleId[]).find((s) => MOVE_OF[s] === id)!;

/** Due persone con le navi in fila da A. Restituisce prima chi ha il turno. */
async function duel(id: MoveId, setup?: (host: Seat) => Promise<void>): Promise<[Seat, Seat, Table]> {
  const t = new Table();
  await t.open(2);
  const a = await t.sit(1);
  const b = await t.sit(2);
  await setup?.(a);
  for (const s of [a, b]) await s.say({ t: 'fleet', ships: rows(flagshipOf(id)), ready: true });
  expect(a.room.phase).toBe('playing');
  return a.turn ? [a, b, t] : [b, a, t];
}
const fire = (s: Seat, i: number) => s.say({ t: 'fire', target: s.foes[0].id, x: i % 10, y: Math.floor(i / 10) });
const shots = (s: Seat) => s.ev.filter((e) => e.t === 'shot');

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('mosse sul server', () => {
  it('sonar: conta le navi, lo dice solo a chi lo usa, e vale una volta sola', async () => {
    const [a, b] = await duel('sonar');
    await a.say({ t: 'move', target: a.foes[0].id, x: 0, y: 0 });
    expect(a.ev.at(-1)).toMatchObject({ t: 'move', id: 'sonar', x: 1, y: 1, ships: 3 });
    expect(a.room.echo).toMatchObject({ x: 1, y: 1, ships: 3 });
    expect(b.room.echo).toBeNull();
    expect(b.room.players.find((p) => p.id === a.room.you)).toMatchObject({ move: 'sonar', moved: true });
    expect(a.turn).toBe(true);
    await a.say({ t: 'move', target: a.foes[0].id, x: 5, y: 5 });
    expect(a.errors).toEqual(['bad-move']);
  });

  it('palla incatenata: tre caselle, e se una va a segno si tira ancora', async () => {
    const [a, b] = await duel('catena');
    await a.say({ t: 'move', target: a.foes[0].id, x: 5, y: 1, vertical: false });
    expect(shots(b).map((e) => [e.x, e.y, e.result, e.chain])).toEqual([[4, 1, 'miss', true], [5, 1, 'miss', true], [6, 1, 'miss', true]]);
    expect(b.turn).toBe(true);
    await b.say({ t: 'move', target: b.foes[0].id, x: 0, y: 7, vertical: true });
    expect(shots(a).slice(3).map((e) => e.result)).toEqual(['hit', 'sunk', 'sunk']);
    expect(b.turn).toBe(true);
    expect(b.me.stats).toEqual({ fired: 3, hits: 3, sunk: 2 });
  });

  it('papera esca: gli altri non se ne accorgono finché non la scoprono, poi saltano un turno', async () => {
    const [a, b] = await duel('esca');
    const [sa, sb] = [a.syncs, b.syncs];
    await a.say({ t: 'move', x: 8, y: 8 });
    expect([a.syncs - sa, b.syncs - sb]).toEqual([1, 0]);
    expect(a.me.decoy).toBe(88);
    await fire(a, 99);
    expect(b.room.players.find((p) => p.id === a.room.you)).toMatchObject({ move: null, moved: false, decoy: null });
    await fire(b, 88);
    expect(shots(b).at(-1)).toMatchObject({ result: 'hit' });
    expect(shots(a).at(-1)).toMatchObject({ result: 'hit', decoy: true });
    expect(b.turn).toBe(true);
    for (const [mine, his] of [[87, 19], [89, 29], [78, 39]]) {
      await fire(b, mine);
      await fire(a, his);
    }
    expect(b.me.held).toBeNull();
    await fire(b, 98);
    expect(shots(b).at(-1)).toMatchObject({ result: 'miss', quack: 88 });
    expect(b.me.held).toBe('esca');
    await fire(a, 49);
    expect(b.ev.at(-1)).toMatchObject({ t: 'skip', id: b.room.you });
    expect(a.turn).toBe(true);
    expect(b.me.held).toBeNull();
  });

  it('acqua alta: la nave si sposta e la marea cancella i segni senza dire dove è andata', async () => {
    const [a, b] = await duel('marea');
    const far = freeCells('.'.repeat(CELLS)).filter((c) => c % 10 >= 5);
    for (let i = 0; i < 20; i++) {
      await fire(a, far[i]);
      await fire(b, far[i]);
    }
    expect(a.me.shots.split('o')).toHaveLength(21);
    await a.say({ t: 'move', kind: 'corazzata', x: 5, y: 0, vertical: true });
    expect(a.me.ships.find((s) => s.kind === 'corazzata')).toMatchObject({ x: 5, y: 0, vertical: true });
    expect(a.me.shots.split('o')).toHaveLength(21 - TIDE_WASH);
    expect([0, 10, 20, 30].every((c) => a.me.shots[c + 5] === '.')).toBe(true);
    expect(b.ev.at(-1)).toEqual({ t: 'move', by: a.room.you, id: 'marea' });
    await fire(a, 91);
    await fire(b, 5);
    expect(shots(b).at(-1)).toMatchObject({ result: 'hit' });
  });

  it('raggio traente: l’avversario salta un turno', async () => {
    const [a, b] = await duel('raggio');
    await a.say({ t: 'move', target: a.foes[0].id });
    expect(b.me.held).toBe('raggio');
    await fire(a, 99);
    expect(a.ev.at(-1)).toMatchObject({ t: 'skip', id: b.room.you });
    expect(a.turn).toBe(true);
    await fire(a, 98);
    expect(b.turn).toBe(true);
  });

  it('abbuffata: se il tiro va a segno ce ne sono altri due anche a vuoto', async () => {
    const [a, b] = await duel('abbuffata');
    await a.say({ t: 'move', target: a.foes[0].id, x: 0, y: 0 });
    expect(shots(b)[0]).toMatchObject({ result: 'hit', style: 'buffet' });
    expect(b.room.spare).toBe(2);
    await fire(a, 99);
    await fire(a, 98);
    expect(a.turn).toBe(true);
    expect(a.room.spare).toBe(0);
    await fire(a, 97);
    expect(b.turn).toBe(true);
    await b.say({ t: 'move', target: b.foes[0].id, x: 9, y: 9 });
    expect(a.turn).toBe(true);
  });

  it('senza la nave da cinque, fuori turno o con dati sbagliati la mossa è rifiutata e non si consuma', async () => {
    const [a, b] = await duel('raggio');
    await b.say({ t: 'move', target: b.foes[0].id });
    expect(b.errors).toEqual(['not-your-turn']);
    for (const target of [a.room.you, 'nessuno', undefined]) await a.say({ t: 'move', target });
    expect(a.errors).toEqual(['bad-move', 'bad-move', 'bad-move']);
    expect(a.me.moved).toBe(false);
    for (let i = 0; i < 5; i++) await fire(a, i);
    await fire(a, 99);
    await b.say({ t: 'move', target: b.foes[0].id });
    expect(b.errors.at(-1)).toBe('bad-move');
  });

  it('chi apre la stanza può spegnere le mosse, gli altri no', async () => {
    const [a] = await duel('raggio', async (host) => {
      const guest = host.table.seats[1];
      await guest.say({ t: 'rules', moves: false, best: 5 });
      expect(host.room).toMatchObject({ moves: true, best: 1 });
      await guest.say({ t: 'fleet', ships: rows('marina'), ready: true });
      await host.say({ t: 'rules', moves: false, best: 1 });
      expect(guest.room.moves).toBe(false);
      expect(guest.me.ready).toBe(false);
    });
    expect(a.me.move).toBeNull();
    await a.say({ t: 'move', target: a.foes[0].id });
    expect(a.errors).toEqual(['bad-move']);
  });
});

/** Partita giocata fino in fondo da chi conosce le navi avversarie. Vince sempre `winner`. */
async function beat(winner: Seat, loser: Seat) {
  const targets = FLEET.flatMap(({ size }, y) => Array.from({ length: size }, (_, x) => y * 10 + x));
  let spare = 0;
  while (winner.room.phase === 'playing') {
    if (loser.turn) await fire(loser, 9 + 10 * (spare % 10) - Math.floor(spare++ / 10));
    else await fire(winner, targets.shift()!);
  }
}

describe('mare piccolo', () => {
  const fleet = (style: StyleId): Ship[] => fleetOf(5).map(({ kind }, y) => ({ kind, x: 0, y, vertical: false, style }));
  /** Quattro navi in fila da A: 3, 2, 2, 1. */
  const small = async (style: StyleId): Promise<[Seat, Seat, Table]> => {
    const t = new Table();
    await t.open(2, 5);
    const [a, b] = [await t.sit(1), await t.sit(2)];
    for (const s of [a, b]) await s.say({ t: 'fleet', ships: fleet(style), ready: true });
    expect(a.room).toMatchObject({ phase: 'playing', side: 5 });
    return a.turn ? [a, b, t] : [b, a, t];
  };

  it('rifiuta la flotta grande, i tiri e le mosse fuori dalle venticinque caselle', async () => {
    const [a] = await small('marina');
    expect(freeCells(a.me.shots)).toHaveLength(25);
    for (const at of [5, 50, 99]) await fire(a, at);
    expect(a.errors).toEqual(['bad-shot', 'bad-shot', 'bad-shot']);
    await a.say({ t: 'move', target: a.foes[0].id, x: 5, y: 0 });
    expect(a.errors.at(-1)).toBe('bad-move');
    const t = new Table();
    await t.open(2, 5);
    const c = await t.sit(1);
    await c.say({ t: 'fleet', ships: rows('marina'), ready: true });
    expect(c.errors).toEqual(['bad-fleet']);
  });

  it('la mossa la porta la nave da tre, e il sonar resta dentro il mare', async () => {
    const [a, b] = await small('marina');
    await a.say({ t: 'move', target: a.foes[0].id, x: 4, y: 4 });
    expect(a.room.echo).toMatchObject({ x: 3, y: 3, ships: 0 });
    await fire(a, 44);
    for (const c of [0, 1, 2]) await fire(b, c);
    expect(b.ev.at(-1)).toMatchObject({ result: 'sunk', kind: 'incrociatore' });
  });

  it('la marea cancella quattro segni e copre la nave spostata', async () => {
    const [a, b] = await small('serenissima');
    for (const c of [4, 14, 24, 34, 44, 43]) {
      await fire(a, c);
      await fire(b, c);
    }
    await a.say({ t: 'move', kind: 'incrociatore', x: 4, y: 0, vertical: true });
    expect(a.errors).toEqual([]);
    expect([4, 14, 24].every((c) => a.me.shots[c] === '.')).toBe(true);
    expect(a.me.shots.split('o')).toHaveLength(3);
  });

  it('una partita perfetta di otto colpi finisce in classifica', async () => {
    const [a, , t] = await small('marina');
    t.pace = 6000;
    for (const c of [0, 1, 2, 10, 11, 20, 21, 30]) await fire(a, c);
    expect(a.room).toMatchObject({ phase: 'over', winner: a.room.you });
    expect(t.scores).toHaveLength(1);
  });
});

describe('serie di partite', () => {
  it('al meglio di tre: il punteggio resta, comincia chi ha perso, poi si riparte da zero', async () => {
    const [a, b, t] = await duel('sonar', (host) => host.say({ t: 'rules', moves: true, best: 3 }));
    t.pace = 6000;
    const next = async () => {
      for (const s of [a, b]) await s.say({ t: 'rematch' });
      expect(a.room.phase).toBe('lobby');
      for (const s of [a, b]) await s.say({ t: 'fleet', ships: rows('marina'), ready: true });
    };
    await beat(a, b);
    expect(a.room.champion).toBeNull();
    expect([a.me.sets, b.me.sets]).toEqual([1, 0]);
    await next();
    expect(b.turn).toBe(true);
    await beat(b, a);
    await next();
    expect(a.turn).toBe(true);
    await beat(a, b);
    expect(b.room.champion).toBe(a.room.you);
    expect([a.me.sets, b.me.sets, a.me.wins]).toEqual([2, 1, 2]);
    await next();
    expect([a.me.sets, b.me.sets, a.me.wins, a.room.champion]).toEqual([0, 0, 2, null]);
    expect(a.table.scores).toHaveLength(3);
  });

  it('se qualcuno se ne va la serie ricomincia', async () => {
    const [a, b] = await duel('sonar', (host) => host.say({ t: 'rules', moves: true, best: 5 }));
    await beat(a, b);
    await b.say({ t: 'leave' });
    expect(a.me.sets).toBe(1);
    await a.say({ t: 'rematch' });
    expect(a.room).toMatchObject({ phase: 'lobby', best: 5 });
    expect(a.me.sets).toBe(0);
  });

  it('il tiro più fortunato si racconta solo a partita finita', async () => {
    const [a, b] = await duel('raggio');
    await beat(a, b);
    // Le navi da una casella restano per ultime: 100 caselle meno quelle già provate, divise per due.
    expect(a.room.lucky).toMatchObject({ by: a.me.nick, to: b.me.nick });
    expect(a.room.lucky!.odds).toBeGreaterThan(20);
    expect(b.room.lucky).toEqual(a.room.lucky);
  });
});

describe('partite che valgono per la classifica', () => {
  /** Quanto dura nel gioco, al minimo, l'animazione di un tiro: prima non si può tirare di nuovo. È il caso più svelto, quello dei colpi galattici. */
  const SEEN = { miss: 1530, hit: 1830, sunk: 3730 };

  it('due connessioni che tirano a raffica non entrano in classifica', async () => {
    const [a, b, t] = await duel('sonar');
    await beat(a, b);
    expect(a.room).toMatchObject({ phase: 'over', winner: a.room.you });
    expect(a.me.points).toBeGreaterThan(500);
    expect(t.scores).toEqual([]);
  });

  it('nemmeno se una delle due si arrende dopo dieci tiri', async () => {
    const [a, b, t] = await duel('sonar');
    for (const c of [0, 1, 2, 3, 4, 10, 11, 12, 13, 20]) await fire(a, c);
    await b.say({ t: 'leave' });
    expect(a.room.phase).toBe('over');
    expect(t.scores).toEqual([]);
  });

  it('una partita normale entra in classifica, con il vincitore e chi ha perso', async () => {
    const [a, b, t] = await duel('sonar');
    t.pace = 6000;
    await fire(a, 99);
    await fire(b, 0);
    await fire(b, 99);
    await beat(a, b);
    expect(t.scores).toHaveLength(1);
    const entries = t.scores[0] as ScoreEntry[];
    expect(entries).toHaveLength(2);
    expect(entries).toContainEqual({ lid: uuid(a.n + 50), nick: a.me.nick, points: a.me.points, won: true });
    expect(entries).toContainEqual({ lid: uuid(b.n + 50), nick: b.me.nick, points: 10, won: false });
  });

  it('chi tira appena finisce ogni animazione, il più in fretta possibile, entra lo stesso', async () => {
    const [a, b, t] = await duel('sonar');
    // Prima il mare vuoto e poi le navi: i tiri a vuoto sono quelli con meno margine.
    const cells = freeCells('.'.repeat(CELLS)).reverse();
    while (a.room.phase === 'playing') {
      // Un terzo di secondo per scegliere la casella: più svelto di così non clicca nessuno.
      t.pace = 330 + (shots(a).length ? SEEN[shots(a).at(-1)!.result] : 0);
      const [s, foe] = a.turn ? [a, b] : [b, a];
      await fire(s, cells.find((c) => foe.me.shots[c] === '.')!);
    }
    expect(t.scores).toHaveLength(1);
  });
});

describe('partite intere con i bot', () => {
  /** Una mossa a caso ma valida per chi gioca qui. */
  const wild = (s: Seat): ClientMsg | null => {
    const id = s.me.move;
    if (!id || s.me.moved || !s.me.afloat.includes(flagship(s.me.ships).kind) || Math.random() < 0.8) return null;
    const foe = pick(s.foes);
    const at = pick(freeCells(foe.shots));
    const free = freeCells(s.me.shots).filter((c) => !s.me.ships.some((q) => shipCells(q).includes(c)));
    const own = pick(free);
    if (id === 'esca') return free.length ? { t: 'move', x: own % 10, y: Math.floor(own / 10) } : null;
    if (id === 'raggio') return foe.held ? null : { t: 'move', target: foe.id };
    if (id !== 'marea') return { t: 'move', target: foe.id, x: at % 10, y: Math.floor(at / 10), vertical: Math.random() < 0.5 };
    for (let i = 0; i < 300; i++) {
      const q = pick(s.me.ships.filter((k) => untouched(k, s.me.shots)));
      const m = q && { ...q, x: Math.floor(Math.random() * 10), y: Math.floor(Math.random() * 10), vertical: Math.random() < 0.5 };
      if (m && tideFits(m, s.me.ships, s.me.shots)) return { t: 'move', kind: m.kind, x: m.x, y: m.y, vertical: m.vertical };
    }
    return null;
  };

  it.each([[2, 10], [3, 10], [2, 5], [3, 5]] as const)('in %i nel mare da %i arrivano sempre alla fine e ogni mossa viene usata', async (mode, side) => {
    const used = new Set<string>();
    const byBot = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const t = new Table();
      await t.open(mode, side);
      const me = await t.sit(1);
      for (let i = 1; i < mode; i++) await me.say({ t: 'addBot' });
      await me.say({ t: 'fleet', ships: randomFleet(undefined, undefined, side), ready: true });
      let steps = 0;
      let slips = 0;
      while (me.room.phase === 'playing') {
        expect(++steps).toBeLessThan(900);
        if (!me.turn) {
          await t.tick();
          continue;
        }
        const move = wild(me);
        if (move) await me.say(move);
        else if (Math.random() < 0.02 && slips++ < 2) await t.tick();
        else {
          const foe = pick(me.foes);
          const at = pick(freeCells(foe.shots));
          await me.say({ t: 'fire', target: foe.id, x: at % 10, y: Math.floor(at / 10) });
        }
      }
      expect(me.errors).toEqual([]);
      for (const p of me.room.players) {
        if (!p.moved) continue;
        used.add(moveOf(p.ships));
        if (p.bot) byBot.add(moveOf(p.ships));
      }
      expect(me.room.players.map((p) => p.place).sort()).toEqual(mode === 2 ? [1, 2] : [1, 2, 3]);
    }
    expect(used.size).toBe(6);
    expect(byBot.size).toBe(6);
    // Sono 60 partite intere: su un computer lento non bastano i 5 secondi predefiniti.
  }, 60_000);
});

describe('stanze che non servono più', () => {
  it('se le connessioni cadono senza avviso, il controllo periodico libera i posti e la stanza si cancella', async () => {
    const t = new Table();
    await t.open(2);
    await t.sit(1);
    // La sveglia della stanza appena aperta suona a vuoto. Poi, con una persona collegata, non ci sono scadenze: resta solo il controllo.
    await t.ring();
    expect(t.alarmAt).toBeGreaterThan(Date.now() + 3_600_000);
    t.seats.length = 0;
    for (let i = 0; i < 5 && t.saved; i++) await t.tick();
    expect(t.saved).toBe(false);
  });

  it('il controllo già fissato non si sposta a ogni salvataggio', async () => {
    const t = new Table();
    await t.open(2);
    const a = await t.sit(1);
    const check = t.alarmAt;
    await a.say({ t: 'chat', text: 'ciao' });
    await a.say({ t: 'rules', moves: false, best: 3 });
    expect(t.alarmAt).toBe(check);
  });

  it('in partita la sveglia non si sposta a ogni tiro, e il turno scade comunque all’ora giusta', async () => {
    const [a, b, t] = await duel('esca');
    t.pace = 10_000;
    /** Come su Cloudflare: la sveglia suona da sola mentre chi gioca pensa. */
    const think = async () => {
      const end = Date.now() + t.pace;
      while (t.alarmAt! <= end) await t.ring();
      vi.setSystemTime(end - t.pace);
    };
    const from = { saves: t.saves, alarms: t.alarms.length };
    let n = 0;
    while (a.room.phase === 'playing') {
      const [s, foe] = a.turn ? [a, b] : [b, a];
      await think();
      await fire(s, freeCells(foe.me.shots)[0]);
      n++;
    }
    expect([...a.errors, ...b.errors]).toEqual([]);
    expect(shots(a).some((e) => e.auto)).toBe(false);
    // Un salvataggio per tiro, ma la sveglia si fissa circa una volta ogni tre.
    expect(t.saves - from.saves).toBe(n);
    expect(t.alarms.length - from.alarms).toBeLessThan(n * 0.45);
  });

  it('una sveglia che suona prima del tempo non gioca, non salva e non manda niente: si fissa sulla scadenza', async () => {
    const [a, b, t] = await duel('sonar');
    vi.setSystemTime(Date.now() + 10_000);
    await fire(a, 99);
    const due = Date.now() + b.room.msLeft;
    expect(t.alarmAt).toBeLessThan(due);
    const { saves } = t;
    const { syncs } = b;
    await t.ring();
    expect([t.saves, b.syncs, t.alarmAt]).toEqual([saves, syncs, due]);
    // Alla scadenza vera parte il tiro automatico di chi non ha giocato.
    await t.ring();
    expect(Date.now()).toBe(due);
    expect(shots(b).at(-1)).toMatchObject({ by: b.room.you, auto: true });
  });

  it('una scadenza più vicina anticipa la sveglia', async () => {
    const [a, , t] = await duel('sonar');
    const before = t.alarmAt!;
    await t.room.webSocketClose(a as never);
    expect(t.alarmAt).toBe(Date.now() + 12_000);
    expect(t.alarmAt).toBeLessThan(before);
  });

  it('le connessioni che non entrano in stanza non si accumulano: restano le ultime otto', async () => {
    const t = new Table();
    await t.open(2);
    const a = await t.sit(1);
    const real = globalThis.Response;
    vi.stubGlobal('Response', class {});
    vi.stubGlobal('WebSocketPair', class { 0 = null; 1 = new Seat(t, 0); });
    try {
      for (let i = 0; i < 11; i++) {
        vi.setSystemTime(Date.now() + 10);
        await t.room.fetch();
      }
    } finally {
      vi.stubGlobal('Response', real);
    }
    expect(t.seats.filter((s) => s !== a).map((s) => s.closed)).toEqual([true, true, true, ...Array<boolean>(8).fill(false)]);
    expect(a.closed).toBe(false);
  });
});
