import '@fontsource/shrikhand/latin-400.css';
import '@fontsource/shrikhand/latin-ext-400.css';
import '@fontsource-variable/gabarito/index.css';
import './style.css';
import type { Best, ErrorCode, GameEvent, Kind, MoveId, PlayerView, RoomView, ScoreRow, ServerMsg, Ship, Side, StyleId } from '../shared/types';
import { FLEET, SIZE, STYLES, TURN_MS, cellIndex, cellName, fleetOf, parseFleet } from '../shared/rules';
import { rude } from '../shared/names';
import { MOVE_OF, chainCells, decoyFits, flagship, sonarCells, winsNeeded } from '../shared/moves';
import { sound } from './audio';
import { Chat, faceButtons } from './chat';
import { $, h, svg } from './dom';
import { EGGS, discover, found, listen, season, wordEgg } from './eggs';
import { flagSvg } from './flags';
import { MOVES, chainText, goText, howText, quackText, shoutOf, skipText, tell, whatOf } from './moves';
import { Notice } from './notice';
import { PHOTO_SIZE, describe, makePostcard } from './postcard';
import { Crowded, Net, askRoom, type Link } from './net';
import { BOTTLE_NOTES, EMOTE_FACES, NICKS, SHIP_NAMES, STYLE_NAMES, line } from './texts';
import { Ambient } from './three/ambient';
import { Stage, type StageEvents } from './three/stage';
import { makeThumbs } from './three/thumbs';

type Shot = Extract<GameEvent, { t: 'shot' }>;
type Move = Extract<GameEvent, { t: 'move' }>;
type Screen = 'boot' | 'home' | 'lobby' | 'playing' | 'over';

const any = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
const wide = matchMedia('(min-width: 761px)');
/** Con il mouse il clic spara; con il dito il primo tocco mira e poi si conferma. */
const mouse = matchMedia('(hover: hover) and (pointer: fine)');
const CROSS = '<svg class="cross" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 1v7M12 16v7M1 12h7M16 12h7"/></svg>';

class Game {
  private stage!: Stage;
  private readonly net = new Net(() => this.nick, (m) => this.receive(m), (l) => this.link(l));
  private room: RoomView | null = null;
  private screen: Screen = 'boot';
  private readonly queue: { msg: Extract<ServerMsg, { t: 'sync' }>; at: number }[] = [];
  private busy = false;
  private fleet: Ship[] = [];
  private picked: Kind = 'ammiraglia';
  private styles: Record<Kind, StyleId>;
  private target = '';
  private aim: [number, number] | null = null;
  private fired = false;
  private deadline = 0;
  /** Mossa speciale scelta e non ancora confermata. */
  private arming: MoveId | null = null;
  /** Palla incatenata in verticale. */
  private upright = false;
  /** Nave che l'acqua alta sposterà. */
  private moving: Ship | null = null;
  private readonly notice = new Notice();
  /** L'ultima partita finita, per la cartolina: chi esce dopo ci resta. */
  private ended: RoomView | null = null;
  private card: File | null = null;
  private lastTurn = '';
  private hurryTimer = 0;
  private wantBots = 0;
  /** Tentativi rimasti se la stanza trovata si riempie prima di entrare. Vale solo per «Trova avversari». */
  private retries = 0;
  private chat!: Chat;
  private readonly plates: HTMLButtonElement[] = [];
  private readonly thumbs = new Map<string, string>();
  private readonly flags = [0, 1, 2].map(flagSvg);

  constructor() {
    this.styles = this.loadStyles();
  }

  async start(): Promise<void> {
    await Promise.all([document.fonts.load('80px Shrikhand'), document.fonts.load('800 60px "Gabarito Variable"')]).catch(() => {});
    try {
      this.stage = new Stage($<HTMLCanvasElement>('sea'), this.stageEvents());
    } catch (e) {
      console.error(e);
      document.body.dataset.screen = 'home';
      this.toast('Questo browser non riesce a mostrare il 3D. Attiva l’accelerazione grafica o prova con un altro browser.');
      return;
    }
    if (season() === 'natale') this.stage.setSanta(true);
    this.bind();
    this.renderTools();
    void this.loadToday();

    const invite = new URLSearchParams(location.search).get('stanza')?.toUpperCase() ?? '';
    if (invite && sessionStorage.getItem('stanza') === invite) this.enter(invite);
    else this.port(invite);

    if (this.stage.santa) this.egg('natale');
    void makeThumbs((key, url) => {
      this.thumbs.set(key, url);
      for (const img of document.querySelectorAll<HTMLImageElement>(`img[data-thumb="${key}"]`)) img.src = url;
    });
    new ResizeObserver(() => this.pads()).observe($('dock').firstElementChild!);
    addEventListener('resize', () => {
      this.pads();
      if (this.screen === 'playing' && this.room) this.renderCards();
    });
    const tick = () => {
      this.fuse();
      this.placePlates();
      requestAnimationFrame(tick);
    };
    tick();
    (window as unknown as { ammiraglio: unknown }).ammiraglio = {
      aiuto: () => `Prova ammiraglio.festa(), oppure ammiraglio.ospite('balena'). Ospiti: ${Ambient.GUESTS.join(', ')}.`,
      ospite: (name: string) => (this.stage.ambient.guest(name), 'Eccolo che arriva.'),
      festa: () => (this.stage.finale(true), 'Si festeggia!'),
    };
    console.log('%c   __/___\n _/______\\___\n \\  o  o  o  /\n~~~~~~~~~~~~~~~~\nCurioso, eh? Scrivi ammiraglio.aiuto()', 'color:#0f86a8;font-size:14px;font-weight:bold');
  }

  // --- piccole cose --------------------------------------------------------------

  private get nick(): string {
    return $<HTMLInputElement>('nick').value.trim() || $<HTMLInputElement>('nick').placeholder;
  }
  private get me(): PlayerView | undefined {
    return this.room?.players.find((p) => p.id === this.room!.you);
  }
  private player(id: string): PlayerView | undefined {
    return this.room?.players.find((p) => p.id === id);
  }
  /** I giocatori nell'ordine in cui sono disposti i mari: prima chi gioca qui, poi gli altri. */
  private get seats(): PlayerView[] {
    const all = this.room?.players ?? [];
    const me = all.findIndex((p) => p.id === this.room!.you);
    return all.map((_, i) => all[(me + i) % all.length]);
  }
  private get side(): Side {
    return this.room?.side ?? SIZE;
  }
  private get foes(): PlayerView[] {
    return this.seats.filter((p) => p.id !== this.room!.you && !p.out);
  }
  /** In tre, finché gli avversari sono due, a ogni tiro si sceglie chi colpire. */
  private get choosing(): boolean {
    return this.myTurn && this.foes.length > 1;
  }
  private get myTurn(): boolean {
    return !!this.room && this.room.phase === 'playing' && this.room.turn === this.room.you;
  }
  /** La mossa speciale c'è ancora: non è stata usata e la nave che la porta è a galla. */
  private get canMove(): boolean {
    const me = this.me;
    return !!me?.move && !me.moved && me.afloat.includes(flagship(fleetOf(this.side)).kind);
  }

  private loadStyles(): Record<Kind, StyleId> {
    let saved: Partial<Record<Kind, StyleId>> = {};
    try {
      saved = JSON.parse(localStorage.getItem('stili') ?? '{}');
    } catch {
      // Preferenza illeggibile: si riparte con stili a caso.
    }
    const bag = [...STYLES].sort(() => Math.random() - 0.5);
    return Object.fromEntries(FLEET.map(({ kind }, i) => [kind, STYLES.includes(saved[kind]!) ? saved[kind] : bag[i % bag.length]])) as Record<Kind, StyleId>;
  }

