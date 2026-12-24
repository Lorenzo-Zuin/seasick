// Partite vere contro il server: node test/sim.mjs [http://localhost:8787]
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';

const part = new AsyncLocalStorage();

const BASE = process.argv[2] ?? 'http://localhost:8787';
const WS = BASE.replace(/^http/, 'ws');
const KINDS = ['ammiraglia', 'corazzata', 'incrociatore', 'sottomarino', 'fregata', 'motovedetta', 'rimorchiatore', 'scialuppa', 'canotto'];
const SIZES = [5, 4, 3, 3, 3, 2, 2, 1, 1];
const STYLES = ['marina', 'pirati', 'paperelle', 'serenissima', 'galattica'];
const SMALL = ['incrociatore', 'motovedetta', 'rimorchiatore', 'scialuppa'];
const fleetFor = (side) => (side === 5 ? SMALL : KINDS).map((kind, i) => ({ kind, x: 0, y: i, vertical: false, style: STYLES[i % STYLES.length] }));
const fleet = () => fleetFor(10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
/** Un numero diverso a ogni esecuzione, per non confondere i nomi con quelli già in classifica. */
const RUN = String(Date.now() % 9000 + 1000);
/** Punti delle partite giocate a raffica: in classifica non devono comparire. */
const rushed = [];
/** Punti della partita giocata al ritmo di una persona: devono comparire. */
const results = [];
const check = (name, ok, extra = '') => {
  name = `[${part.getStore() ?? 'fine'}] ${name}`;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'ERRORE'} ${name}${ok ? '' : ' ' + extra}`);
};

const post = async (path, body) =>
  (await fetch(BASE + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })).json();

class Client {
  constructor(nick) {
    Object.assign(this, { nick, token: randomUUID(), lid: randomUUID(), room: null, events: [], errors: [], leaks: 0, closed: null, chat: [] });
  }
  connect(code) {
    this.ws = new WebSocket(`${WS}/ws/${code}`);
    this.ws.onmessage = ({ data }) => {
      if (data === 'pong') return;
      const m = JSON.parse(data);
      if (m.t === 'error') this.errors.push(m.code);
      if (m.t === 'chat') this.chat.push(m.line);
      if (m.t === 'chatlog') this.chat = m.lines;
      if (m.t === 'mark') this.chat.find((l) => l.n === m.n).marks = m.marks;
      if (m.t === 'sync') {
        this.room = m.room;
        this.events.push(...m.ev);
        for (const p of m.room.players) {
          if (p.id === m.room.you || m.room.phase === 'over') continue;
          if (p.ships.length !== (m.room.side === 5 ? SMALL : KINDS).length - p.afloat.length) this.leaks++;
        }
        if (/token|"lid"/.test(data)) this.leaks++;
      }
      this.onsync?.(m);
    };
    this.ws.onclose = (e) => (this.closed = e.code);
    return new Promise((res, rej) => {
      this.ws.onopen = () => {
        this.send({ t: 'join', token: this.token, lid: this.lid, nick: this.nick });
        res();
      };
      this.ws.onerror = rej;
    });
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  get me() { return this.room?.players.find((p) => p.id === this.room.you); }
  async until(fn, what, ms = 8000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (fn(this)) return true;
      await sleep(15);
    }
    check(`attesa: ${what}`, false, JSON.stringify({ errori: this.errors, chiusa: this.closed, ...this.room, players: this.room?.players.map((p) => p.nick) }));
    return false;
  }
}

const cellsOf = (side) => new Set(fleetFor(side).flatMap((f) => Array.from({ length: SIZES[KINDS.indexOf(f.kind)] }, (_, x) => f.y * 10 + x)));

/** Chi manda messaggi a raffica viene scollegato, e la stanza continua per gli altri. */
async function flood() {
  const { code } = await post('/api/rooms', { mode: 2 });
  const [good, bad] = [new Client('Paziente'), new Client('Raffica')];
  await good.connect(code);
  await bad.connect(code);
  await bad.until(() => bad.room?.players.length === 2, 'stanza piena');
  for (let i = 0; i < 130; i++) if (bad.ws.readyState === 1) bad.send({ t: 'emote', id: i % 4 });
  await bad.until(() => bad.closed, 'chiusura per raffica');
  check('raffica di messaggi: connessione chiusa', bad.closed === 1008, String(bad.closed));
  check('raffica di messaggi: gli altri restano', good.closed === null);
  good.ws.close();
}

async function playOut(clients) {
  const ships = cellsOf(clients[0].room.side);
  for (let n = 0; n < 400; n++) {
    const now = clients.find((c) => c.room.turn && c.room.turn === c.room.you);
    if (!now) {
      if (clients[0].room.phase === 'over') return true;
      await sleep(10);
      continue;
    }
    const foe = now.room.players.find((p) => p.id !== now.room.you && !p.out);
    const free = [...foe.shots].flatMap((c, i) => (c === '.' ? [i] : []));
    // Le flotte sono note: sette tiri su dieci vanno a segno, così si resta sotto il limite di messaggi.
    const good = free.filter((i) => ships.has(i));
    const from = good.length && Math.random() < 0.7 ? good : free;
    const at = from[Math.floor(Math.random() * from.length)];
    const seen = clients.map((c) => c.events.length);
    now.send({ t: 'fire', target: foe.id, x: at % 10, y: Math.floor(at / 10) });
    await Promise.all(clients.map((c, i) => c.until(() => c.events.length > seen[i], 'esito del tiro')));
  }
  return clients[0].room.phase === 'over';
}

async function match(mode, side = 10) {
  const fleet = () => fleetFor(side);
  const { code } = await post('/api/rooms', { mode, side });
  const cs = Array.from({ length: mode }, (_, i) => new Client(`Prova ${mode}${side === 5 ? 'p' : ''}${i} ${RUN}`));
  for (const c of cs) await c.connect(code);
  await Promise.all(cs.map((c) => c.until(() => c.room?.players.length === mode, 'stanza piena')));
  check('conto alla rovescia del posizionamento', cs[0].room.msLeft > 80000);

  const extra = new Client('Imbucato');
  await extra.connect(code);
  await extra.until(() => extra.closed, 'chiusura');
  check('stanza piena: ingresso rifiutato', extra.errors[0] === 'full' && extra.closed === 4403);

  const cheat = fleet();
  cheat[1].y = 0;
  cs[0].send({ t: 'fleet', ships: cheat, ready: true });
  await cs[0].until(() => cs[0].errors.includes('bad-fleet'), 'flotta rifiutata');
  check('flotta sovrapposta rifiutata', !cs[0].me.ready);

  for (const c of cs) c.send({ t: 'fleet', ships: fleet(), ready: true });
  await Promise.all(cs.map((c) => c.until(() => c.room.phase === 'playing', 'inizio')));

  const idle = cs.find((c) => c.room.turn !== c.room.you);
  const on = cs.find((c) => c.room.turn === c.room.you);
  idle.send({ t: 'fire', target: on.room.you, x: 0, y: 0 });
  await idle.until(() => idle.errors.includes('not-your-turn'), 'turno');
  on.send({ t: 'fire', target: on.room.you, x: 0, y: 0 });
  on.send({ t: 'fire', target: idle.room.you, x: 50, y: 0 });
  await on.until(() => on.errors.filter((e) => e === 'bad-shot').length === 2, 'tiri non validi');
  check('tiri fuori turno, su di sé e fuori mare rifiutati', true);

  // Riconnessione a metà partita.
  idle.ws.close();
  await on.until(() => on.events.some((e) => e.t === 'away'), 'disconnessione');
  await idle.connect(code);
  await on.until(() => on.events.some((e) => e.t === 'back'), 'ritorno');
  check('riconnessione con le proprie navi', (await idle.until(() => idle.me?.ships.length === fleet().length, 'navi')) && idle.room.phase === 'playing');

  const done = await playOut(cs);
  check('partita conclusa', done);
  const r = cs[0].room;
  check('vincitore unico e piazzamenti', r.players.map((p) => p.place).sort().join() === (mode === 2 ? '1,2' : '1,2,3'));
  check('navi avversarie mai rivelate prima di affondare', cs.every((c) => c.leaks === 0), cs.map((c) => c.leaks).join());
  check('bandiere diverse', new Set(r.players.map((p) => p.flag)).size === mode);
  const win = r.players.find((p) => p.id === r.winner);
  rushed.push(...r.players.map((p) => ({ nick: p.nick, points: p.points })));
  check('punti del vincitore', win.points === win.stats.hits * 10 + win.stats.sunk * 30 + (mode === 2 ? 100 : 150), String(win.points));

  for (const c of cs) c.send({ t: 'rematch' });
  await Promise.all(cs.map((c) => c.until(() => c.room.phase === 'lobby', 'rivincita')));
  check('rivincita: punteggio di stanza conservato', cs[0].room.players.some((p) => p.wins === 1 && p.total > 0));

  for (const c of cs) c.send({ t: 'fleet', ships: fleet(), ready: true });
  await Promise.all(cs.map((c) => c.until(() => c.room.phase === 'playing', 'seconda partita')));
  cs[0].send({ t: 'leave' });
  await cs[1].until(() => cs[1].events.some((e) => e.t === 'desert'), 'abbandono');
  check('abbandono gestito', mode === 2 ? cs[1].room.phase === 'over' : cs[1].room.phase === 'playing');
  for (const c of cs) c.ws.close();
}

/** Dieci tiri al ritmo delle animazioni, poi uno dei due si arrende: la partita vale per la classifica. */
async function paced() {
  const { code } = await post('/api/rooms', { mode: 2 });
  const cs = [0, 1].map((i) => new Client(`Calma ${i} ${RUN}`));
  for (const c of cs) await c.connect(code);
  await Promise.all(cs.map((c) => c.until(() => c.room?.players.length === 2, 'stanza piena')));
  for (const c of cs) c.send({ t: 'fleet', ships: fleet(), ready: true });
  await Promise.all(cs.map((c) => c.until(() => c.room.phase === 'playing', 'inizio')));
  // Il primo fa un centro e poi sbaglia, così hanno punti tutti e due. L'altro tira sempre a segno.
  const first = cs.find((c) => c.room.turn === c.room.you);
  const second = cs.find((c) => c !== first);
  const plan = [[first, 0], [first, 99], ...[0, 1, 2, 3, 4, 10, 11, 12].map((at) => [second, at])];
  for (const [c, at] of plan) {
    const seen = cs.map((q) => q.events.length);
    c.send({ t: 'fire', target: cs.find((q) => q !== c).room.you, x: at % 10, y: Math.floor(at / 10) });
    await Promise.all(cs.map((q, i) => q.until(() => q.events.length > seen[i], 'esito del tiro')));
    // Quanto dura l'animazione nel gioco, più un attimo per scegliere la casella.
    await sleep({ miss: 1800, hit: 2100, sunk: 4000 }[c.events.at(-1).result] + 300);
  }
  first.send({ t: 'leave' });
  await second.until(() => second.room.phase === 'over', 'fine per abbandono');
  check('partita al ritmo di una persona: dieci tiri e un vincitore', second.room.winner === second.room.you && second.room.players.every((p) => p.points > 0));
  results.push(...second.room.players.map((p) => ({ nick: p.nick, points: p.points })));
  await sleep(500);
  second.send({ t: 'leave' });
}

async function quick() {
  const [q1, q2] = [new Client('Rapido'), new Client('Veloce')];
  const a = await post('/api/quick', { mode: 2 });
  await q1.connect(a.code);
  await q1.until(() => q1.room, 'ingresso');
  await sleep(200);
  const b = await post('/api/quick', { mode: 2 });
  const small = await post('/api/quick', { mode: 2, side: 5 });
  check('partita veloce: chi cerca il mare piccolo va altrove', small.code !== a.code);
  check('partita veloce: stessa stanza', a.code === b.code, `${a.code} ${b.code}`);
  await q2.connect(b.code);
  await q2.until(() => q2.room?.players.length === 2, 'coppia');
  await sleep(200);
  const c = await post('/api/quick', { mode: 2 });
  check('stanza piena tolta dal porto', c.code !== a.code);
  q1.ws.close();
  q2.ws.close();
}

/** Molti giocatori cercano avversari nello stesso momento ed entrano con ritardi diversi. */
async function crowd(mode, n, side = 10) {
  const cs = Array.from({ length: n }, (_, i) => new Client(`Folla ${i}`));
  await Promise.all(cs.map(async (c) => {
    c.code = (await post('/api/quick', { mode, side })).code;
    await sleep(Math.random() * 1200);
    await c.connect(c.code);
    await c.until(() => c.room || c.closed, 'ingresso nella folla');
  }));
  await sleep(500);
  const sizes = {};
  for (const c of cs) sizes[c.code] = (sizes[c.code] ?? 0) + 1;
  check(`${n} insieme in ${mode}: nessuno respinto`, cs.every((c) => !c.errors.length && !c.closed), JSON.stringify(cs.map((c) => [c.code, c.errors])));
  check(`${n} insieme in ${mode}: stanze riempite`, Object.values(sizes).filter((k) => k === mode).length === Math.floor(n / mode), JSON.stringify(sizes));
  for (const c of cs) if (c.ws.readyState === 1) c.send({ t: 'leave' });
}

/** La chat arriva a tutta la stanza e solo a lei, e resta per chi rientra. */
async function chat() {
  const { code } = await post('/api/rooms', { mode: 3 });
  const [a, b, out] = [new Client('Loquace'), new Client('Silente'), new Client('Origliante')];
  await a.connect(code);
  await b.connect(code);
  await b.until(() => b.room?.players.length === 2, 'stanza');
  // Collegato ma senza essersi seduto: non deve leggere né scrivere.
  out.ws = new WebSocket(`${WS}/ws/${code}`);
  let heard = 0;
  out.ws.onmessage = () => heard++;
  await new Promise((r) => (out.ws.onopen = r));
  out.send({ t: 'chat', text: 'mi senti?' });
  a.send({ t: 'chat', text: '  Ciao <b>mare</b>\n' });
  await Promise.all([a, b].map((c) => c.until(() => c.chat.length === 1, 'primo messaggio')));
  check('messaggio ripulito e consegnato a entrambi', a.chat[0]?.text === 'Ciao <b>mare</b>' && b.chat[0]?.nick === 'Loquace');
  a.send({ t: 'chat', text: 'troppo presto' });
  b.send({ t: 'chat', text: 'x'.repeat(400) });
  await a.until(() => a.chat.length === 2, 'secondo messaggio');
  check('messaggi troppo vicini scartati, lunghi accorciati', a.chat[1].text === 'x'.repeat(140));
  b.ws.close();
  await sleep(200);
  b.chat = [];
  await b.connect(code);
  await b.until(() => b.chat.length === 2, 'conversazione al rientro');
  check('chi rientra ritrova la conversazione', b.chat[0].text === 'Ciao <b>mare</b>');

  const marks = (c, i = 0) => (c.chat[i].marks ?? []).map((m) => `${m.nick} ${m.id}`).join();
  const { n } = a.chat[0];
  out.send({ t: 'mark', n, id: 'cuore' });
  b.send({ t: 'mark', n, id: 'inventata' });
  b.send({ t: 'mark', n: 999, id: 'cuore' });
  await sleep(300);
  b.send({ t: 'mark', n, id: 'cuore' });
  await a.until(() => marks(a), 'reazione al messaggio');
  await b.until(() => marks(b), 'reazione al messaggio');
  check('reazione consegnata a entrambi, quelle non valide ignorate', marks(a) === 'Silente cuore' && marks(b) === marks(a), marks(a));
  await sleep(300);
  b.send({ t: 'mark', n, id: 'risata' });
  a.send({ t: 'mark', n, id: 'risata' });
  await a.until(() => marks(a).split(',').length === 2, 'seconda reazione');
  await sleep(300);
  check('una faccia diversa sostituisce la prima', !marks(a).includes('cuore') && marks(a).includes('Silente risata') && marks(a).includes('Loquace risata'), marks(a));
  b.send({ t: 'mark', n, id: 'risata' });
  await a.until(() => marks(a) === 'Loquace risata', 'reazione tolta');
  b.send({ t: 'emote', id: 'pomodoro' });
  await a.until(() => a.chat.length === 3, 'reazione nella conversazione');
  check('la reazione a tutti resta nella chat', a.chat[2].emote === 'pomodoro' && a.chat[2].nick === 'Silente' && a.chat[2].n === n + 2);
  b.ws.close();
  await sleep(200);
  b.chat = [];
  await b.connect(code);
  await b.until(() => b.chat.length === 3, 'reazioni al rientro');
  check('chi rientra ritrova le reazioni', marks(b) === 'Loquace risata' && b.chat[2].emote === 'pomodoro', marks(b));
  check('chi non è seduto non legge e non scrive', heard === 0 && !a.chat.some((l) => l.text === 'mi senti?'), String(heard));
  out.ws.close();
  b.send({ t: 'leave' });
  await a.until(() => a.room.players.length === 1, 'uscita');
  a.send({ t: 'addBot' });
  await a.until(() => a.room.players.length === 2, 'bot');
  // Il bot risponde a parole sette volte su dieci, altrimenti con una faccia sul messaggio.
  const faced = () => a.chat.some((l) => l.marks?.some((m) => m.nick !== 'Loquace' && m.nick !== 'Silente'));
  for (let i = 0; i < 2; i++) {
    a.send({ t: 'chat', text: 'Chi vince?' });
    await sleep(3100);
  }
  check('un bot risponde, a parole o con una faccia', a.chat.length > 5 || faced(), JSON.stringify(a.chat.slice(-3)));
  a.send({ t: 'leave' });
}

async function bots() {
  const solo = new Client('Solitario');
  await solo.connect((await post('/api/rooms', { mode: 3 })).code);
  await solo.until(() => solo.room, 'ingresso');
  solo.send({ t: 'addBot' });
  solo.send({ t: 'addBot' });
  await solo.until(() => solo.room.players.length === 3, 'bot');
  solo.send({ t: 'fleet', ships: fleet(), ready: true });
  await solo.until(() => solo.room.phase === 'playing', 'inizio con bot');
  if (solo.room.turn === solo.room.you) {
    const foe = solo.room.players.find((p) => p.bot);
    solo.send({ t: 'fire', target: foe.id, x: 9, y: 9 });
  }
  check('il bot spara', await solo.until(() => solo.events.some((e) => e.t === 'shot' && e.by !== solo.room.you), 'tiro del bot', 15000));
  check('con i bot la partita non vale per la classifica', solo.room.ranked === false);
  solo.ws.close();

  const sailor = new Client('c4zz0ne');
  await sailor.connect((await post('/api/rooms', { mode: 2 })).code);
  await sailor.until(() => sailor.me, 'ingresso con un nome volgare');
  check('un nome volgare viene cambiato', sailor.me.nick !== 'c4zz0ne' && /^[A-Z]/.test(sailor.me.nick), sailor.me.nick);
  sailor.send({ t: 'leave' });

  const ghost = new Client('Fantasma');
  await ghost.connect('TONNO-000');
  await ghost.until(() => ghost.closed, 'chiusura');
  check('stanza inesistente', ghost.errors[0] === 'no-room');
}

/** Due giocatori con la nave da cinque dello stile richiesto: decide la mossa speciale. */
async function duel(a, b) {
  const { code } = await post('/api/rooms', { mode: 2 });
  const cs = [new Client(`Mossa ${a}`), new Client(`Mossa ${b}`)];
  for (const c of cs) await c.connect(code);
  await Promise.all(cs.map((c) => c.until(() => c.room?.players.length === 2, 'stanza piena')));
  cs[1].send({ t: 'rules', moves: false, best: 3 });
  cs[0].send({ t: 'rules', moves: true, best: 3 });
  await cs[1].until(() => cs[1].room.best === 3, 'regole');
  check(`${a}: le regole le sceglie solo chi ha aperto la stanza`, cs[1].room.moves === true);
  [a, b].forEach((style, i) => cs[i].send({ t: 'fleet', ready: true, ships: fleet().map((s) => (s.kind === 'ammiraglia' ? { ...s, style } : s)) }));
  await Promise.all(cs.map((c) => c.until(() => c.room.phase === 'playing', 'inizio')));
  const act = async (c, m) => {
    const seen = cs.map((q) => q.events.length);
    c.send(m);
    await Promise.all(cs.map((q, i) => q.until(() => q.events.length > seen[i], `esito di ${m.t}`)));
    return cs.map((q, i) => q.events.slice(seen[i]));
  };
  const miss = (c) => {
    const foe = cs.find((q) => q !== c).room.you;
    const at = c.room.players.find((p) => p.id === foe).shots.lastIndexOf('.');
    return act(c, { t: 'fire', target: foe, x: at % 10, y: Math.floor(at / 10) });
  };
  const turn = (c) => c.room.turn === c.room.you;
  // Si abbandona, non si chiude e basta: altrimenti il server continua da solo e la partita finisce in classifica.
  const end = async () => {
    for (const c of cs) check(`${c.nick}: niente di segreto al browser`, !c.leaks);
    cs[0].send({ t: 'leave' });
    await cs[1].until(() => cs[1].room.phase === 'over', 'fine per abbandono');
    cs[1].send({ t: 'leave' });
  };
  // Tocca prima al primo: se il server ha scelto l'altro, quello spara in acqua.
  if (!turn(cs[0])) await miss(cs[1]);
  return { a: cs[0], b: cs[1], act, miss, turn, end };
}

/** Le sei mosse speciali, con meno di dieci tiri per partita: così si possono provare anche sul sito vero. */
async function moves() {
  const one = async () => {
    const { a, b, act, miss, turn, end } = await duel('marina', 'galattica');
    const [mine, theirs] = await act(a, { t: 'move', target: b.room.you, x: 1, y: 1 });
    check('sonar: tre navi nel quadrato, l’altro non legge la risposta', mine[0].ships === 3 && theirs[0].ships === undefined && turn(a), JSON.stringify([mine, theirs]));
    a.send({ t: 'move', target: b.room.you, x: 5, y: 5 });
    await a.until(() => a.errors.includes('bad-move'), 'seconda mossa');
    check('una mossa sola per partita', true);
    await miss(a);
    await act(b, { t: 'move', target: a.room.you });
    const [seen] = await miss(b);
    check('raggio: l’avversario salta il turno', seen.some((e) => e.t === 'skip' && e.id === a.room.you) && turn(b), JSON.stringify(seen));
    await end();
  };
  const two = async () => {
    const { a, b, act, miss, turn, end } = await duel('pirati', 'paperelle');
    const [chain] = await act(a, { t: 'move', target: b.room.you, x: 1, y: 0, vertical: false });
    check('catena: tre caselle a segno e tocca ancora', chain.filter((e) => e.t === 'shot' && e.chain && e.result === 'hit').length === 3 && turn(a), JSON.stringify(chain));
    await miss(a);
    let told = 0;
    a.onsync = () => told++;
    b.send({ t: 'move', x: 8, y: 7 });
    await b.until(() => b.me.decoy === 78, 'papera in acqua');
    await sleep(300);
    a.onsync = null;
    check('esca: chi gioca contro non sa che c’è', !told && !JSON.stringify(a.room).includes('"decoy":78') && a.room.players.every((p) => p.id === a.room.you || !p.move));
    await miss(b);
    const [hunter, owner] = await act(a, { t: 'fire', target: b.room.you, x: 8, y: 7 });
    check('esca: sembra una nave colpita', hunter[0].result === 'hit' && hunter[0].decoy === undefined && owner[0].decoy === true && turn(a), JSON.stringify([hunter, owner]));
    await end();
  };
  const three = async () => {
    const { a, b, act, miss, turn, end } = await duel('serenissima', 'buffet');
    await miss(a);
    await miss(b);
    const before = b.room.players.find((p) => p.id === a.room.you).shots;
    const [, seen] = await act(a, { t: 'move', kind: 'motovedetta', x: 6, y: 8, vertical: false });
    const after = b.room.players.find((p) => p.id === a.room.you).shots;
    check('marea: nave spostata e segni cancellati', a.me.ships.some((s) => s.kind === 'motovedetta' && s.x === 6 && s.y === 8) && before.includes('o') && !after.includes('o') && turn(a), `${before} ${after}`);
    check('marea: l’altro non sa quale nave né dove', seen[0].x === undefined && !JSON.stringify(seen).includes('motovedetta'), JSON.stringify(seen));
    await miss(a);
    await act(b, { t: 'move', target: a.room.you, x: 0, y: 0 });
    await miss(b);
    await miss(b);
    check('abbuffata: due tiri a vuoto senza perdere il turno', turn(b) && b.room.spare === 0, String(b.room.spare));
    await miss(b);
    check('abbuffata: poi il turno passa', turn(a));
    await end();
  };
  await Promise.all([one(), two(), three()]);
}

// Le parti non dipendono l'una dall'altra: girano insieme. Il secondo argomento ne sceglie alcune, per esempio «folla,bot».
const PARTS = {
  '1v1': () => match(2),
  '1v1v1': () => match(3),
  piccolo: () => match(2, 5),
  piccolo3: () => match(3, 5),
  calma: paced,
  veloce: async () => {
    await quick();
    await crowd(2, 5);
  },
  folla: () => crowd(3, 7),
  bot: bots,
  raffica: flood,
  chat,
  mosse: moves,
};
const chosen = process.argv[3]?.split(',') ?? Object.keys(PARTS);
await Promise.all(chosen.map((name) => part.run(name, PARTS[name])));

// Senza partite complete non c'è niente da cercare in classifica.
if (rushed.length || results.length) {
  const { rows } = await (await fetch(BASE + '/api/leaderboard')).json();
  const extra = JSON.stringify({ rushed, results, rows });
  check('classifica: le partite a raffica non ci sono', !rushed.some((p) => rows.some((r) => r.nick === p.nick)), extra);
  // La classifica mostra i primi venti: chi ha meno punti dell'ultimo può mancare.
  const missing = results.filter((p) => !rows.some((r) => r.nick === p.nick && r.points === p.points) && !(rows.length === 20 && p.points <= rows[19].points));
  check('classifica: la partita al ritmo di una persona c’è', !missing.length, extra);
  check('classifica: nessuno a zero punti', rows.every((r) => r.points > 0), JSON.stringify(rows));
  check('classifica ordinata e senza dati riservati', rows.every((r, i) => !i || rows[i - 1].points >= r.points) && !JSON.stringify(rows).includes('lid'), JSON.stringify(rows));
}

console.log(failures ? `\n${failures} verifiche fallite` : '\nTutte le verifiche superate');
process.exit(failures ? 1 : 0);
