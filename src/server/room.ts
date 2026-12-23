import { DurableObject } from 'cloudflare:workers';
import type {
  ChatLine, ClientMsg, ErrorCode, GameEvent, Kind, Mode, Phase, PlayerView, RoomView, ServerMsg, Ship, Stats,
} from '../shared/types';
import {
  CELLS, CHAT_GAP_MS, PLACE_MS, POINTS, SHARED_EGGS, SIZE, TURN_MS,
  FLEET, afloat, botAim, cleanChat, cleanNick, inside, isEmote, isSunk, parseFleet, randomFleet, resolveShot,
} from '../shared/rules';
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
}

interface State {
  code: string;
  mode: Mode;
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
  emptyAt: number | null;
}

/** Tempo lasciato ai client per mostrare il volo del proiettile prima che scatti il conto del turno. */
const ANIM_MS = { miss: 3200, hit: 3600, sunk: 6000 } as const;
const SEAT_GRACE_MS = 25_000;
const EMPTY_MS = 3 * 60_000;
const UNUSED_MS = 10 * 60_000;
const AWAY_TURN_MS = 12_000;
const MAX_MSG = 4096;
const CHAT_KEEP = 60;
/** Chi esce e rientra conta come una persona nuova: le reazioni su un messaggio vanno limitate. */
const MARKS_KEEP = 12;
const BOT_NICKS = ['Capitan Bullone', 'Nostromo Nando', 'Contessa Cozza', 'Mozzo Molla', 'Zia Triglia', 'Ammiraglio Alga'];

const uuid = /^[0-9a-f-]{36}$/;
const emptyShots = '.'.repeat(CELLS);