  private show(s: Screen): void {
    this.screen = s;
    document.body.dataset.screen = s;
    requestAnimationFrame(() => this.pads());
  }

  /** Dice alla scena quanto schermo occupa l'interfaccia, così il mare resta sempre visibile. */
  private pads(): void {
    const w = innerWidth;
    const H = innerHeight;
    const p = { top: 0, right: 0, bottom: 0, left: 0 };
    const big = w > 760 && !(H < 640 && w < 900);
    /** Telefono di traverso: i riquadri stanno a destra. */
    const side = H <= 500 && w > H;
    const rect = (id: string) => $(id).getBoundingClientRect();
    if (this.screen === 'home') {
      if (big) {
        p.left = rect('play').right;
        const board = rect('today-home');
        if (board.width) p.right = (w - board.left) * 0.8;
      }
      else if (side) p.right = w - rect('play').left;
      else {
        p.top = rect('title').bottom;
        p.bottom = H - rect('play').top;
      }
    } else if (this.screen === 'lobby' || this.screen === 'over') {
      const r = $(this.screen === 'lobby' ? 'dock' : 'end').firstElementChild!.getBoundingClientRect();
      if (big || side) {
        p.right = w - r.left + 8;
        p.top = side ? 10 : 64;
        p.bottom = side ? 10 : 28;
        p.left = side ? 0 : 20;
      }
      else {
        p.bottom = H - r.top + 4;
        p.top = 58;
      }
    } else if (this.screen === 'playing') {
      p.top = rect('cards').bottom + (big ? 6 : side ? 2 : 20);
      // Sullo schermo alto, in tre, resta sempre lo spazio per scegliere chi colpire: la vista non si sposta.
      p.bottom = side ? 66 : !this.stage.row && this.room?.mode === 3 ? 166 : 108;
    }
    if (this.chat?.open && w >= 1000) {
      const r = rect('chat');
      if (this.screen === 'playing') p.right = w - r.left + 8;
      else p.left = r.right + 8;
    }
    this.stage?.setPads(p);
  }

  private toast(text: string, className = ''): void {
    // Lo stesso avviso ripetuto prende il posto di quello di prima.
    for (const old of [...$('toasts').children]) if (old.textContent === text) old.remove();
    const el = h('div', { className }, text);
    $('toasts').append(el);
    setTimeout(() => el.remove(), 4600);
  }

  private shout(text: string): void {
    $('shout').replaceChildren(h('span', { className: text.length > 15 ? 'long' : '' }, text));
  }

  private say(text: string): void {
    $('caption').textContent = text;
  }

  egg(id: string): void {
    const egg = discover(id);
    if (!egg) return;
    sound.play('egg');
    const el = h('div', { className: 'egg' }, h('b', {}, egg.title), `${egg.found} (${found.size} di ${EGGS.length})`);
    $('toasts').append(el);
    setTimeout(() => el.remove(), 6000);
    this.renderTools();
  }

  // --- porto ------------------------------------------------------------------------

  private port(invite = ''): void {
    this.room = null;
    this.queue.length = 0;
    this.wantBots = 0;
    sessionStorage.removeItem('stanza');
    history.replaceState(null, '', invite ? `?stanza=${invite}` : location.pathname);
    $('invite').hidden = $('invited').hidden = !invite;
    $('choices').hidden = !!invite;
    $('invite').textContent = invite ? `Ti aspettano nella stanza ${invite}.` : '';
    $('invited').dataset.code = invite;
    this.show('home');
    this.stage.home();
    this.chat?.load();
    this.chat?.toggle(false);
    $('plates').replaceChildren();
    this.plates.length = 0;
    void this.loadToday();
  }

  /** Un nome volgare si ferma qui, prima di cercare una stanza. */
  private polite(): boolean {
    if (!rude(this.nick)) return true;
    this.toast('Questo nome fa arrossire i delfini. Cambialo.');
    sound.play('no');
    $<HTMLInputElement>('nick').select();
    return false;
  }

  private enter(code: string, retries = 0): void {
    if (!this.polite()) return;
    this.retries = retries;
    localStorage.setItem('nome', $<HTMLInputElement>('nick').value.trim());
    sessionStorage.setItem('stanza', code);
    history.replaceState(null, '', `?stanza=${code}`);
    this.net.join(code);
  }

  private async ask(kind: 'quick' | 'rooms', bots = false, retries = kind === 'quick' ? 3 : 0): Promise<void> {
    if (!this.polite()) return;
    const mode = $<HTMLFormElement>('play').querySelector<HTMLInputElement>('[name=mode]:checked')!.value === '3' ? 3 : 2;
    const side = $<HTMLFormElement>('play').querySelector<HTMLInputElement>('[name=side]:checked')!.value === '5' ? 5 : 10;
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('#play button')];
    buttons.forEach((b) => (b.disabled = true));
    try {
      const code = await askRoom(kind, mode, side);
      this.wantBots = bots ? mode - 1 : 0;
      this.enter(code, retries);
    } catch (e) {
      this.toast(e instanceof Crowded ? 'Troppe partite aperte in poco tempo. Riprova fra un minuto.' : 'Il porto non risponde. Controlla la connessione e riprova.');
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  }

  private async loadToday(): Promise<void> {
    let rows: ScoreRow[] | null = null;
    try {
      rows = ((await (await fetch('/api/leaderboard')).json()) as { rows: ScoreRow[] }).rows;
    } catch {
      // Senza rete la classifica resta vuota: il messaggio lo dice.
    }
    for (const box of document.querySelectorAll<HTMLElement>('[data-today]')) {
      const small = box.closest('dialog') ? 20 : 5;
      box.replaceChildren(
        h('h3', {}, 'Classifica di oggi'),
        h('small', {}, rows === null ? 'Classifica non raggiungibile.' : rows.length ? 'Si azzera a mezzanotte.' : 'Ancora vuota: vinci una partita e il primo posto è tuo.'),
        h('ol', {}, ...(rows ?? []).slice(0, small).map((r, i) => h('li', {}, h('span', {}, `${i + 1}`), h('span', {}, r.nick), h('b', {}, `${r.points}`)))),
      );
    }
  }

  // --- rete ---------------------------------------------------------------------------

  private link(l: Link): void {
    if (l === 'lost' && this.room) this.toast('Connessione persa. Sto tornando a bordo…');
    if (l === 'lost' && !this.room) this.toast('Il porto non risponde. Riprovo…');
  }

  private receive(m: ServerMsg): void {
    if (m.t === 'sync') {
      this.nudge(m.room, m.ev);
      this.queue.push({ msg: m, at: performance.now() });
      void this.pump();
    } else if (m.t === 'emote') this.bubble(m.by, m.id);
    else if (m.t === 'egg') this.cast(m.id, m.by);
    else if (m.t === 'chat') this.chat.add(m.line);
    else if (m.t === 'mark') this.chat.mark(m.n, m.marks);
    else if (m.t === 'chatlog') this.chat.load(m.lines);
    else this.failed(m.code);
  }

  /** Avvisa chi non sta guardando. Si fa all'arrivo del messaggio: in una scheda nascosta le animazioni sono ferme. */
  private nudge(next: RoomView, ev: GameEvent[]): void {
    const turn = next.phase === 'playing' ? (next.turn ?? '') : '';
    const mine = turn === next.you;
    const fresh = turn !== this.lastTurn;
    this.lastTurn = turn;
    clearTimeout(this.hurryTimer);
    if (mine) {
      this.hurryTimer = window.setTimeout(() => {
        if (!this.myTurn || this.fired) return;
        this.notice.call('Restano 10 secondi!');
        this.notice.buzz([90, 60, 90]);
        sound.play('fretta');
      }, next.msLeft - 10_000);
      if (fresh) this.notice.call('Tocca a te!');
    } else if (next.phase === 'lobby' && next.players.length === next.mode && ev.some((e) => e.t === 'join' && e.id !== next.you)) this.notice.call('Siete al completo!');
    else if (fresh) this.notice.stop();
  }

