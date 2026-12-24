import { DurableObject } from 'cloudflare:workers';
import type {
  Best, ChatLine, ClientMsg, Echo, ErrorCode, GameEvent, Held, Kind, Lucky, Mode, MoveId, Phase, PlayerView, RoomView, ServerMsg, Ship, Side, Stats, StyleId,
} from '../shared/types';
import {
  CHAT_GAP_MS, OUT, PLACE_MS, POINTS, SHARED_EGGS, SIZE, SMALL, TURN_MS,
  afloat, cellIndex, cleanChat, emptySea, fleetOf, inside, isEmote, isSunk, parseFleet, randomFleet, resolveShot, shipCells, sizeOf,
} from '../shared/rules';
import {
  FEAST, chainCells, decoyFits, flagship, hasFlagship, moveOf, sonarCells, sonarCenter, tideFits, tideWash, unmask, winsNeeded,
} from '../shared/moves';
import { decentNick } from '../shared/names';
import { aimAt, botMove, type Choice } from './bot';
import { botFace, botReply } from './chatter';
import type { Env } from './index';

interface Player {
  id: string;
  token: string;
  lid: string;
  nick: string;
  flag: number;
  bot: boolean;
  ready: boolean;
  /** Istante della disconnessione, null se collegato. */
  goneAt: number | null;
  ships: Ship[];
  shots: string;
  out: boolean;
  place: number;
  idle: number;
  hitStreak: number;
  missStreak: number;
  stats: Stats;
  points: number;
  total: number;
  wins: number;
  again: boolean;
  /** Partite vinte nella serie in corso. */
  sets: number;
  /** Mossa speciale già usata. */
  used: boolean;
  decoy: number | null;
  /** Salterà il prossimo turno. */
  held: Held | null;
  /** Tiri di scorta dopo un'abbuffata. */
  spare: number;
  echo: Echo | null;
}

interface State {
  code: string;
  mode: Mode;
  side: Side;
  open: boolean;
  again: boolean;
  phase: Phase;
  host: string;
  seq: number;
  match: number;
  ranked: boolean;
  players: Player[];
  turn: string | null;
  deadline: number | null;
  botAt: number | null;
  winner: string | null;
  fired: number;
  startedAt: number;
  /** Quanto deve durare almeno la partita, con i tiri fatti finora, per valere in classifica. */
  leastMs: number;
  emptyAt: number | null;
  moves: boolean;
  best: Best;
  champion: string | null;
  /** Chi comincia la prossima partita della serie: chi ha perso peggio l'ultima. */
  starter: string | null;
  lucky: Lucky | null;
}

type Shot = Extract<GameEvent, { t: 'shot' }>;

/** Tempo lasciato ai client per mostrare il volo del proiettile prima che scatti il conto del turno. */
const ANIM_MS = { miss: 3200, hit: 3600, sunk: 6000 } as const;
const MOVE_MS: Record<MoveId, number> = { sonar: 3000, catena: 1200, esca: 0, marea: 4200, raggio: 3000, abbuffata: 1400 };
const QUACK_MS = 2400;
/**
 * Parte di quei tempi che nessuno può saltare. Il gioco lascia tirare di nuovo appena finisce l'animazione, che dura poco più della metà:
 * una partita più corta di così l'ha giocata un programma. Si guarda la somma e non il singolo tiro, perché chi ricarica la pagina non rivede l'animazione.
 */
const LEAST = 0.5;
const SKIP_MS = 2000;
const SEAT_GRACE_MS = 25_000;
const EMPTY_MS = 3 * 60_000;
const UNUSED_MS = 10 * 60_000;
/** Ogni quanto una stanza senza altre scadenze controlla chi è ancora collegato. */
const CHECK_MS = 6 * 3_600_000;
/** Connessioni aperte e mai entrate in stanza che si tengono: oltre questo numero si chiudono le più vecchie. */
const IDLE_MAX = 8;
const AWAY_TURN_MS = 12_000;
const MAX_MSG = 4096;
const CHAT_KEEP = 60;
/** Chi esce e rientra conta come una persona nuova: le reazioni su un messaggio vanno limitate. */
const MARKS_KEEP = 12;
const BOT_NICKS = ['Capitan Bullone', 'Nostromo Nando', 'Contessa Cozza', 'Mozzo Molla', 'Zia Triglia', 'Ammiraglio Alga'];

const uuid = /^[0-9a-f-]{36}$/;
/** Tutto quello che riparte da capo a ogni partita. */
const fresh = (side: Side) => ({
  shots: emptySea(side), out: false, place: 0, points: 0, stats: { fired: 0, hits: 0, sunk: 0 },
  used: false, decoy: null, held: null, spare: 0, echo: null,
});

