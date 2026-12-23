export type Mode = 2 | 3;
export type Phase = 'lobby' | 'playing' | 'over';

export type Kind =
  | 'ammiraglia' | 'corazzata' | 'incrociatore' | 'sottomarino' | 'fregata'
  | 'motovedetta' | 'rimorchiatore' | 'scialuppa' | 'canotto';
export type StyleId = 'marina' | 'pirati' | 'paperelle' | 'serenissima' | 'galattica' | 'buffet';

export interface Ship {
  kind: Kind;
  /** Cella di prua: colonna (0-9) e riga (0-9). */
  x: number;
  y: number;
  vertical: boolean;
  style: StyleId;
}

export type ShotResult = 'miss' | 'hit' | 'sunk';

export type GameEvent =
  | {
      t: 'shot';
      by: string;
      target: string;
      x: number;
      y: number;
      result: ShotResult;
      /** Nave affondata, presente solo con result = 'sunk'. */
      kind?: Kind;
      /** Nave che ha sparato: decide il proiettile. */
      from: Kind;
      style: StyleId;
      /** Tiro deciso dal server perché il tempo è scaduto. */
      auto?: boolean;
      /** Il bersaglio non ha più navi. */
      out?: boolean;
      hitStreak: number;
      missStreak: number;
      first?: boolean;
    }
  | { t: 'join' | 'left' | 'away' | 'back' | 'desert'; id: string; nick: string }
  | { t: 'start' }
  | { t: 'over'; winner: string };

export interface Stats {
  fired: number;
  hits: number;
  sunk: number;
}

export interface PlayerView {
  id: string;
  nick: string;
  flag: number;
  bot: boolean;
  connected: boolean;
  ready: boolean;
  out: boolean;
  /** 100 caratteri: '.' ignoto, 'o' acqua, 'x' colpito, '#' affondato. */
  shots: string;
  afloat: Kind[];
  /** Le proprie navi, oppure quelle affondate degli altri; tutte a fine partita. */
  ships: Ship[];
  stats: Stats;
  points: number;
  total: number;
  wins: number;
  place: number;
}

export interface RoomView {
  code: string;
  mode: Mode;
  open: boolean;
  again: boolean;
  phase: Phase;
  you: string;
  host: string;
  players: PlayerView[];
  turn: string | null;
  /** Millisecondi rimasti alla scadenza (posizionamento o turno), 0 se non c'è. */
  msLeft: number;
  winner: string | null;
  match: number;
  /** La partita vale per la classifica del giorno (nessun bot). */
  ranked: boolean;
}

/** Un messaggio della stanza. Il nome resta scritto anche se poi chi l'ha mandato se ne va. */
export interface ChatLine {
  /** Numero progressivo nella stanza: serve a dire a quale messaggio si reagisce. */
  n: number;
  by: string;
  nick: string;
  flag: number;
  /** Vuoto quando il messaggio è una reazione mandata a tutti. */
  text: string;
  emote?: string;
  marks?: Mark[];
}

/** Reazione a un messaggio. Ognuno ne ha una sola per messaggio. */
export interface Mark {
  by: string;
  nick: string;
  id: string;
}

export type ClientMsg =
  | { t: 'join'; token: string; lid: string; nick: string }
  | { t: 'fleet'; ships: Ship[]; ready: boolean }
  | { t: 'fire'; target: string; x: number; y: number }
  | { t: 'emote'; id: string }
  | { t: 'egg'; id: string }
  | { t: 'chat'; text: string }
  | { t: 'mark'; n: number; id: string }
  | { t: 'addBot' }
  | { t: 'dropBot'; id: string }
  | { t: 'rematch' }
  | { t: 'leave' };

export type ServerMsg =
  | { t: 'sync'; room: RoomView; ev: GameEvent[] }
  | { t: 'emote'; by: string; id: string }
  | { t: 'egg'; by: string; id: string }
  | { t: 'chat'; line: ChatLine }
  /** Tutte le reazioni rimaste sul messaggio n. */
  | { t: 'mark'; n: number; marks: Mark[] }
  /** Tutta la conversazione, mandata a chi entra o rientra. */
  | { t: 'chatlog'; lines: ChatLine[] }
  | { t: 'error'; code: ErrorCode };

export type ErrorCode = 'no-room' | 'full' | 'bad-fleet' | 'not-your-turn' | 'bad-shot' | 'replaced';

export interface ScoreRow {
  nick: string;
  points: number;
  wins: number;
  matches: number;
}
