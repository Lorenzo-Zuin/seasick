import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELLS, FLEET, isSunk, randomFleet, shipCells } from '../src/shared/rules';
import { MOVE_OF, TIDE_WASH, freeCells, moveOf, tideFits, untouched } from '../src/shared/moves';
import type { ClientMsg, GameEvent, MoveId, RoomView, ServerMsg, Ship, StyleId } from '../src/shared/types';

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
    vi.setSystemTime(Date.now() + 150);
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
        getAlarm: async () => this.alarmAt, setAlarm: async (t: number) => void this.alarms.push((this.alarmAt = t)), deleteAlarm: async () => void (this.alarmAt = null), deleteAll: async () => this.store.clear(),
      },
      getWebSockets: () => this.seats, acceptWebSocket: (ws: Seat) => void this.seats.push(ws), setWebSocketAutoResponse: () => {}, blockConcurrencyWhile: (f: () => Promise<void>) => (this.ready = f()), waitUntil: () => {},
    };
    this.room = new Room(ctx as never, { PORT: stub, SCORES: stub } as never);
  }
  /** Vero finché la stanza ha qualcosa di salvato. */
  get saved() { return this.store.size > 0; }
  async open(mode: 2 | 3) {
    await this.ready;
    await this.room.init('PROVA-100', mode, false, true);
  }
  async sit(n: number) {
    const seat = new Seat(this, n);
    this.seats.push(seat);
    await seat.say({ t: 'join', token: uuid(n), lid: uuid(n + 50), nick: `Prova ${n}` });
    return seat;
  }
  /** Fa scattare la prossima scadenza. */
  async tick() {
    vi.setSystemTime(this.alarmAt!);
    // Come su Cloudflare: quando suona, la sveglia non è più fissata.
    this.alarmAt = null;
    await this.room.alarm();
  }
  /** Nessun messaggio deve raccontare più di quanto il gioco permette. */
  audit(seat: Seat, ev: GameEvent[]) {
    const { room } = seat;
    for (const p of room.players) {
      if (p.id === room.you || room.phase === 'over') continue;
      expect(p.ships.every((s) => isSunk(s, p.shots))).toBe(true);
      expect(p.ships.length).toBe(FLEET.length - p.afloat.length);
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

describe('serie di partite', () => {
  it('al meglio di tre: il punteggio resta, comincia chi ha perso, poi si riparte da zero', async () => {
    const [a, b] = await duel('sonar', (host) => host.say({ t: 'rules', moves: true, best: 3 }));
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

describe('partite intere con i bot', () => {
  /** Una mossa a caso ma valida per chi gioca qui. */
  const wild = (s: Seat): ClientMsg | null => {
    const id = s.me.move;
    if (!id || s.me.moved || !s.me.afloat.includes('ammiraglia') || Math.random() < 0.8) return null;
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

  it.each([2, 3] as const)('in %i arrivano sempre alla fine e ogni mossa viene usata', async (mode) => {
    const used = new Set<string>();
    const byBot = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const t = new Table();
      await t.open(mode);
      const me = await t.sit(1);
      for (let i = 1; i < mode; i++) await me.say({ t: 'addBot' });
      await me.say({ t: 'fleet', ships: randomFleet(), ready: true });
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
  });
});

describe('stanze che non servono più', () => {
  it('se le connessioni cadono senza avviso, il controllo periodico libera i posti e la stanza si cancella', async () => {
    const t = new Table();
    await t.open(2);
    await t.sit(1);
    // In attesa, con una persona collegata, il gioco non ha scadenze: resta solo il controllo.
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

  it('in partita la sveglia si fissa solo quando cambia orario', async () => {
    const [a, b, t] = await duel('esca');
    const since = async (f: () => Promise<unknown>) => {
      const [saves, alarms] = [t.saves, t.alarms.length];
      await f();
      return { saves: t.saves - saves, alarms: t.alarms.length - alarms };
    };
    // Un tiro sposta la scadenza del turno: una chiamata sola.
    expect(await since(() => fire(a, 99))).toEqual({ saves: 1, alarms: 1 });
    // La papera esca, chi non è di turno che cade e poi rientra: si salva, ma la scadenza resta quella.
    expect(await since(async () => {
      await b.say({ t: 'move', x: 8, y: 8 });
      await t.room.webSocketClose(a as never);
      await a.say({ t: 'join', token: uuid(a.n), lid: uuid(a.n + 50), nick: 'Prova' });
    })).toEqual({ saves: 3, alarms: 0 });
    // Una sveglia suonata va fissata di nuovo anche allo stesso orario, altrimenti la partita si ferma.
    const due = t.alarmAt;
    t.alarmAt = null;
    await t.room.alarm();
    expect(t.alarmAt).toBe(due);
    expect((await since(() => t.tick())).alarms).toBe(1);
    expect(t.alarmAt).toBeGreaterThan(Date.now());
    while (a.room.phase === 'playing') {
      const [s, foe] = a.turn ? [a, b] : [b, a];
      await fire(s, freeCells(foe.me.shots)[0]);
    }
    // Una sola chiamata ripete l'orario della precedente: quella dopo la sveglia suonata in anticipo.
    expect(t.alarms.filter((at, i) => at === t.alarms[i - 1])).toEqual([due]);
    expect(t.alarms.length).toBeLessThan(t.saves);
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