export class Room extends DurableObject<Env> {
  private s: State | null = null;
  /** Gli ultimi messaggi della stanza: spariscono insieme alla stanza. */
  private chat: ChatLine[] = [];
  /** Contatori anti-raffica: basta tenerli in memoria. */
  private pace = new Map<string, number>();
  private news: Promise<unknown> = Promise.resolve();
  private traffic = new WeakMap<WebSocket, { from: number; n: number }>();
  /** L'orario della sveglia già fissata: ogni volta che si fissa conta come una riga scritta. */
  private wakeAt: number | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<State>('room');
      this.wakeAt = await ctx.storage.getAlarm();
      // Le stanze aperte con la versione precedente finiscono con le regole che avevano.
      this.s = saved
        ? {
          ...saved, side: saved.side ?? SIZE, moves: saved.moves ?? false, best: saved.best ?? 1, champion: saved.champion ?? null, starter: saved.starter ?? null, lucky: saved.lucky ?? null,
          startedAt: saved.startedAt ?? 0, leastMs: saved.leastMs ?? 0,
          players: saved.players.map((p) => ({ ...p, sets: p.sets ?? 0, used: p.used ?? false, decoy: p.decoy ?? null, held: p.held ?? null, spare: p.spare ?? 0, echo: p.echo ?? null })),
        }
        : null;
      if (this.s?.phase === 'lobby') this.refit();
      // I messaggi salvati dalla versione precedente non hanno il numero.
      this.chat = ((await ctx.storage.get<ChatLine[]>('chat')) ?? []).map((l, i) => ({ ...l, n: l.n ?? i + 1 }));
      await this.recount();
    });
  }

  /** Prepara una stanza nuova. Restituisce false se il codice è già in uso. */
  async init(code: string, mode: Mode, side: Side, open: boolean, again: boolean): Promise<boolean> {
    if (this.s) return false;
    this.s = {
      code, mode, side, open, again, phase: 'lobby', host: '', seq: 0, match: 0, ranked: true, players: [],
      turn: null, deadline: null, botAt: null, winner: null, fired: 0, startedAt: 0, leastMs: 0, emptyAt: Date.now() + UNUSED_MS - EMPTY_MS,
      moves: true, best: 1, champion: null, starter: null, lucky: null,
    };
    await this.save();
    return true;
  }

  /** Posti da offrire a chi cerca avversari: nessuno, se qui sono rimasti solo i posti di chi se n'è andato. */
  openSeats(): number {
    const s = this.s;
    if (s?.phase !== 'lobby') return 0;
    return !s.players.length || s.players.some((p) => !p.bot && p.goneAt === null) ? s.mode - s.players.length : 0;
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.s) this.fail(server, 'no-room', 4404);
    else this.trim(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Chi si collega senza entrare in stanza non può accumulare connessioni: restano solo le ultime arrivate. */
  private trim(latest: WebSocket): void {
    latest.serializeAttachment({ at: Date.now() });
    const idle = this.ctx
      .getWebSockets()
      .map((ws) => ({ ws, tag: ws.deserializeAttachment() as { id?: string; at?: number } | null }))
      .filter(({ tag }) => !tag?.id)
      .sort((a, b) => (a.tag?.at ?? 0) - (b.tag?.at ?? 0));
    for (const { ws } of idle.slice(0, -IDLE_MAX)) {
      try {
        ws.close(1013, 'idle');
      } catch {
        // Era già in chiusura.
      }
    }
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const s = this.s;
    if (!s) return this.fail(ws, 'no-room', 4404);
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return ws.close(1009, 'too big');
    if (this.flooding(ws)) return ws.close(1008, 'too fast');

    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return ws.close(1007, 'bad json');
    }
    if (!msg || typeof msg !== 'object') return ws.close(1007, 'bad message');

    if (msg.t === 'join') return this.join(ws, msg);
    const me = s.players.find((p) => p.id === this.idOf(ws));
    if (!me) return;

    switch (msg.t) {
      case 'fleet':
        return this.onFleet(ws, me, msg.ships, msg.ready === true);
      case 'fire':
        return this.onFire(ws, me, msg);
      case 'move':
        return this.onMove(ws, me, msg);
      case 'rules':
        return this.onRules(me, msg);
      case 'emote':
        if (!isEmote(msg.id) || !this.allow(`e${me.id}`, 900)) return;
        this.send({ t: 'emote', by: me.id, id: msg.id });
        await this.say(me, '', msg.id);
        return;
      case 'egg':
        if ((SHARED_EGGS as readonly string[]).includes(msg.id) && this.allow(`g${me.id}`, 6000)) {
          this.send({ t: 'egg', by: me.id, id: msg.id });
        }
        return;
      case 'chat':
        return this.onChat(me, msg.text);
      case 'mark':
        if (isEmote(msg.id) && this.allow(`m${me.id}`, 250)) return this.mark(me, msg.n, msg.id);
        return;
      case 'addBot':
        return this.onAddBot(me);
      case 'dropBot':
        if (s.phase === 'lobby' && me.id === s.host && s.players.some((p) => p.bot && p.id === msg.id)) {
          return this.drop(msg.id);
        }
        return;
      case 'rematch':
        if (s.phase !== 'over') return;
        me.again = true;
        this.maybeReset();
        return this.commit([]);
      case 'leave':
        await this.leave(me);
        ws.close(1000, 'bye');
        return;
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.onGone(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.onGone(ws);
  }

  // --- posti a sedere -------------------------------------------------------

  private async join(ws: WebSocket, msg: Extract<ClientMsg, { t: 'join' }>): Promise<void> {
    const s = this.s!;
    if (!uuid.test(String(msg.token)) || !uuid.test(String(msg.lid))) return ws.close(1008, 'bad token');

    const known = s.players.find((p) => !p.bot && p.token === msg.token);
    if (known) {
      for (const other of this.ctx.getWebSockets()) {
        if (other !== ws && this.idOf(other) === known.id) {
          other.serializeAttachment(null);
          this.fail(other, 'replaced', 4001);
        }
      }
      ws.serializeAttachment({ id: known.id });
      const wasGone = known.goneAt !== null;
      known.goneAt = null;
      s.emptyAt = null;
      // Mentre mancava, il porto può aver tolto la stanza dall'elenco.
      if (wasGone && s.phase === 'lobby') this.afterSeats();
      await this.commit(wasGone ? [{ t: 'back', id: known.id, nick: known.nick }] : []);
      return this.tell(ws, { t: 'chatlog', lines: this.chat });
    }

    if (s.phase !== 'lobby' || s.players.length >= s.mode) return this.fail(ws, 'full', 4403);

    const me = this.seat(decentNick(msg.nick), false);
    me.token = msg.token;
    me.lid = msg.lid;
    ws.serializeAttachment({ id: me.id });
    s.emptyAt = null;
    if (!s.players.some((p) => p.id === s.host)) s.host = me.id;
    this.afterSeats();
    await this.commit([{ t: 'join', id: me.id, nick: me.nick }]);
    this.tell(ws, { t: 'chatlog', lines: this.chat });
  }

  // --- chat -------------------------------------------------------------------

  private async onChat(me: Player, raw: unknown): Promise<void> {
    const text = cleanChat(raw);
    if (!text || !this.allow(`c${me.id}`, CHAT_GAP_MS)) return;
    const { n } = await this.say(me, text);
    // Un bot dice la sua: di solito a parole, altrimenti con una faccia sul messaggio.
    const bots = this.s!.players.filter((p) => p.bot);
    const bot = bots[Math.floor(Math.random() * bots.length)];
    if (!bot || !this.allow('chiacchiera', 3000)) return;
    const words = Math.random() < 0.7;
    setTimeout(() => {
      if (!this.s?.players.includes(bot)) return;
      void (words ? this.say(bot, botReply(text)) : this.mark(bot, n, botFace()));
    }, 1100 + Math.random() * 1200);
  }

  private async say(p: Player, text: string, emote?: string): Promise<ChatLine> {
    const line: ChatLine = { n: (this.chat.at(-1)?.n ?? 0) + 1, by: p.id, nick: p.nick, flag: p.flag, text, emote };
    this.chat = [...this.chat, line].slice(-CHAT_KEEP);
    this.send({ t: 'chat', line });
    await this.ctx.storage.put('chat', this.chat);
    return line;
  }

  /** La stessa faccia una seconda volta toglie la reazione, una diversa la sostituisce. */
  private async mark(p: Player, n: number, id: string): Promise<void> {
    const line = this.chat.find((l) => l.n === n);
    if (!line || line.emote) return;
    const had = line.marks?.find((m) => m.by === p.id);
    const others = (line.marks ?? []).filter((m) => m !== had);
    line.marks = had?.id === id ? others : [...others, { by: p.id, nick: p.nick, id }].slice(-MARKS_KEEP);
    this.send({ t: 'mark', n, marks: line.marks });
    await this.ctx.storage.put('chat', this.chat);
  }

  private seat(nick: string, bot: boolean): Player {
    const s = this.s!;
    let name = nick;
    for (let n = 2; s.players.some((p) => p.nick === name); n++) name = `${nick} ${n}`;
    const flag = [0, 1, 2].find((f) => s.players.every((p) => p.flag !== f))!;
    const p: Player = {
      id: `p${++s.seq}`, token: '', lid: '', nick: name, flag, bot, ready: bot, goneAt: null,
      ships: this.anyFleet(), idle: 0, hitStreak: 0, missStreak: 0, total: 0, wins: 0, again: bot, sets: 0, ...fresh(s.side),
    };
    s.players.push(p);
    this.newSeries();
    return p;
  }

  private anyFleet(): Ship[] {
    return randomFleet(undefined, undefined, this.s!.side);
  }

  /** Una stanza nata con una versione precedente può avere flotte incomplete: si rifanno prima di giocare. */
  private refit(): void {
    for (const p of this.s!.players) if (p.ships.length !== fleetOf(this.s!.side).length) p.ships = this.anyFleet();
  }

  private onAddBot(me: Player): Promise<void> {
    const s = this.s!;
    if (s.phase !== 'lobby' || me.id !== s.host || s.players.length >= s.mode) return Promise.resolve();
    const free = BOT_NICKS.filter((n) => s.players.every((p) => p.nick !== n));
    const bot = this.seat(free[Math.floor(Math.random() * free.length)], true);
    this.afterSeats();
    const ev: GameEvent[] = [{ t: 'join', id: bot.id, nick: bot.nick }];
    if (this.maybeStart()) ev.push({ t: 'start' });
    return this.commit(ev);
  }

  /** Aggiorna il conto alla rovescia del posizionamento e l'elenco delle stanze in attesa. */
  private afterSeats(): void {
    const s = this.s!;
    const full = s.players.length >= s.mode;
    if (s.phase === 'lobby') s.deadline = full ? (s.deadline ?? Date.now() + PLACE_MS) : null;
    if (s.open) {
      const free = s.phase === 'lobby' && s.players.length ? s.mode - s.players.length : 0;
      this.tellPort(s, free);
    }
  }

  /** Un avviso alla volta: se più persone escono insieme, l'ultimo conto dei posti deve arrivare per ultimo. */
  private tellPort({ code, mode, side }: State, free: number): void {
    this.news = this.news.then(() => this.env.PORT.getByName('porto').report(code, mode, side, free)).catch(() => {});
    this.ctx.waitUntil(this.news);
  }

  private async drop(id: string): Promise<void> {
    const s = this.s!;
    const p = s.players.find((q) => q.id === id);
    if (!p) return;
    s.players = s.players.filter((q) => q.id !== id);
    if (s.host === id) s.host = s.players.find((q) => !q.bot)?.id ?? '';
    if (!s.players.some((q) => !q.bot)) s.emptyAt = Date.now();
    if (s.phase === 'over') this.maybeReset();
    else this.newSeries();
    this.afterSeats();
    await this.commit([{ t: 'left', id, nick: p.nick }]);
  }

  private async leave(me: Player): Promise<void> {
    const s = this.s!;
    if (s.phase !== 'playing') return this.drop(me.id);
    // In partita il posto resta, ma le navi si arrendono.
    me.goneAt = Date.now();
    me.token = '';
    if (!me.out) return this.commit(this.desert(me));
    return this.commit([{ t: 'away', id: me.id, nick: me.nick }]);
  }

  /** Dopo un riavvio del server nessuno avvisa di chi non è più collegato: senza questo controllo resterebbe seduto per sempre. */
  private async recount(): Promise<void> {
    const here = new Set(this.ctx.getWebSockets().map((ws) => this.idOf(ws)));
    for (const p of this.s?.players ?? []) if (!p.bot && !here.has(p.id)) await this.gone(p);
  }

  private async onGone(ws: WebSocket): Promise<void> {
    const id = this.idOf(ws);
    ws.serializeAttachment(null);
    const me = this.s?.players.find((p) => p.id === id);
    if (me) await this.gone(me);
  }

  private async gone(me: Player): Promise<void> {
    const s = this.s!;
    if (me.goneAt !== null) return;
    me.goneAt = Date.now();
    if (s.players.every((p) => p.bot || p.goneAt !== null)) s.emptyAt = Date.now();
    if (s.phase === 'playing' && s.turn === me.id && s.deadline) {
      s.deadline = Math.min(s.deadline, Date.now() + AWAY_TURN_MS);
    }
    await this.commit([{ t: 'away', id: me.id, nick: me.nick }]);
  }

  // --- partita --------------------------------------------------------------

  private onFleet(ws: WebSocket, me: Player, raw: unknown, ready: boolean): Promise<void> {
    if (this.s!.phase !== 'lobby') return Promise.resolve();
    const ships = parseFleet(raw, this.s!.side);
    if (!ships) {
      this.tell(ws, { t: 'error', code: 'bad-fleet' });
      return Promise.resolve();
    }
    me.ships = ships;
    me.ready = ready;
    return this.commit(this.maybeStart() ? [{ t: 'start' }] : []);
  }

  private onRules(me: Player, msg: { moves: unknown; best: unknown }): Promise<void> {
    const s = this.s!;
    // Chi arriva da «Trova avversari» si aspetta le regole di tutti.
    if (s.phase !== 'lobby' || s.open || me.id !== s.host || typeof msg.moves !== 'boolean') return Promise.resolve();
    if (msg.best !== 1 && msg.best !== 3 && msg.best !== 5) return Promise.resolve();
    if (msg.moves === s.moves && msg.best === s.best) return Promise.resolve();
    if (msg.best !== s.best) this.newSeries();
    s.moves = msg.moves;
    s.best = msg.best;
    // Con regole diverse la flotta va confermata di nuovo.
    for (const p of s.players) p.ready = p.bot;
    return this.commit([{ t: 'rules' }]);
  }

  private newSeries(): void {
    const s = this.s!;
    s.champion = null;
    s.starter = null;
    for (const p of s.players) p.sets = 0;
  }

  private maybeStart(): boolean {
    const s = this.s!;
    if (s.phase !== 'lobby' || s.players.length < s.mode || !s.players.every((p) => p.ready)) return false;
    s.phase = 'playing';
    s.match++;
    s.fired = 0;
    s.startedAt = Date.now();
    s.leastMs = 0;
    s.winner = null;
    s.lucky = null;
    s.ranked = s.players.every((p) => !p.bot);
    for (const p of s.players) Object.assign(p, { idle: 0, hitStreak: 0, missStreak: 0, again: p.bot }, fresh(s.side));
    this.afterSeats();
    this.giveTurn(s.players.find((p) => p.id === s.starter) ?? s.players[Math.floor(Math.random() * s.players.length)], 2500);
    return true;
  }

  private giveTurn(p: Player, animMs: number): void {
    const s = this.s!;
    const now = Date.now();
    s.turn = p.id;
    s.deadline = now + animMs + (p.goneAt === null ? TURN_MS : AWAY_TURN_MS);
    s.botAt = p.bot ? now + animMs + 700 + Math.random() * 1100 : null;
  }

  private onFire(ws: WebSocket, me: Player, msg: { target: string; x: number; y: number }): Promise<void> {
    const s = this.s!;
    if (s.phase !== 'playing' || s.turn !== me.id) {
      this.tell(ws, { t: 'error', code: 'not-your-turn' });
      return Promise.resolve();
    }
    const target = s.players.find((p) => p.id === msg.target && p.id !== me.id && !p.out);
    if (!target || !Number.isInteger(msg.x) || !Number.isInteger(msg.y) || !inside(msg.x, msg.y)) {
      this.tell(ws, { t: 'error', code: 'bad-shot' });
      return Promise.resolve();
    }
    const ev = this.shoot(me, target, msg.x, msg.y, false);
    if (!ev) {
      this.tell(ws, { t: 'error', code: 'bad-shot' });
      return Promise.resolve();
    }
    me.idle = 0;
    return this.commit(ev);
  }

  private shoot(me: Player, target: Player, x: number, y: number, auto: boolean): GameEvent[] | null {
    const ev = this.strike(me, target, x, y, { auto });
    return ev && [ev, ...this.advance(me, ev.result !== 'miss', this.lasts(ev))];
  }

  private lasts(ev: Shot): number {
    return ANIM_MS[ev.result] + (ev.quack === undefined ? 0 : QUACK_MS);
  }

  // --- mosse speciali ---------------------------------------------------------

  private async onMove(ws: WebSocket, me: Player, msg: Choice): Promise<void> {
    const s = this.s!;
    if (s.phase !== 'playing' || s.turn !== me.id) return this.tell(ws, { t: 'error', code: 'not-your-turn' });
    const id = moveOf(me.ships);
    const ev = this.special(me, id, msg);
    if (!ev) return this.tell(ws, { t: 'error', code: 'bad-move' });
    me.idle = 0;
    // Della papera esca gli altri non devono accorgersi in nessun modo.
    return this.commit(ev, id === 'esca' ? me.id : undefined);
  }

  /** Gioca la mossa speciale. Null se non si può o se i dati non sono validi: in quel caso non si consuma. */
  private special(me: Player, id: MoveId, msg: Choice): GameEvent[] | null {
    const s = this.s!;
    if (!s.moves || me.used || !hasFlagship(me.ships, me.shots)) return null;
    const { x = NaN, y = NaN, vertical = false } = msg;
    const cell = Number.isInteger(x) && Number.isInteger(y) && inside(x, y) && me.shots[cellIndex(x, y)] !== OUT;
    const target = s.players.find((p) => p.id === msg.target && p !== me && !p.out);
    const done = (more: Partial<Extract<GameEvent, { t: 'move' }>> = {}): GameEvent => {
      me.used = true;
      // Il tempo dell'animazione non si toglie a chi deve ancora sparare.
      if (s.deadline !== null) s.deadline += MOVE_MS[id];
      return { t: 'move', by: me.id, id, ...more };
    };

    switch (id) {
      case 'sonar': {
        if (!target || !cell) return null;
        const [cx, cy] = sonarCenter(x, y, s.side);
        const area = sonarCells(cx, cy, s.side);
        // La papera esca inganna anche il sonar.
        const duck = target.decoy !== null && target.shots[target.decoy] !== 'q' && area.includes(target.decoy) ? 1 : 0;
        const ships = duck + afloat(target.ships, target.shots).filter((q) => shipCells(q).some((c) => area.includes(c))).length;
        me.echo = { target: target.id, x: cx, y: cy, ships };
        return [done({ target: target.id, x: cx, y: cy, ships })];
      }
      case 'raggio':
        if (!target || target.held) return null;
        target.held = 'raggio';
        return [done({ target: target.id })];
      case 'esca':
        if (!cell || !decoyFits(me.ships, me.shots, x, y)) return null;
        me.decoy = cellIndex(x, y);
        return [done({ x, y })];
      case 'marea': {
        const old = me.ships.find((q) => q.kind === msg.kind);
        if (!old || !cell || typeof vertical !== 'boolean') return null;
        const moved: Ship = { ...old, x, y, vertical };
        if (!tideFits(moved, me.ships, me.shots)) return null;
        me.ships = me.ships.map((q) => (q === old ? moved : q));
        const under = shipCells(moved);
        const marks = [...me.shots].flatMap((c, i) => (c === 'o' ? [{ i, first: under.includes(i) ? 1 : Math.random() }] : []));
        const washed = new Set(marks.sort((a, b) => b.first - a.first).slice(0, tideWash(s.side)).map((m) => m.i));
        me.shots = [...me.shots].map((c, i) => (washed.has(i) ? '.' : c)).join('');
        return [done()];
      }
      case 'catena': {
        if (!target || !cell || typeof vertical !== 'boolean') return null;
        const free = chainCells(x, y, vertical, s.side).filter((c) => target.shots[c] === '.');
        if (!free.length) return null;
        const ev: GameEvent[] = [done({ target: target.id, x, y, vertical })];
        let ms = MOVE_MS.catena;
        let hit = false;
        for (const c of free) {
          const shot = target.out ? null : this.strike(me, target, c % SIZE, Math.floor(c / SIZE), { chain: true, style: 'pirati' });
          if (!shot) break;
          ev.push(shot);
          hit ||= shot.result !== 'miss';
          ms += this.lasts(shot) / (shot.result === 'sunk' ? 1 : 2);
        }
        return [...ev, ...this.advance(me, hit, ms)];
      }
      case 'abbuffata': {
        if (!target || !cell || target.shots[cellIndex(x, y)] !== '.') return null;
        const move = done({ target: target.id });
        const shot = this.strike(me, target, x, y, { style: 'buffet' })!;
        const hit = shot.result !== 'miss';
        if (hit) me.spare = FEAST;
        return [move, shot, ...this.advance(me, hit, MOVE_MS.abbuffata + this.lasts(shot))];
      }
    }
  }

  /** Tiene il centro più improbabile, da raccontare a fine partita. Vale solo se non c'erano indizi. */
  private luck(me: Player, target: Player, x: number, y: number, before: string, ship: Ship): void {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy) && before[cellIndex(x + dx, y + dy)] === 'x');
    const heard = me.echo?.target === target.id && sonarCells(me.echo.x, me.echo.y, this.s!.side).includes(cellIndex(x, y));
    if (near || heard) return;
    const small = sizeOf(ship.kind) === 1;
    const wanted = target.ships.filter((q) => !small || sizeOf(q.kind) === 1).flatMap(shipCells).filter((c) => before[c] === '.').length;
    const odds = Math.round([...before].filter((c) => c === '.').length / wanted);
    const s = this.s!;
    if (odds > (s.lucky?.odds ?? 0)) s.lucky = { by: me.nick, to: target.nick, x, y, kind: ship.kind, style: ship.style, odds };
  }

  /** Un colpo in una casella: aggiorna mappa, statistiche e punti, ma non il turno. */
  private strike(me: Player, target: Player, x: number, y: number, o: { auto?: boolean; chain?: boolean; style?: StyleId }): Shot | null {
    const s = this.s!;
    const before = target.shots;
    const at = cellIndex(x, y);
    const decoy = target.decoy === at && before[at] === '.';
    const res = decoy
      ? { shots: before.slice(0, at) + 'x' + before.slice(at + 1), result: 'hit' as const, ship: undefined }
      : resolveShot(target.ships, before, x, y);
    if (!res) return null;
    target.shots = res.shots;
    const struck = decoy ? undefined : target.ships.find((q) => shipCells(q).includes(at));
    if (struck) this.luck(me, target, x, y, before, struck);

    const hit = res.result !== 'miss';
    s.fired++;
    me.stats.fired++;
    me.hitStreak = hit ? me.hitStreak + 1 : 0;
    me.missStreak = hit ? 0 : me.missStreak + 1;
    if (hit) {
      me.stats.hits++;
      me.points += POINTS.hit;
    }
    if (res.ship) {
      me.stats.sunk++;
      me.points += POINTS.sunk;
    }

    const guns = afloat(me.ships, me.shots);
    const gun = guns[Math.floor(Math.random() * guns.length)];
    const out = afloat(target.ships, target.shots).length === 0;
    const caught = unmask(target.shots, target.decoy);
    if (caught) target.shots = caught;
    // Chi ha dato la caccia a una papera ride così tanto che salta il prossimo turno.
    if (caught && !out) me.held = 'esca';
    if (out) this.eliminate(target);
    return {
      t: 'shot', by: me.id, target: target.id, x, y, result: res.result,
      from: o.style ? flagship(me.ships).kind : gun.kind, style: o.style ?? gun.style, hitStreak: me.hitStreak, missStreak: me.missStreak,
      ...(res.ship && { kind: res.ship.kind }),
      ...(o.auto && { auto: true }),
      ...(o.chain && { chain: true }),
      ...(decoy && { decoy }),
      ...(caught && { quack: target.decoy! }),
      ...(out && { out }),
      ...(s.fired === 1 && { first: true }),
    };
  }

  private eliminate(p: Player): void {
    p.out = true;
    p.held = null;
    p.place = this.s!.players.filter((q) => !q.out).length + 1;
  }

  private desert(p: Player): GameEvent[] {
    const s = this.s!;
    this.eliminate(p);
    const ev: GameEvent = { t: 'desert', id: p.id, nick: p.nick };
    const alive = s.players.filter((q) => !q.out);
    if (alive.length > 1 && s.turn !== p.id) return [ev];
    return [ev, ...this.advance(p, false, 1500)];
  }

  /** Chiude la partita se resta un solo giocatore, altrimenti assegna il turno successivo. */
  private advance(from: Player, hit: boolean, animMs: number): GameEvent[] {
    const s = this.s!;
    const alive = s.players.filter((p) => !p.out);
    // L'ultimo tiro chiude la partita subito: la sua animazione non conta.
    if (alive.length === 1) return this.finish(alive[0]);
    s.leastMs += animMs * LEAST;
    const free = hit && s.again;
    if (!from.out && (free || from.spare > 0)) {
      if (!free) from.spare--;
      this.giveTurn(from, animMs);
      return [];
    }
    from.spare = 0;
    const ev: GameEvent[] = [];
    const start = s.players.indexOf(from);
    // Due giri: se tutti devono saltare un turno, al secondo passaggio qualcuno gioca.
    for (let i = 1; i <= s.players.length * 2; i++) {
      const next = s.players[(start + i) % s.players.length];
      if (next.out) continue;
      if (next.held) {
        ev.push({ t: 'skip', id: next.id, nick: next.nick, why: next.held });
        next.held = null;
        animMs += SKIP_MS;
        continue;
      }
      this.giveTurn(next, animMs);
      break;
    }
    return ev;
  }

  private finish(winner: Player): GameEvent[] {
    const s = this.s!;
    s.phase = 'over';
    s.turn = null;
    s.deadline = null;
    s.botAt = null;
    s.winner = winner.id;
    winner.place = 1;
    // Senza un minimo di battaglia il premio di vittoria non si assegna.
    const fought = s.fired >= (s.side === SMALL ? 4 : 10);
    if (fought) {
      winner.points += s.mode === 2 ? POINTS.win2 : POINTS.win3;
      const second = s.players.find((p) => p.place === 2);
      if (s.mode === 3 && second && second.goneAt === null) second.points += POINTS.second3;
    }
    winner.wins++;
    winner.sets++;
    if (winner.sets >= winsNeeded(s.best)) s.champion = winner.id;
    s.starter = s.players.reduce((a, b) => (b.place > a.place ? b : a)).id;
    for (const p of s.players) p.total += p.points;
    // Chi gioca contro sé stesso con un programma non deve riempire la classifica.
    const lived = Date.now() - s.startedAt >= s.leastMs;
    if (s.ranked && fought && lived) {
      const entries = s.players
        .filter((p) => p.points > 0)
        .map((p) => ({ lid: p.lid, nick: p.nick, points: p.points, won: p === winner }));
      this.ctx.waitUntil(this.env.SCORES.getByName('classifica').add(entries));
    }
    return [{ t: 'over', winner: winner.id }];
  }

  /** Torna al posizionamento quando tutti i presenti vogliono la rivincita. */
  private maybeReset(): void {
    const s = this.s!;
    const here = s.players.filter((p) => !p.bot && p.goneAt === null);
    if (s.phase !== 'over' || !here.length || !here.every((p) => p.again)) return;
    s.players = s.players.filter((p) => p.bot || p.goneAt === null);
    s.phase = 'lobby';
    s.winner = null;
    s.deadline = null;
    s.lucky = null;
    if (!s.players.some((p) => p.id === s.host)) s.host = here[0].id;
    if (s.champion || s.players.length < s.mode) this.newSeries();
    for (const p of s.players) Object.assign(p, { ready: p.bot, again: p.bot, ships: p.bot ? this.anyFleet() : p.ships }, fresh(s.side));
    this.refit();
    this.afterSeats();
  }

  // --- tempo ----------------------------------------------------------------

  async alarm(): Promise<void> {
    // La sveglia appena suonata non c'è più: la prossima va sempre fissata.
    this.wakeAt = null;
    const s = this.s;
    if (!s) return;
    // Una connessione può cadere senza avviso: chi non c'è più libera il posto, e la stanza vuota si cancella.
    await this.recount();
    const now = Date.now();
    const ev: GameEvent[] = [];

    if (s.emptyAt !== null && now >= s.emptyAt + EMPTY_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(1001, 'closed');
      if (s.open) this.tellPort(s, 0);
      await this.news;
      this.s = null;
      this.chat = [];
      this.wakeAt = null;
      await this.ctx.storage.deleteAll();
      return;
    }

    if (s.phase !== 'playing') {
      const ghosts = s.players.filter((p) => !p.bot && p.goneAt !== null && now >= p.goneAt + SEAT_GRACE_MS);
      for (const g of ghosts) {
        s.players = s.players.filter((p) => p !== g);
        ev.push({ t: 'left', id: g.id, nick: g.nick });
      }
      if (ghosts.length) {
        if (s.phase === 'lobby') this.newSeries();
        if (!s.players.some((p) => p.id === s.host)) s.host = s.players.find((p) => !p.bot)?.id ?? '';
        this.maybeReset();
        this.afterSeats();
      }
      if (s.phase === 'lobby' && s.deadline !== null && now >= s.deadline) {
        for (const p of s.players) p.ready = true;
        if (this.maybeStart()) ev.push({ t: 'start' });
      }
    } else if (s.botAt !== null && now >= s.botAt) {
      ev.push(...this.playBot(s.players.find((p) => p.id === s.turn)!));
    } else if (s.deadline !== null && now >= s.deadline) {
      const p = s.players.find((q) => q.id === s.turn)!;
      p.idle++;
      if (p.idle >= (p.goneAt === null ? 3 : 2)) ev.push(...this.desert(p));
      else ev.push(...this.playFor(p, true));
    }
    // La sveglia può suonare prima della scadenza: non è successo niente, va solo fissata di nuovo.
    if (!ev.length) return this.wake();
    await this.commit(ev);
  }

  private playBot(p: Player): GameEvent[] {
    const s = this.s!;
    const see = (q: Player) => ({ id: q.id, ships: q.ships, shots: q.shots, held: q.held });
    if (s.moves && !p.used && hasFlagship(p.ships, p.shots)) {
      const id = moveOf(p.ships);
      const choice = botMove(id, { ...see(p), fired: p.stats.fired, echo: p.echo }, s.players.filter((q) => q !== p && !q.out).map(see));
      const ev = choice && this.special(p, id, choice);
      // La papera esca si mette in silenzio; dopo le altre mosse che non sparano il bot aspetta la fine dell'animazione.
      if (ev && id !== 'esca') {
        if (id !== 'catena' && id !== 'abbuffata') s.botAt = Date.now() + MOVE_MS[id] + 900 + Math.random() * 900;
        return ev;
      }
    }
    return this.playFor(p, false);
  }

  /** Tiro del bot, oppure tiro a caso per chi ha lasciato scadere il tempo. */
  private playFor(p: Player, auto: boolean): GameEvent[] {
    const foes = this.s!.players.filter((q) => q !== p && !q.out);
    const wounded = foes.filter((q) => q.shots.includes('x'));
    const from = !auto && wounded.length ? wounded : foes;
    const foe = from[Math.floor(Math.random() * from.length)];
    let at: number;
    if (auto) {
      const free = [...foe.shots].flatMap((c, i) => (c === '.' ? [i] : []));
      at = free[Math.floor(Math.random() * free.length)];
    } else {
      at = aimAt(foe, p.echo);
    }
    return this.shoot(p, foe, at % SIZE, Math.floor(at / SIZE), auto) ?? [];
  }

  // --- stato e messaggi -----------------------------------------------------

  /** Salva e manda lo stato a tutti, oppure a una persona sola. */
  private async commit(ev: GameEvent[], only?: string): Promise<void> {
    await this.save();
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.idOf(ws);
      if (id && (!only || id === only)) this.tell(ws, { t: 'sync', room: this.view(id), ev: ev.map((e) => this.cut(e, id)) });
    }
  }

  /** Toglie da un evento quello che chi lo riceve non deve sapere. */
  private cut(e: GameEvent, id: string): GameEvent {
    if (e.t === 'move' && e.by !== id && e.ships !== undefined) return { ...e, ships: undefined };
    if (e.t === 'shot' && e.target !== id && e.decoy) return { ...e, decoy: undefined };
    return e;
  }

  private async save(): Promise<void> {
    await this.ctx.storage.put('room', this.s!);
    await this.wake();
  }

  /**
   * Fissa la sveglia per la prossima scadenza. Se ce n'è già una che suona prima, resta quella: ogni tiro allunga il turno,
   * e spostarla ogni volta costerebbe una riga scritta per tiro. Quando suona, `alarm` fissa quella giusta.
   */
  private async wake(): Promise<void> {
    const s = this.s!;
    const now = Date.now();
    // Senza altre scadenze resta un controllo ogni tanto: una stanza che nessuno sveglia più non rimane salvata per sempre.
    const times = [now + CHECK_MS];
    if (s.emptyAt !== null) times.push(s.emptyAt + EMPTY_MS);
    if (s.phase === 'playing') times.push(s.deadline ?? Infinity, s.botAt ?? Infinity);
    else {
      if (s.deadline !== null) times.push(s.deadline);
      for (const p of s.players) if (!p.bot && p.goneAt !== null) times.push(p.goneAt + SEAT_GRACE_MS);
    }
    const at = Math.max(Math.min(...times), now + 20);
    if (this.wakeAt !== null && this.wakeAt <= at) return;
    this.wakeAt = at;
    await this.ctx.storage.setAlarm(at);
  }

  /** La stanza vista da un giocatore: le navi avversarie a galla non escono mai dal server. */
  private view(you: string): RoomView {
    const s = this.s!;
    const over = s.phase === 'over';
    const players = s.players.map((p): PlayerView => {
      const id = s.moves ? moveOf(p.ships) : null;
      // Chi ha messo in acqua una papera non lo dice a nessuno, finché qualcuno non la scopre.
      const known = p.used && (id !== 'esca' || p.shots.includes('q'));
      const own = p.id === you || over;
      return {
        id: p.id, nick: p.nick, flag: p.flag, bot: p.bot, connected: p.bot || p.goneAt === null,
        ready: s.phase === 'over' ? p.again : p.ready,
        out: p.out, shots: p.shots, afloat: afloat(p.ships, p.shots).map((q): Kind => q.kind),
        ships: p.id === you || s.phase === 'over' ? p.ships : p.ships.filter((q) => isSunk(q, p.shots)),
        stats: p.stats, points: p.points, total: p.total, wins: p.wins, place: p.place, sets: p.sets,
        move: own || known ? id : null, moved: own ? p.used : known, held: p.held, decoy: own ? p.decoy : null,
      };
    });
    return {
      code: s.code, mode: s.mode, side: s.side, open: s.open, again: s.again, phase: s.phase, you, host: s.host, players,
      turn: s.turn, msLeft: s.deadline === null ? 0 : Math.max(0, s.deadline - Date.now()),
      winner: s.winner, match: s.match, ranked: s.ranked && s.players.every((p) => !p.bot),
      moves: s.moves, best: s.best, champion: s.champion, spare: s.players.find((p) => p.id === s.turn)?.spare ?? 0,
      echo: s.players.find((p) => p.id === you)?.echo ?? null, lucky: over ? s.lucky : null,
    };
  }

  private idOf(ws: WebSocket): string | null {
    return (ws.deserializeAttachment() as { id: string } | null)?.id ?? null;
  }

  /** Vero se una connessione supera i 100 messaggi in 10 secondi. */
  private flooding(ws: WebSocket): boolean {
    const now = Date.now();
    const seen = this.traffic.get(ws);
    if (!seen || now - seen.from > 10_000) {
      this.traffic.set(ws, { from: now, n: 1 });
      return false;
    }
    return ++seen.n > 100;
  }

  private allow(key: string, gapMs: number): boolean {
    const now = Date.now();
    if (now - (this.pace.get(key) ?? 0) < gapMs) return false;
    this.pace.set(key, now);
    return true;
  }

  private send(msg: ServerMsg): void {
    for (const ws of this.ctx.getWebSockets()) if (this.idOf(ws)) this.tell(ws, msg);
  }

  private tell(ws: WebSocket, msg: ServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // La connessione si è chiusa nel frattempo: se ne occupa webSocketClose.
    }
  }

  private fail(ws: WebSocket, code: ErrorCode, close: number): void {
    this.tell(ws, { t: 'error', code });
    ws.close(close, code);
  }
}
