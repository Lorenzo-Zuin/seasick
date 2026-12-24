import type { GameEvent, Held, MoveId, Side } from '../shared/types';

type Move = Extract<GameEvent, { t: 'move' }>;

interface Info {
  name: string;
  /** Cosa fa, in una frase. */
  what: string;
  /** Cosa fare adesso, dopo aver premuto il pulsante. */
  how: string;
  /** Pulsante di conferma. {c} casella, {b} avversario. */
  go: string;
  icon: string;
}

const icon = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const MOVES: Record<MoveId, Info> = {
  sonar: {
    name: 'Sonar', what: 'Dice quante navi ci sono in un quadrato di nove caselle. Poi spari.', how: 'Scegli dove ascoltare.', go: 'Ascolta in {c}',
    icon: icon('<circle class="dot" cx="12" cy="17" r="2"/><path d="M8 13.5a5.6 5.6 0 0 1 8 0M5 10.5a9.9 9.9 0 0 1 14 0M2.5 7a14 14 0 0 1 19 0"/>'),
  },
  catena: {
    name: 'Palla incatenata', what: 'Colpisce tre caselle in fila con un tiro solo.', how: 'Scegli la casella in mezzo alla fila.', go: 'Fuoco in {c}!',
    icon: icon('<circle class="dot" cx="5" cy="17.5" r="3.4"/><circle class="dot" cx="19" cy="6.5" r="3.4"/><path d="M8.5 14.8l1.8-1.4M11.2 12.7l1.7-1.4M13.8 10.6l1.8-1.4"/>'),
  },
  esca: {
    name: 'Papera esca', what: 'Sta nel tuo mare e se la colpiscono sembra una nave. Chi la scopre salta un turno.', how: 'Scegli una casella libera nel tuo mare.', go: 'Papera in {c}',
    icon: icon('<path d="M4 13c0 4 3.5 6.5 8 6.5s8-2.5 8-6c0-1-.5-2-1.5-2-1.5 0-2 1.5-4 1.5-1.5 0-1.5-1-1-2.5A4 4 0 1 0 6 8.5L3.5 10 6 11"/><circle class="dot" cx="9" cy="7.7" r="1.1"/>'),
  },
  marea: {
    name: 'Acqua alta', what: 'Sposti una nave senza colpi e la marea cancella fino a dodici tiri a vuoto dal tuo mare. Poi spari.', how: 'Trascina una nave senza colpi, cliccala per girarla.', go: 'Alza la marea',
    icon: icon('<path d="M2.5 18c2 0 2 1.5 4.7 1.5S10 18 12 18s2 1.5 4.7 1.5S19.5 18 21.5 18M2.5 13.5c2 0 2 1.5 4.7 1.5s2.8-1.5 4.8-1.5 2 1.5 4.7 1.5 2.8-1.5 4.8-1.5M12 10V3M8.5 6L12 2.8 15.5 6"/>'),
  },
  raggio: {
    name: 'Raggio traente', what: 'Un avversario salta il prossimo turno. Poi spari.', how: '{b} salterà il prossimo turno.', go: 'Blocca {b}',
    icon: icon('<ellipse cx="12" cy="8" rx="9" ry="3.2"/><path d="M8 5.5a4 3.5 0 0 1 8 0M8.5 13L6 21M15.5 13l2.5 8M12 13.5V17M12 19.5v1.5"/>'),
  },
  abbuffata: {
    name: 'Abbuffata', what: 'Se questo tiro va a segno, ne hai altri due anche a vuoto.', how: 'Scegli la casella. Se colpisci, hai altri due tiri.', go: 'A tavola in {c}!',
    icon: icon('<path d="M7 3v18M4 3v4.5a3 3 0 0 0 6 0V3M17 21v-7.5M17 13.5c-2.5 0-3-2.5-3-5S15.5 3 17 3z"/>'),
  },
};

/** Nel mare piccolo la marea porta via meno segni. */
export const whatOf = (id: MoveId, side: Side): string => (side === 5 ? MOVES[id].what.replace('dodici', 'quattro') : MOVES[id].what);