  private failed(code: ErrorCode): void {
    this.fired = false;
    if (code === 'bad-move') {
      this.arm(null);
      this.say('Lì questa mossa non si può fare.');
      sound.play('no');
    }
    const gone: Partial<Record<ErrorCode, string>> = {
      'no-room': 'Questa stanza non esiste più. Creane una nuova.',
      full: 'La stanza è al completo o la partita è già iniziata.',
      replaced: 'Hai aperto la stessa partita in un’altra scheda. Continua di là.',
    };
    if (code === 'full' && this.retries > 0 && !this.room) {
      const left = this.retries - 1;
      this.port();
      void this.ask('quick', false, left);
    } else if (gone[code]) {
      this.port();
      this.toast(gone[code]);
    } else if (code === 'bad-fleet') this.toast('La flotta non è valida: due navi si toccano nello stesso punto.');
  }

  /** Gli eventi si mostrano uno alla volta, nell'ordine in cui li manda il server. */
  private async pump(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    // Se arriva solo una notizia (qualcuno esce o rientra), la mossa che si stava preparando non va persa.
    let again = this.arming;
    const turn = this.room?.turn;
    while (this.queue.length) {
      const { msg, at } = this.queue.shift()!;
      if (msg.room.turn !== turn || msg.ev.some((e) => e.t === 'shot' || e.t === 'move')) again = null;
      try {
        await this.apply(msg.room, msg.ev, at, document.hidden || this.queue.length > 2);
      } catch (e) {
        console.error(e);
      }
    }
    this.busy = false;
    this.refresh();
    if (again) this.arm(again);
  }

  private async apply(next: RoomView, events: GameEvent[], at: number, hurry: boolean): Promise<void> {
    const before = this.room;
    const joined = !before;
    for (const ev of events) {
      // Le caselle della palla incatenata si mostrano insieme alla mossa.
      if (ev.t === 'shot' && ev.chain) continue;
      if ((ev.t === 'shot' || ev.t === 'move') && before && !hurry) {
        this.fired = false;
        this.aim = null;
        this.disarm();
        if (ev.t === 'shot') await this.playShot(ev, next);
        else await this.playMove(ev, events.filter((e): e is Shot => e.t === 'shot' && !!e.chain), next);
      } else if (ev.t === 'skip' && before && !hurry) {
        this.say(skipText(ev.why, ev.id === next.you, ev.nick));
        await this.stage.skip(ev.id, 'TURNO SALTATO!');
      } else if (ev.t === 'rules' && next.host !== next.you) {
        this.toast('Le regole sono cambiate: controllale e conferma di nuovo la flotta.');
        sound.play('pop');
      } else if (ev.t === 'join' && ev.id !== next.you) {
        this.toast(`A bordo arriva ${ev.nick}.`);
        sound.play('pop');
      } else if (ev.t === 'left') this.toast(`${ev.nick} ha lasciato la stanza.`);
      else if (ev.t === 'away') this.toast(`${ev.nick} ha perso la connessione. Il suo posto resta occupato per un po’.`);
      else if (ev.t === 'back') this.toast(`${ev.nick} è di nuovo a bordo.`);
      else if (ev.t === 'desert') this.toast(`${ev.nick} abbandona la battaglia.`);
      if (!this.net.code) return;
    }
    this.fired = false;
    this.disarm();
    this.room = next;
    this.deadline = next.msLeft ? at + next.msLeft : 0;

    if (joined) this.joined(next);
    if (before && before.phase !== 'playing' && next.phase === 'playing') {
      this.stage.placing = false;
      this.shout('All’arrembaggio!');
      sound.play('inizio');
      this.say('');
    }
    if (next.phase === 'over' && before?.phase === 'playing') {
      this.stage.setRoom(next);
      this.gameOver(next);
    }
    if (next.phase === 'lobby' && before?.phase === 'over') this.lobby();
    this.stage.setRoom(next);
    this.refresh();
  }

  private joined(room: RoomView): void {
    sound.wake();
    this.target = '';
    for (; this.wantBots > 0; this.wantBots--) this.net.send({ t: 'addBot' });
    if (/nettuno/i.test(this.me!.nick)) {
      this.egg('nettuno');
      setTimeout(() => this.neptune(), 1200);
    }
    if (/fantozzi/i.test(this.me!.nick)) this.egg('fantozzi');
    if (room.phase === 'lobby') this.lobby();
    else if (room.phase === 'over') this.gameOver(room);
    else this.say('Di nuovo in battaglia.');
  }