export class Room extends DurableObject<Env> {
  private s: State | null = null;
  /** Gli ultimi messaggi della stanza: spariscono insieme alla stanza. */
  private chat: ChatLine[] = [];
  /** Contatori anti-raffica: basta tenerli in memoria. */
  private pace = new Map<string, number>();
  private news: Promise<unknown> = Promise.resolve();
  private traffic = new WeakMap<WebSocket, { from: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get<State>('room')) ?? null;
      if (this.s?.phase === 'lobby') this.refit();
      // I messaggi salvati dalla versione precedente non hanno il numero.
      this.chat = ((await ctx.storage.get<ChatLine[]>('chat')) ?? []).map((l, i) => ({ ...l, n: l.n ?? i + 1 }));
      await this.recount();
    });
  }

  /** Prepara una stanza nuova. Restituisce false se il codice è già in uso. */
  async init(code: string, mode: Mode, open: boolean, again: boolean): Promise<boolean> {
    if (this.s) return false;
    this.s = {
      code, mode, open, again, phase: 'lobby', host: '', seq: 0, match: 0, ranked: true, players: [],
      turn: null, deadline: null, botAt: null, winner: null, fired: 0, emptyAt: Date.now() + UNUSED_MS - EMPTY_MS,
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
    return new Response(null, { status: 101, webSocket: client });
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

    const me = this.seat(cleanNick(msg.nick), false);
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
      ships: randomFleet(), shots: emptyShots, out: false, place: 0, idle: 0, hitStreak: 0, missStreak: 0,
      stats: { fired: 0, hits: 0, sunk: 0 }, points: 0, total: 0, wins: 0, again: bot,
    };
    s.players.push(p);
    return p;
  }

  /** Una stanza nata con una versione precedente può avere flotte incomplete: si rifanno prima di giocare. */
  private refit(): void {
    for (const p of this.s!.players) if (p.ships.length !== FLEET.length) p.ships = randomFleet();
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
  private tellPort({ code, mode }: State, free: number): void {
    this.news = this.news.then(() => this.env.PORT.getByName('porto').report(code, mode, free)).catch(() => {});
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
    const ships = parseFleet(raw);
    if (!ships) {
      this.tell(ws, { t: 'error', code: 'bad-fleet' });
      return Promise.resolve();
    }
    me.ships = ships;
    me.ready = ready;
    return this.commit(this.maybeStart() ? [{ t: 'start' }] : []);
  }

  private maybeStart(): boolean {
    const s = this.s!;
    if (s.phase !== 'lobby' || s.players.length < s.mode || !s.players.every((p) => p.ready)) return false;
    s.phase = 'playing';
    s.match++;
    s.fired = 0;
    s.winner = null;
    s.ranked = s.players.every((p) => !p.bot);
    for (const p of s.players) {
      Object.assign(p, {
        shots: emptyShots, out: false, place: 0, idle: 0, hitStreak: 0, missStreak: 0,
        stats: { fired: 0, hits: 0, sunk: 0 }, points: 0, again: p.bot,
      });
    }
    this.afterSeats();
    this.giveTurn(s.players[Math.floor(Math.random() * s.players.length)], 2500);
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
    const s = this.s!;
    const res = resolveShot(target.ships, target.shots, x, y);
    if (!res) return null;
    target.shots = res.shots;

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
    const ev: GameEvent = {
      t: 'shot', by: me.id, target: target.id, x, y, result: res.result,
      from: gun.kind, style: gun.style, hitStreak: me.hitStreak, missStreak: me.missStreak,
      ...(res.ship && { kind: res.ship.kind }),
      ...(auto && { auto }),
      ...(out && { out }),
      ...(s.fired === 1 && { first: true }),
    };
    if (out) this.eliminate(target);
    return [ev, ...this.advance(me, hit, ANIM_MS[res.result])];
  }

  private eliminate(p: Player): void {
    p.out = true;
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
    if (alive.length === 1) return this.finish(alive[0]);
    if (hit && s.again && !from.out) {
      this.giveTurn(from, animMs);
      return [];
    }
    const start = s.players.indexOf(from);
    for (let i = 1; i <= s.players.length; i++) {
      const next = s.players[(start + i) % s.players.length];
      if (!next.out) {
        this.giveTurn(next, animMs);
        break;
      }
    }
    return [];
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
    const fought = s.fired >= 10;
    if (fought) {
      winner.points += s.mode === 2 ? POINTS.win2 : POINTS.win3;
      const second = s.players.find((p) => p.place === 2);
      if (s.mode === 3 && second && second.goneAt === null) second.points += POINTS.second3;
    }
    winner.wins++;
    for (const p of s.players) p.total += p.points;
    if (s.ranked && fought) {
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
    if (!s.players.some((p) => p.id === s.host)) s.host = here[0].id;
    for (const p of s.players) {
      Object.assign(p, {
        ready: p.bot, shots: emptyShots, out: false, place: 0, points: 0, again: p.bot,
        stats: { fired: 0, hits: 0, sunk: 0 },
        ships: p.bot ? randomFleet() : p.ships,
      });
    }
    this.refit();
    this.afterSeats();
  }

  // --- tempo ----------------------------------------------------------------

  async alarm(): Promise<void> {
    const s = this.s;
    if (!s) return;
    const now = Date.now();
    const ev: GameEvent[] = [];

    if (s.emptyAt !== null && now >= s.emptyAt + EMPTY_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(1001, 'closed');
      if (s.open) this.tellPort(s, 0);
      await this.news;
      this.s = null;
      this.chat = [];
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
        if (!s.players.some((p) => p.id === s.host)) s.host = s.players.find((p) => !p.bot)?.id ?? '';
        this.maybeReset();
        this.afterSeats();
      }
      if (s.phase === 'lobby' && s.deadline !== null && now >= s.deadline) {
        for (const p of s.players) p.ready = true;
        if (this.maybeStart()) ev.push({ t: 'start' });
      }
    } else if (s.botAt !== null && now >= s.botAt) {
      ev.push(...this.playFor(s.players.find((p) => p.id === s.turn)!, false));
    } else if (s.deadline !== null && now >= s.deadline) {
      const p = s.players.find((q) => q.id === s.turn)!;
      p.idle++;
      if (p.idle >= (p.goneAt === null ? 3 : 2)) ev.push(...this.desert(p));
      else ev.push(...this.playFor(p, true));
    }
    await this.commit(ev);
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
      at = botAim(foe.shots, afloat(foe.ships, foe.shots).map((q) => q.kind));
    }
    return this.shoot(p, foe, at % SIZE, Math.floor(at / SIZE), auto) ?? [];
  }

  // --- stato e messaggi -----------------------------------------------------

  private async commit(ev: GameEvent[]): Promise<void> {
    await this.save();
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.idOf(ws);
      if (id) this.tell(ws, { t: 'sync', room: this.view(id), ev });
    }
  }

  private async save(): Promise<void> {
    const s = this.s!;
    await this.ctx.storage.put('room', s);
    const times: number[] = [];
    if (s.emptyAt !== null) times.push(s.emptyAt + EMPTY_MS);
    if (s.phase === 'playing') times.push(Math.min(s.deadline ?? Infinity, s.botAt ?? Infinity));
    else {
      if (s.deadline !== null) times.push(s.deadline);
      for (const p of s.players) if (!p.bot && p.goneAt !== null) times.push(p.goneAt + SEAT_GRACE_MS);
    }
    const next = Math.min(...times);
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 20));
    else await this.ctx.storage.deleteAlarm();
  }

  /** La stanza vista da un giocatore: le navi avversarie a galla non escono mai dal server. */
  private view(you: string): RoomView {
    const s = this.s!;
    const players = s.players.map((p): PlayerView => ({
      id: p.id, nick: p.nick, flag: p.flag, bot: p.bot, connected: p.bot || p.goneAt === null,
      ready: s.phase === 'over' ? p.again : p.ready,
      out: p.out, shots: p.shots, afloat: afloat(p.ships, p.shots).map((q): Kind => q.kind),
      ships: p.id === you || s.phase === 'over' ? p.ships : p.ships.filter((q) => isSunk(q, p.shots)),
      stats: p.stats, points: p.points, total: p.total, wins: p.wins, place: p.place,
    }));
    return {
      code: s.code, mode: s.mode, open: s.open, again: s.again, phase: s.phase, you, host: s.host, players,
      turn: s.turn, msLeft: s.deadline === null ? 0 : Math.max(0, s.deadline - Date.now()),
      winner: s.winner, match: s.match, ranked: s.ranked && s.players.every((p) => !p.bot),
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