const fill = (text: string, vars: Record<string, string>) => text.replace(/\{(\w)\}/g, (_, k: string) => vars[k] ?? '');
export const goText = (id: MoveId, vars: Record<string, string>): string => fill(MOVES[id].go, vars);
export const howText = (id: MoveId, vars: Record<string, string>): string => fill(MOVES[id].how, vars);

/** Scritta da fumetto sopra il mare. */
export function shoutOf(ev: Move): string {
  if (ev.id === 'sonar') return ev.ships === undefined ? 'PING!' : ev.ships === 0 ? 'NIENTE!' : ev.ships === 1 ? '1 NAVE!' : `${ev.ships} NAVI!`;
  return { marea: 'ACQUA ALTA!', raggio: 'PRESO!', abbuffata: 'GNAM!', esca: '', catena: '' }[ev.id];
}

type Who = 'mine' | 'onMe' | 'other';
/** Frasi del telecronista. {a} usa la mossa, {b} la subisce. */
const TOLD: Record<Exclude<MoveId, 'catena'>, Record<Who, string>> = {
  sonar: { mine: '', onMe: '{a} ti ascolta con il sonar. Tutti zitti a bordo.', other: '{a} ascolta il mare di {b} con il sonar.' },
  esca: { mine: 'Papera in acqua. Adesso fai finta di niente.', onMe: '', other: '' },
  marea: { mine: 'Nave spostata e segni cancellati. Grazie, marea.', onMe: '', other: 'Acqua alta per {a}: una nave ha cambiato posto e qualche segno è sparito.' },
  raggio: { mine: '{b} è nel raggio: salterà un turno.', onMe: '{a} ti ha preso con il raggio traente: salterai un turno.', other: '{a} blocca {b} con il raggio traente.' },
  abbuffata: { mine: 'A tavola! Se colpisci, altri due tiri.', onMe: '{a} ha una gran fame: se colpisce, spara altre due volte.', other: '{a} ha una gran fame: se colpisce {b}, spara altre due volte.' },
};

export function tell(ev: Move, who: Who, vars: Record<string, string>): string {
  if (ev.id === 'catena') return '';
  if (ev.id === 'sonar' && who === 'mine') {
    return ev.ships === 0 ? 'Solo bollicine: in quel quadrato non c’è niente.' : ev.ships === 1 ? 'Bip! In quel quadrato c’è una nave.' : `Bip bip! In quel quadrato ci sono ${ev.ships} navi.`;
  }
  return fill(TOLD[ev.id][who], vars);
}

export function chainText(hits: number, who: Who, vars: Record<string, string>): string {
  const n = Math.min(hits, 2);
  return fill({
    mine: ['Spruzzi e nessun danno. La catena però era bella.', 'Palla incatenata a segno!', `Palla incatenata: ${hits} colpi a segno!`],
    onMe: ['La palla incatenata di {a} fa il bagno accanto alle tue navi.', '{a} ti ha preso con la palla incatenata.', `{a} ti ha preso ${hits} volte con la palla incatenata.`],
    other: ['La palla incatenata di {a} fa il bagno nel mare di {b}.', '{a} prende {b} con la palla incatenata.', `{a} prende {b} ${hits} volte con la palla incatenata.`],
  }[who][n], vars);
}

export const quackText = (who: Who, vars: Record<string, string>): string =>
  fill({
    mine: 'Era una papera esca! Ridi così tanto che salterai un turno.',
    onMe: '{a} dava la caccia alla tua papera. Dal ridere salterà un turno.',
    other: '{a} dava la caccia a una papera di {b}. Dal ridere salterà un turno.',
  }[who], vars);

export const skipText = (why: Held, me: boolean, nick: string): string =>
  why === 'raggio'
    ? me ? 'Sei nel raggio traente: questo turno lo guardi da lassù.' : `${nick} è nel raggio traente e salta il turno.`
    : me ? 'Stai ancora ridendo per la papera: salti il turno.' : `${nick} ride ancora per la papera e salta il turno.`;