  private neptune(): void {
    const b = this.stage.mine;
    if (!b) return;
    sound.play('balena');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      setTimeout(() => this.stage.fx.splash(b.around(Math.cos(a) * (b.half + 1.2), Math.sin(a) * (b.half + 1.2)), 1.7), i * 70);
    }
  }

  // --- schieramento ----------------------------------------------------------------------

  private lobby(): void {
    this.show('lobby');
    this.stage.view('place', 0);
    this.stage.setRoom(this.room!);
    const saved = parseFleet(this.me?.ships, this.side);
    if (this.fleet.length || !saved) this.fleet = this.stage.shuffle((k) => this.styles[k]);
    else {
      this.fleet = saved.map((s) => ({ ...s, style: this.styles[s.kind] }));
      this.stage.setFleet(this.fleet);
    }
    this.sendFleet(false);
  }

  private sendFleet(ready: boolean): void {
    this.net.send({ t: 'fleet', ships: this.fleet, ready });
  }

  private restyle(change: Partial<Record<Kind, StyleId>>): void {
    Object.assign(this.styles, change);
    localStorage.setItem('stili', JSON.stringify(this.styles));
    this.fleet = this.fleet.map((s) => ({ ...s, style: this.styles[s.kind] }));
    this.stage.setFleet(this.fleet);
    sound.play('gira');
    this.sendFleet(false);
    this.renderFleet();
  }

  private img(style: StyleId, kind: Kind): HTMLImageElement {
    const key = `${style}/${kind}`;
    const blank = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    return h('img', { alt: '', src: this.thumbs.get(key) ?? blank, data: { thumb: key } });
  }

  private renderFleet(): void {
    const ready = !!this.me?.ready;
    $('fleet').replaceChildren(
      ...fleetOf(this.side).map(({ kind, size }) => {
        const style = this.styles[kind];
        const step = (d: number) => () => {
          this.picked = kind;
          this.restyle({ [kind]: STYLES[(STYLES.indexOf(style) + d + STYLES.length) % STYLES.length] });
        };
        const arrow = (d: number, label: string, path: string) => {
          const b = h('button', { type: 'button', disabled: ready, onclick: step(d), ariaLabel: `${label} per ${SHIP_NAMES[style][kind]}` });
          b.append(svg(`<svg viewBox="0 0 16 16"><path d="${path}"/></svg>`));
          return b;
        };
        return h('li', { className: kind === this.picked ? 'sel' : '', title: `${STYLE_NAMES[style]}, ${size === 1 ? 'una casella' : `${size} caselle`}` },
          arrow(-1, 'Stile precedente', 'M10 3L5 8l5 5'),
          this.img(style, kind),
          arrow(1, 'Stile successivo', 'M6 3l5 5-5 5'),
          h('strong', {}, SHIP_NAMES[style][kind]),
          h('span', { className: 'cells' }, ...Array.from({ length: size }, () => h('i'))));
      }),
    );
    for (const b of $('all-styles').querySelectorAll('button')) b.disabled = ready;
    $<HTMLButtonElement>('shuffle').disabled = ready;
  }

  private renderSeats(): void {
    const room = this.room!;
    const host = room.host === room.you;
    const free = room.mode - room.players.length;
    $('seats').replaceChildren(
      ...room.players.map((p) => {
        const li = h('li', {}, svg(this.flags[p.flag]), h('span', { className: 'who' }, p.id === room.you ? `${p.nick} (tu)` : p.nick));
        if (p.bot && host) li.append(h('button', { type: 'button', className: 'plain', onclick: () => this.net.send({ t: 'dropBot', id: p.id }) }, 'Togli'));
        li.append(h('span', { className: `state${p.ready ? ' ok' : ''}` }, !p.connected ? 'assente' : p.ready ? 'flotta pronta' : 'sta schierando'));
        return li;
      }),
      ...Array.from({ length: free }, () => {
        const li = h('li', {}, h('span', { className: 'who' }, 'Posto libero'));
        li.append(host && !room.open
          ? h('button', { type: 'button', className: 'plain state', onclick: () => this.net.send({ t: 'addBot' }) }, 'Aggiungi un bot')
          : h('span', { className: 'state' }, 'in attesa'));
        return li;
      }),
    );
    $('room-code').textContent = room.code;
    $('share').hidden = free === 0;
    this.renderRules();
    const btn = $<HTMLButtonElement>('ready');
    btn.classList.toggle('on', !!this.me?.ready);
    this.renderReady();
  }

  /** Le regole della stanza: chi l'ha aperta le sceglie, gli altri le leggono. */
  private renderRules(): void {
    const room = this.room!;
    // Chi arriva da «Trova avversari» gioca con le regole di tutti.
    const edit = room.host === room.you && !room.open;
    const label = (n: number) => (n === 1 ? 'Una' : room.mode === 2 ? `${winsNeeded(n)} su ${n}` : `${winsNeeded(n)} vittorie`);
    $('rules').hidden = !edit;
    for (const el of $('best').querySelectorAll('input')) {
      el.checked = Number(el.value) === room.best;
      el.nextElementSibling!.textContent = label(Number(el.value));
    }
    $<HTMLInputElement>('moves-on').checked = room.moves;
    const sets = this.seats.map((p) => p.sets);
    const score = sets.some(Boolean) ? ` Finora: ${this.scoreText()}.` : '';
    const best = room.best === 1 ? '' : room.mode === 2 ? `Vince chi arriva a ${winsNeeded(room.best)} partite su ${room.best}. ` : `Vince chi arriva a ${winsNeeded(room.best)} vittorie. `;
    $('rules-text').textContent = edit ? score.trim() : `${room.side === 5 ? 'Mare piccolo, 5 × 5. ' : ''}${best}${room.moves ? 'Con le mosse speciali.' : 'Senza mosse speciali.'}${score}`;
    $('rules-text').hidden = !$('rules-text').textContent;

    const move = MOVES[MOVE_OF[this.styles[flagship(fleetOf(room.side)).kind]]];
    const box = $('my-move');
    box.hidden = !room.moves;
    box.replaceChildren(svg(move.icon), h('p', {}, h('b', {}, move.name), ` ${whatOf(MOVE_OF[this.styles[flagship(fleetOf(room.side)).kind]], room.side)}`));
  }

  private setRules(): void {
    const best = Number($('best').querySelector<HTMLInputElement>(':checked')!.value) as Best;
    this.net.send({ t: 'rules', moves: $<HTMLInputElement>('moves-on').checked, best });
  }

  /** Partite vinte nella serie, prima le proprie. */
  private scoreText(): string {
    const [me, ...others] = this.seats;
    return `tu ${me.sets}, ${others.map((p) => `${p.nick} ${p.sets}`).join(', ')}`;
  }

  private renderReady(): void {
    const room = this.room;
    if (!room || room.phase !== 'lobby') return;
    const left = this.deadline ? Math.max(0, Math.ceil((this.deadline - performance.now()) / 1000)) : 0;
    const label = this.me?.ready ? 'Aspetta, cambio' : left ? `Pronti! ${left}` : 'Pronti!';
    const btn = $('ready');
    if (btn.textContent !== label) btn.textContent = label;
  }

  // --- battaglia ----------------------------------------------------------------------------

  private async playShot(ev: Shot, next: RoomView): Promise<void> {
    const by = next.players.find((p) => p.id === ev.by)!;
    const to = next.players.find((p) => p.id === ev.target)!;
    const c = cellName(ev.x, ev.y);
    const ship = ev.kind && to.ships.find((s) => s.kind === ev.kind);
    const vars = { a: by.nick, b: to.nick, c, n: ship ? SHIP_NAMES[ship.style][ship.kind] : '' };
    const mine = ev.by === next.you;
    if (ev.auto) this.say(line('auto', vars));
    else if (!mine) this.say(`${by.nick} mira in ${c}…`);
    $('fire').hidden = true;

    await this.stage.playShot(ev, to, (egg) => {
      const talk: Record<string, string> = { c4: 'C4!', f1: 'Box, box, box!', a4: 'A4: formato standard.', e4: 'E4: apertura di re.', b2: 'B2: chi lo ha visto?' };
      this.say(talk[egg]);
      if (mine) this.egg(egg);
    }, () => {
      const who = mine ? 'Mine' : ev.target === next.you ? 'OnMe' : 'Other';
      this.say(ev.decoy ? `${by.nick} ha colpito la papera esca. Faccia seria, mi raccomando.` : line(`${ev.result}${who}`, vars));
    });
    await this.playQuack(ev, vars, next);

    if (mine && ev.first && ev.result !== 'miss') {
      this.say(line('first'));
      this.egg('principiante');
    } else if (mine && ev.hitStreak === 3) this.say(line('streak'));
    if (ship?.style === 'marina' && ship.kind === 'corazzata') {
      this.shout('92 minuti di applausi!');
      sound.play('applausi');
      if (mine) this.egg('applausi');
    }
    if (ev.missStreak > 0 && ev.missStreak % 7 === 0) {
      const b = this.stage.boardOf(ev.by);
      if (b) this.stage.ambient.glasses(b.around());
      this.toast(`Sette tiri a vuoto: un paio di occhiali per ${by.nick}.`);
      if (mine) this.egg('ottico');
    }
    if (ev.out && next.phase === 'playing') this.toast(line('out', vars));
  }

  private async playQuack(ev: Shot, vars: Record<string, string>, next: RoomView): Promise<void> {
    if (ev.quack === undefined) return;
    this.say(quackText(ev.by === next.you ? 'mine' : ev.target === next.you ? 'onMe' : 'other', vars));
    await this.stage.quack(ev.target, ev.quack);
  }

  private async playMove(ev: Move, shots: Shot[], next: RoomView): Promise<void> {
    const by = next.players.find((p) => p.id === ev.by)!;
    const to = next.players.find((p) => p.id === ev.target) ?? by;
    const mine = ev.by === next.you;
    const who = mine ? 'mine' : ev.target === next.you ? 'onMe' : 'other';
    const vars = { a: by.nick, b: to.nick };
    $('fire').hidden = $('spin').hidden = true;
    if (mine) this.renderMove(true);
    if (!mine && ev.id !== 'marea') this.shout(`${MOVES[ev.id].name}!`);
    if (ev.id !== 'catena') {
      await this.stage.playMove(ev, by, shoutOf(ev), () => this.say(tell(ev, who, vars)));
      return;
    }
    if (!mine) this.say(`${by.nick} lancia la palla incatenata…`);
    const hits = shots.filter((s) => s.result !== 'miss').length;
    await this.stage.playChain(ev, shots, to, () => this.say(chainText(hits, who, vars)));
    for (const s of shots) await this.playQuack(s, vars, next);
    if (shots.some((s) => s.out) && next.phase === 'playing') this.toast(line('out', vars));
  }

  private gameOver(room: RoomView): void {
    this.stage.aimBoard = -1;
    this.stage.setAim(null);
    const win = room.winner === room.you;
    const best = room.players.find((p) => p.id === room.winner)!;
    this.show('over');
    this.stage.finale(win);
    sound.play(win ? 'vittoria' : 'sconfitta');
    this.shout(win ? 'Vittoria!' : 'Glu glu glu…');
    const series = room.best > 1;
    $('end-title').textContent = series && room.champion ? (win ? 'La serie è tua!' : 'Serie persa') : win ? 'Il mare è tuo!' : 'A fondo con stile';
    $('end-text').textContent = win
      ? any(['Gli avversari chiedono un passaggio fino a riva.', 'La banda suona, i gabbiani applaudono.', 'Ti spetta la cuccetta con vista.'])
      : any([`${best.nick} vince. Le tue navi ora sono un’ottima barriera corallina.`, `${best.nick} vince. Tu però avevi le navi più belle.`]);
    setTimeout(() => void this.loadToday(), 900);
  }

  private async showCard(): Promise<void> {
    const room = this.ended;
    const me = room?.players.find((p) => p.id === room.you);
    if (!room || !me) return;
    const cv = await makePostcard(room, (c, x, y) => c.drawImage(this.stage.photo(me.ships, me.afloat, ...PHOTO_SIZE), x, y));
    const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, 'image/png'));
    if (!blob) return this.toast('La macchina fotografica è caduta in acqua. Riprova.');
    this.card = new File([blob], 'cartolina-seasick.png', { type: 'image/png' });
    const img = $<HTMLImageElement>('card-img');
    URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob);
    img.alt = describe(room);
    $('card-share').hidden = !navigator.canShare?.({ files: [this.card] });
    $('card-copy').hidden = !('ClipboardItem' in window);
    $<HTMLDialogElement>('postcard').showModal();
    sound.play('foto');
  }

  private standings(): void {
    const room = this.room!;
    if (this.ended?.match !== room.match || this.ended.code !== room.code) this.ended = room;
    $('series').hidden = room.best === 1;
    $('series').replaceChildren(h('b', {}, `Serie: ${this.scoreText()}.`), room.champion ? '' : ` Vince chi arriva a ${winsNeeded(room.best)}.`);
    const rows = [...room.players].sort((a, b) => a.place - b.place);
    const head = h('tr', {}, ...['', 'Mira', 'Punti', 'Stanza', 'Vinte'].map((t) => h('th', { scope: 'col' }, t)));
    $('standings').replaceChildren(head, ...rows.map((p) => {
      const name = h('div', { className: 'name' }, svg(this.flags[p.flag]), h('span', {}, p.nick));
      const pct = p.stats.fired ? `${Math.round((p.stats.hits / p.stats.fired) * 100)}%` : '–';
      return h('tr', { className: p.id === room.you ? 'you' : '' }, h('td', {}, name), ...[pct, p.points, p.total, p.wins].map((v) => h('td', {}, String(v))));
    }));
    const btn = $<HTMLButtonElement>('rematch');
    btn.disabled = !!this.me?.ready;
    const waiting = room.players.filter((p) => !p.ready && p.connected && p.id !== room.you).map((p) => p.nick);
    btn.textContent = this.me?.ready ? `Aspetto ${waiting.join(' e ') || 'il via'}…` : room.best === 1 ? 'Rivincita' : room.champion ? 'Nuova serie' : 'Prossima';
  }

  private renderCards(): void {
    const room = this.room!;
    $('cards').replaceChildren(...this.seats.map((p) => {
      const mine = p.id === room.you;
      const cls = [room.turn === p.id && 'turn', this.choosing && p.id === this.target && 'aim', p.out && 'out', !p.connected && 'off'].filter(Boolean).join(' ');
      const pips = h('span', { className: 'pips' }, ...fleetOf(this.side).map(({ kind, size }) => {
        const ship = h('span', { className: p.afloat.includes(kind) ? '' : 'sunk' }, ...Array.from({ length: size }, () => h('i')));
        ship.style.flexGrow = String(size);
        return ship;
      }));
      const btn = h('button', {
        type: 'button', onclick: () => this.lookAt(p.id),
        ariaLabel: `${p.nick}: ${p.afloat.length} navi a galla, ${p.points} punti. ${mine ? 'Guarda la tua flotta' : 'Guarda il suo mare'}`,
      }, svg(this.flags[p.flag]), h('span', { className: 'who' }, mine ? 'Tu' : p.nick), h('span', { className: 'pts' }, String(p.points)), pips);
      if (room.turn === p.id) btn.append(h('span', { className: 'fuse' }, h('b')));
      if (room.best > 1) btn.append(h('span', { className: 'sets', title: `Partite vinte: ${p.sets}` }, ...Array.from({ length: winsNeeded(room.best) }, (_, i) => h('i', { className: i < p.sets ? 'on' : '' }))));
      const li = h('li', { className: cls, data: { id: p.id } }, btn);
      return li;
    }));
    this.renderPlates();
    this.renderTargets();
    this.renderMove();
  }

  // --- mossa speciale ---------------------------------------------------------------------

  private renderMove(using = false): void {
    const btn = $('move');
    const id = this.me?.move;
    btn.hidden = !id || !!this.me?.out;
    if (!id) return;
    const spent = using || !this.canMove;
    btn.className = this.arming ? 'armed' : spent ? 'spent' : this.myTurn ? 'ready' : '';
    btn.replaceChildren(svg(this.arming ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' : MOVES[id].icon), h('span', {}, this.arming ? 'Annulla' : MOVES[id].name));
    btn.title = whatOf(id, this.side);
    btn.ariaLabel = this.arming ? `Annulla: ${MOVES[id].name}` : `Mossa speciale: ${MOVES[id].name}${spent ? ', non più disponibile' : ''}`;
  }

  private pressMove(): void {
    const me = this.me;
    if (!me?.move) return;
    const { name } = MOVES[me.move];
    if (this.arming) this.arm(null);
    else if (me.moved) this.toast(`${name}: già usata in questa partita.`);
    else if (!this.canMove) this.toast(`${name}: affondata insieme alla nave più lunga.`);
    else if (!this.myTurn || this.busy) this.toast(`${name}. ${whatOf(me.move, this.side)} Si usa nel proprio turno, una volta sola.`);
    else this.arm(me.move);
  }

  private disarm(): void {
    this.arming = null;
    this.moving = null;
    this.stage.shift(false);
  }

  /** Prepara la mossa speciale, oppure torna al tiro normale. */
  private arm(id: MoveId | null): void {
    this.disarm();
    if (!this.myTurn || this.fired) return;
    this.arming = id;
    this.upright = false;
    this.aim = null;
    if (id === 'marea' || id === 'esca') {
      this.stage.aimBoard = id === 'esca' ? 0 : -1;
      this.stage.shift(id === 'marea');
      this.stage.view('battle', 0);
      this.renderMove();
      this.renderAim();
    } else this.setTarget(this.target);
    this.say(id ? this.howTo() : this.prompt());
  }

  private howTo(): string {
    const id = this.arming!;
    const choose = this.foes.length > 1 && (id === 'raggio' || id === 'sonar' || id === 'catena' || id === 'abbuffata');
    if (id === 'raggio' && choose) return `Scegli chi bloccare. Adesso è puntato su ${this.player(this.target)?.nick}.`;
    const spin = id === 'catena' && mouse.matches ? ' Con R la giri.' : '';
    return howText(id, { b: this.player(this.target)?.nick ?? '' }) + spin;
  }

  private spin(): void {
    this.upright = !this.upright;
    sound.play('gira');
    this.renderAim();
  }

  private useMove(): void {
    const id = this.arming;
    const me = this.me;
    const foe = this.player(this.target);
    if (!id || !me || !foe || !this.myTurn || this.busy || this.fired) return;
    const [x, y] = this.aim ?? [-1, -1];
    const no = (text: string) => {
      this.say(text);
      sound.play('no');
    };
    if (id === 'raggio') {
      if (foe.held) return no(`${foe.nick} salterà già il prossimo turno.`);
    } else if (id === 'marea') {
      if (!this.moving) return;
    } else if (!this.aim) return;
    else if (id === 'esca' && !decoyFits(me.ships, me.shots, x, y)) return no('Lì non galleggia: serve una casella libera del tuo mare.');
    else if (id === 'abbuffata' && foe.shots[cellIndex(x, y)] !== '.') return no(`In ${cellName(x, y)} hai già sparato. Scegli un’altra casella.`);
    else if (id === 'catena' && chainCells(x, y, this.upright, this.side).every((c) => foe.shots[c] !== '.')) return no('Lì hai già sparato dappertutto.');

    if (id === 'marea') {
      const { kind, x: mx, y: my, vertical } = this.moving!;
      this.net.send({ t: 'move', kind, x: mx, y: my, vertical });
      this.stage.shift(false);
    } else if (id === 'esca') this.net.send({ t: 'move', x, y });
    else if (id === 'raggio') this.net.send({ t: 'move', target: foe.id });
    else this.net.send({ t: 'move', target: foe.id, x, y, vertical: this.upright });
    this.fired = true;
    $('fire').hidden = $('spin').hidden = true;
    setTimeout(() => (this.fired = false), 4000);
  }

  /** Le targhette con il nome sotto ogni mare. Quando tocca a me servono anche a scegliere il bersaglio. */
  private renderPlates(): void {
    while (this.plates.length < this.seats.length) {
      const b = h('button', { type: 'button' });
      this.plates.push(b);
      $('plates').append(b);
    }
    this.seats.forEach((p, i) => {
      const b = this.plates[i];
      const mine = i === 0;
      const can = this.choosing && !mine && !p.out;
      const on = this.myTurn && p.id === this.target;
      b.className = [on && 'on', p.out && 'out'].filter(Boolean).join(' ');
      b.disabled = !can;
      b.onclick = () => this.setTarget(p.id);
      b.replaceChildren(svg(on ? CROSS : this.flags[p.flag]), h('span', {}, mine ? 'La tua flotta' : p.nick));
    });
  }

  private placePlates(): void {
    if (this.screen !== 'playing' && this.screen !== 'over') return;
    this.plates.forEach((b, i) => {
      // Sullo schermo alto il proprio mare è sempre quello in basso: la targhetta toglierebbe solo spazio.
      const at = i > 0 || this.stage.row ? this.stage.plate(i) : null;
      b.hidden = !at;
      if (at) b.style.transform = `translate(-50%, 0) translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`;
    });
  }

  /** Sugli schermi alti si vede un avversario alla volta: due linguette dicono chi si sta per colpire. */
  private renderTargets(): void {
    const box = $('targets');
    box.hidden = !this.choosing || this.stage.row;
    if (box.hidden) return box.replaceChildren();
    box.replaceChildren(h('b', {}, 'Chi colpisci?'), ...this.foes.map((p) => {
      const b = h('button', { type: 'button', onclick: () => this.setTarget(p.id) }, svg(this.flags[p.flag]), h('span', {}, p.nick));
      b.ariaPressed = String(p.id === this.target);
      return b;
    }));
  }

  private prompt(): string {
    const foes = this.foes;
    const spare = this.room?.spare ?? 0;
    if (spare) return `Sei ancora a tavola: puoi sbagliare ${spare === 1 ? 'un’altra volta' : `altre ${spare} volte`}.`;
    if (foes.length < 2) return `Scegli una casella nel mare di ${foes[0]?.nick}.`;
    return this.stage.row
      ? `Spara dove vuoi: nel mare di ${foes[0].nick} o in quello di ${foes[1].nick}.`
      : 'Scegli chi colpire, poi tocca una casella.';
  }

  private lookAt(id: string): void {
    const b = this.stage.boardOf(id);
    if (!b || this.busy) return;
    if (!b.mine && this.myTurn && !this.player(id)?.out) return this.setTarget(id);
    if (!this.stage.row) return this.stage.view('battle', b.index);
    // Con i mari affiancati il cartellino ingrandisce quel mare; un secondo clic torna alla vista intera.
    if (this.stage.focused !== b.index) this.stage.view('focus', b.index);
    else if (this.myTurn) this.setTarget(this.target);
    else this.stage.view('battle', 0);
  }

  private setTarget(id: string): void {
    this.target = id;
    this.aim = null;
    const b = this.stage.boardOf(id);
    this.stage.aimBoard = b?.index ?? -1;
    if (b) this.stage.view('battle', b.index);
    this.renderCards();
    this.renderAim();
  }

  private renderAim(): void {
    const id = this.arming;
    const cells = !this.aim ? null : id === 'sonar' ? sonarCells(...this.aim, this.side) : id === 'catena' ? chainCells(...this.aim, this.upright, this.side) : null;
    this.stage.setAim(this.aim, cells);
    const fire = $('fire');
    // Raggio e marea non hanno una casella da cliccare: il pulsante serve anche con il mouse.
    const button = id === 'raggio' || (id === 'marea' && !!this.moving);
    fire.hidden = !this.myTurn || this.fired || !(button || (this.aim && !mouse.matches));
    $('spin').hidden = id !== 'catena' || !this.myTurn || mouse.matches;
    const c = this.aim ? cellName(...this.aim) : '';
    fire.textContent = id ? goText(id, { c, b: this.player(this.target)?.nick ?? '' }) : `Fuoco in ${c}!`;
    if (id === 'raggio' && this.foes.length > 1) this.say(this.howTo());
    if (this.choosing && !id) this.say(this.aim ? `${cellName(...this.aim)}, mare di ${this.player(this.target)?.nick}.` : this.prompt());
  }

  private shoot(cell: [number, number]): void {
    if (this.arming) return this.useMove();
    const foe = this.player(this.target);
    if (!this.myTurn || this.busy || this.fired || !foe) return;
    if (foe.shots[cellIndex(...cell)] !== '.') {
      this.say(`In ${cellName(...cell)} hai già sparato. Il mare è grande, scegline un’altra.`);
      sound.play('no');
      return;
    }
    this.fired = true;
    this.net.send({ t: 'fire', target: foe.id, x: cell[0], y: cell[1] });
    // Se la risposta si perde per strada, il comando si sblocca da solo.
    setTimeout(() => (this.fired = false), 4000);
  }

  private wasMyTurn = false;

  /** Allinea l'interfaccia allo stato attuale. */
  private refresh(): void {
    const room = this.room;
    if (!room) return;
    this.stage.placing = room.phase === 'lobby' && !this.me?.ready;
    if (room.phase === 'lobby') {
      this.renderSeats();
      this.renderFleet();
    } else if (room.phase === 'over') {
      this.standings();
      this.renderPlates();
    }
    else {
      if (this.screen !== 'playing') this.show('playing');
      this.renderCards();
      if (this.busy) return;
      const mine = this.myTurn;
      if (mine) {
        if (!this.foes.some((p) => p.id === this.target)) this.target = this.foes[0]?.id ?? '';
        // Il commento all'ultima mossa resta: cambia solo quando comincia un turno o ci sono tiri di scorta.
        const said = $('caption').textContent;
        this.setTarget(this.target);
        this.say(said);
        if (!this.wasMyTurn) {
          this.shout('Tocca a te!');
          sound.play('turno');
          this.notice.buzz([120, 70, 120]);
          this.say(this.prompt() + (this.canMove && !this.me!.stats.fired ? ` Hai anche una mossa speciale: ${MOVES[this.me!.move!].name}.` : ''));
        } else if (room.spare) this.say(this.prompt());
      } else {
        this.stage.aimBoard = -1;
        this.renderAim();
        this.stage.view('battle', 0);
      }
      this.wasMyTurn = mine;
      return;
    }
    this.wasMyTurn = false;
  }

  private fuse(): void {
    if (!this.room) return;
    if (this.room.phase === 'lobby') return this.renderReady();
    const el = document.querySelector<HTMLElement>('.fuse b');
    el?.style.setProperty('--left', String(Math.max(0, Math.min(1, (this.deadline - performance.now()) / TURN_MS))));
  }

  private bubble(by: string, id: string): void {
    const face = EMOTE_FACES[id];
    const li = document.querySelector<HTMLElement>(`#cards li[data-id="${by}"]`);
    if (!face) return;
    sound.play('pop');
    if (!li || this.screen !== 'playing') {
      // A chat aperta la faccia si legge già lì.
      if (!this.chat.open) this.toast(`${this.player(by)?.nick ?? ''} ${face[0]}`);
      return;
    }
    const b = h('span', { className: 'bubble' }, face[0]);
    li.style.position = 'relative';
    li.append(b);
    setTimeout(() => b.remove(), 2200);
  }

  // --- easter egg -----------------------------------------------------------------------------

  /** Chi trova un easter egg lo fa vedere a tutta la stanza. */
  private summon(id: string): void {
    sound.wake();
    if (this.room) this.net.send({ t: 'egg', id });
    else this.cast(id, '');
  }

  private cast(id: string, by: string): void {
    const a = this.stage.ambient;
    const mine = !by || by === this.room?.you;
    const at = this.stage.boards.length ? this.stage.boards[this.stage.aimBoard > 0 ? this.stage.aimBoard : 0].around() : this.stage.mine?.around();
    if (id === 'kraken') {
      if (at) a.kraken(at);
      else a.kraken(this.stage.ocean.mesh.position.clone());
    } else if (id === 'spritz') a.spritz();
    else if (id === 'acquaalta') a.acquaalta();
    else if (id === 'disco') a.disco();
    else if (id === 'cocco') a.cocco();
    else if (id === 'papera') a.papera();
    else if (id === 'ufo') a.ufo();
    if (mine) this.egg(id);
    else {
      const egg = EGGS.find((e) => e.id === id);
      if (egg) this.toast(`${this.player(by)?.nick ?? 'Qualcuno'} ha scatenato: ${egg.title}`);
    }
  }

  private renderTools(): void {
    $('egg-count').textContent = String(found.size);
    $('t-sound').classList.toggle('off', !sound.on);
    $('diary-count').textContent = found.size === EGGS.length
      ? `Tutte e ${EGGS.length} le sorprese trovate. Adesso il mare lavora per te.`
      : `Hai trovato ${found.size} ${found.size === 1 ? 'sorpresa' : 'sorprese'} su ${EGGS.length}. Per le altre ci sono gli indizi.`;
    $('egg-list').replaceChildren(...EGGS.map((e) => {
      const got = found.has(e.id);
      return h('li', { className: got ? 'got' : '' }, h('b', {}, got ? e.title : 'Da scoprire'), got ? e.found : e.hint);
    }));
  }

  // --- comandi ---------------------------------------------------------------------------------

  private stageEvents(): StageEvents {
    return {
      hover: (cell, board) => {
        if (!this.myTurn || this.busy || this.fired) return;
        const id = this.stage.boards[board]?.playerId;
        if (cell && id && id !== this.target && this.arming !== 'esca') {
          // Con un mare alla volta sullo schermo il bersaglio cambia solo con un tocco.
          if (!this.stage.row) return;
          this.setTarget(id);
        }
        this.aim = this.arming === 'raggio' ? null : cell;
        this.renderAim();
        if (this.aim) sound.play('mira');
      },
      aim: (cell, board, confirmed) => {
        if (!this.myTurn || this.busy) return;
        const id = this.stage.boards[board]?.playerId;
        if (id && id !== this.target && this.arming !== 'esca') {
          this.setTarget(id);
          if (!this.stage.row) return;
        }
        if (this.arming === 'raggio') return confirmed ? this.useMove() : undefined;
        const again = this.aim?.[0] === cell[0] && this.aim[1] === cell[1];
        this.aim = cell;
        this.renderAim();
        if (confirmed || again) this.shoot(cell);
        else sound.play('mira');
      },
      fleet: (ships, picked) => {
        this.fleet = ships;
        this.picked = picked;
        this.sendFleet(false);
        this.renderFleet();
      },
      shifted: (ship) => {
        this.moving = ship;
        this.renderAim();
      },
      denied: () => sound.play('no'),
      egg: (id) => {
        this.egg(id);
        if (id === 'bottiglia') this.toast(any(BOTTLE_NOTES));
      },
      tickle: (n) => n === 10 && this.egg('solletico'),
      sound: (id, power) => sound.play(id, power),
    };
  }

  private bind(): void {
    const nick = $<HTMLInputElement>('nick');
    nick.value = localStorage.getItem('nome') ?? '';
    nick.placeholder = any(NICKS);
    addEventListener('pointerdown', () => sound.wake());
    addEventListener('keydown', () => sound.wake());
    document.addEventListener('click', (e) => (e.target as Element).closest?.('button') && sound.play('click'));

    $('dice').onclick = () => (nick.value = any(NICKS.filter((n) => n !== nick.value)));
    $('play').onsubmit = (e) => {
      e.preventDefault();
      const code = $('invited').dataset.code;
      if (code) this.enter(code);
      else void this.ask('quick');
    };
    $('friends').onclick = () => void this.ask('rooms');
    $('bots').onclick = () => void this.ask('rooms', true);
    $('decline').onclick = () => this.port();
    const code = $<HTMLInputElement>('code');
    const enter = () => {
      const m = /^\s*([a-z]{3,9})[\s-]*(\d{3})\s*$/i.exec(code.value);
      if (m) this.enter(`${m[1]}-${m[2]}`.toUpperCase());
      else this.toast('Il codice è fatto così: TONNO-123.');
    };
    $('enter').onclick = enter;
    code.onkeydown = (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      enter();
    };
    let clicks = 0;
    $('title-btn').onclick = () => {
      if (++clicks % 5 || $('title').classList.contains('sinking')) return;
      $('title').classList.add('sinking');
      sound.play('affonda');
      setTimeout(() => $('title').classList.remove('sinking'), 5000);
      this.egg('titolo');
    };

    $('all-styles').append(
      ...STYLES.map((s) => h('button', { type: 'button', title: STYLE_NAMES[s], ariaLabel: STYLE_NAMES[s], onclick: () => this.restyle(Object.fromEntries(FLEET.map((f) => [f.kind, s]))) }, this.img(s, 'motovedetta'))),
      h('button', { type: 'button', title: 'Mista', ariaLabel: 'Mista', onclick: () => this.restyle(Object.fromEntries(FLEET.map((f) => [f.kind, any(STYLES)]))) }, h('i', {}, '?')),
    );
    $('shuffle').onclick = () => {
      this.fleet = this.stage.shuffle((k) => this.styles[k]);
      sound.play('splash', 0.6);
      this.sendFleet(false);
    };
    $('ready').onclick = () => this.sendFleet(!this.me?.ready);
    $('share').onclick = async () => {
      const url = `${location.origin}/?stanza=${this.room!.code}`;
      const text = 'Ti sfido a battaglia navale. Porta un salvagente.';
      if (navigator.share && !wide.matches) return void navigator.share({ title: document.title, text, url }).catch(() => {});
      await navigator.clipboard.writeText(url).then(() => this.toast('Link copiato. Mandalo agli avversari.'), () => this.toast(url));
    };

    $('fire').onclick = () => (this.arming ? this.useMove() : this.aim && this.shoot(this.aim));
    $('spin').onclick = () => this.spin();
    $('card').onclick = () => void this.showCard();
    $('card-save').onclick = () => h('a', { href: $<HTMLImageElement>('card-img').src, download: this.card!.name }).click();
    $('card-copy').onclick = () =>
      void navigator.clipboard.write([new ClipboardItem({ 'image/png': this.card! })]).then(() => this.toast('Cartolina copiata. Incollala dove vuoi.'), () => this.toast('Qui non si può copiare: scaricala.'));
    $('card-share').onclick = () => void navigator.share({ files: [this.card!], text: 'Battaglia navale su https://seasick.lorenzozuin.com' }).catch(() => {});
    $('move').onclick = () => this.pressMove();
    $('rules').onchange = () => this.setRules();
    $('rematch').onclick = () => this.net.send({ t: 'rematch' });
    $('to-port').onclick = () => {
      this.net.leave();
      this.port();
    };

    const list = $('emote-list');
    const toggle = (open: boolean) => {
      list.hidden = !open;
      $('emote-btn').ariaExpanded = String(open);
    };
    list.append(...faceButtons((id) => {
      this.net.send({ t: 'emote', id });
      toggle(false);
    }));
    $('emote-btn').onclick = () => toggle(!!list.hidden);

    this.chat = new Chat({
      you: () => this.room?.you ?? '',
      send: (text) => {
        this.net.send({ t: 'chat', text });
        // Le parole magiche funzionano anche qui.
        const id = wordEgg(text);
        if (id) this.summon(id);
      },
      emote: (id) => this.net.send({ t: 'emote', id }),
      mark: (n, id) => this.net.send({ t: 'mark', n, id }),
      resized: () => {
        // Chi apre la chat legge lì: gli avvisi dei messaggi non servono più.
        if (this.chat?.open) for (const el of document.querySelectorAll('#toasts .from-chat')) el.remove();
        this.pads();
      },
      peek: (text) => {
        sound.play('pop');
        this.toast(text, 'from-chat');
      },
    });

    const dialog = (id: string) => $<HTMLDialogElement>(id);
    $('t-sound').onclick = () => {
      sound.toggle();
      this.renderTools();
    };
    $('t-diary').onclick = () => {
      this.renderTools();
      dialog('diary').showModal();
    };
    $('t-scores').onclick = () => {
      this.roomScores();
      void this.loadToday();
      dialog('scores').showModal();
    };
    $('t-exit').onclick = () => {
      $('leave-text').textContent = this.room?.phase === 'playing' ? 'La partita è in corso: se esci, le tue navi si arrendono.' : 'Lasci il tuo posto nella stanza.';
      dialog('leave').showModal();
    };
    dialog('leave').onclose = () => {
      if (dialog('leave').returnValue === 'yes') {
        this.net.leave();
        this.port();
      }
      dialog('leave').returnValue = '';
    };
    // Clic fuori dalla finestra. Con onclick un valore di ritorno falso annullerebbe anche i pulsanti interni.
    for (const id of ['diary', 'scores', 'leave']) {
      dialog(id).addEventListener('click', (e) => {
        if (e.target === dialog(id)) dialog(id).close();
      });
    }
    $('whisper').onsubmit = (e) => {
      e.preventDefault();
      const input = $<HTMLInputElement>('word');
      const id = wordEgg(input.value.trim());
      input.value = '';
      dialog('diary').close();
      if (id) this.summon(id);
      else this.toast('Il mare ci pensa su, ma non succede nulla.');
    };

    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
      if (this.screen === 'lobby' && e.key.toLowerCase() === 'r') return this.stage.rotate(this.picked);
      if (!this.myTurn || this.busy) return;
      const key = e.key.toLowerCase();
      if (key === 'm' && this.me?.move) return this.pressMove();
      if (e.key === 'Escape' && this.arming) return this.arm(null);
      if (key === 'r' && this.arming === 'catena') return this.spin();
      if (e.key === 'Enter' && document.activeElement === document.body && (this.arming === 'raggio' || this.arming === 'marea')) return this.useMove();
      if (this.arming === 'raggio' || this.arming === 'marea') return;
      const move: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      const d = move[e.key];
      if (d) {
        e.preventDefault();
        const { side } = this;
        const mid = Math.floor((side - 1) / 2);
        const [x, y] = this.aim ?? [mid, mid];
        // Oltre il bordo laterale si passa al mare dell'altro avversario.
        if (this.choosing && this.arming !== 'esca' && (x + d[0] < 0 || x + d[0] >= side)) this.setTarget(this.foes.find((p) => p.id !== this.target)!.id);
        this.aim = [(x + d[0] + side) % side, (y + d[1] + side) % side];
        this.renderAim();
        this.say(`Mira in ${cellName(...this.aim)}${this.choosing && this.arming !== 'esca' ? `, mare di ${this.player(this.target)?.nick}` : ''}. Invio per ${this.arming ? 'confermare' : 'sparare'}.`);
      } else if (e.key === 'Enter' && this.aim && document.activeElement === document.body) this.shoot(this.aim);
      else if (e.key === 'Tab' && this.foes.length > 1 && document.activeElement === document.body) {
        e.preventDefault();
        this.setTarget(this.foes[(this.foes.findIndex((p) => p.id === this.target) + 1) % this.foes.length].id);
      }
    });

    listen((id) => this.summon(id), () => this.nap());
  }

  private roomScores(): void {
    const box = $('room-scores');
    if (!this.room) return box.replaceChildren();
    const rows = [...this.room.players].sort((a, b) => b.total - a.total || b.wins - a.wins);
    box.className = 'today';
    box.replaceChildren(
      h('h3', {}, 'Classifica della stanza'),
      h('small', {}, this.room.ranked ? 'Vale finché restate nella stanza.' : 'Vale finché restate nella stanza. Con i bot a bordo i punti non entrano nella classifica di oggi.'),
      h('ol', {}, ...rows.map((p, i) => h('li', {}, h('span', {}, `${i + 1}`), h('span', {}, `${p.nick}, ${p.wins === 1 ? '1 vittoria' : `${p.wins} vittorie`}`), h('b', {}, String(p.total))))),
    );
  }

  private nap(): void {
    if (document.hidden) return;
    this.stage.nap(true);
    sound.play('russare');
    this.egg('nanna');
    const wake = () => {
      this.stage.nap(false);
      removeEventListener('pointermove', wake);
      removeEventListener('keydown', wake);
      removeEventListener('pointerdown', wake);
    };
    addEventListener('pointermove', wake);
    addEventListener('keydown', wake);
    addEventListener('pointerdown', wake);
  }
}

void new Game().start();
