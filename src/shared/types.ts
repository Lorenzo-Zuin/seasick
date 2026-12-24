export type Mode = 2 | 3;
/** Caselle per lato del mare. */
export type Side = 5 | 10;
export type Phase = 'lobby' | 'playing' | 'over';

export type Kind =
  | 'ammiraglia' | 'corazzata' | 'incrociatore' | 'sottomarino' | 'fregata'
  | 'motovedetta' | 'rimorchiatore' | 'scialuppa' | 'canotto';
export type StyleId = 'marina' | 'pirati' | 'paperelle' | 'serenissima' | 'galattica' | 'buffet';
/** Mossa speciale: una per partita, decisa dallo stile della nave più lunga. */
export type MoveId = 'sonar' | 'catena' | 'esca' | 'marea' | 'raggio' | 'abbuffata';

export interface Ship {
  kind: Kind;
  /** Cella di prua: colonna (0-9) e riga (0-9). */
  x: number;
  y: number;
  vertical: boolean;
  style: StyleId;
}

export type ShotResult = 'miss' | 'hit' | 'sunk';

/** Perché si salta un turno: il raggio traente, oppure la caccia a una papera esca. */
export type Held = 'raggio' | 'esca';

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
      /** Una delle caselle della palla incatenata: si mostrano tutte insieme. */
      chain?: boolean;
      /** Era la papera esca. Lo sa solo chi l'ha messa in acqua. */
      decoy?: boolean;
      /** Casella della papera scoperta con questo tiro. */
      quack?: number;
    }
  | {
      t: 'move';
      by: string;
      id: MoveId;
      target?: string;
      x?: number;
      y?: number;
      vertical?: boolean;
      /** Navi sentite dal sonar. Lo sa solo chi l'ha usato. */
      ships?: number;
    }
  | { t: 'skip'; id: string; nick: string; why: Held }
  /** Chi ha aperto la stanza ha cambiato le regole. */
  | { t: 'rules' }
  | { t: 'join' | 'left' | 'away' | 'back' | 'desert'; id: string; nick: string }
  | { t: 'start' }
  | { t: 'over'; winner: string };

export interface Stats {
  fired: number;
  hits: number;
  sunk: number;
}

/** Vittorie necessarie: (best + 1) / 2. */
export type Best = 1 | 3 | 5;

/** Risposta del sonar: quante navi ci sono nel quadrato di tre caselle per lato attorno a x, y. */
export interface Echo {
  target: string;
  x: number;
  y: number;
  ships: number;
}

/** Il centro più improbabile della partita. */
export interface Lucky {
  by: string;
  to: string;
  x: number;
  y: number;
  kind: Kind;
  style: StyleId;
  /** Una probabilità su… */
  odds: number;
}

export interface PlayerView {
  id: string;
  nick: string;
  flag: number;
  bot: boolean;
  connected: boolean;
  ready: boolean;
  out: boolean;
  /** 100 caratteri: '.' ignoto, 'o' acqua, 'x' colpito, '#' affondato, 'q' papera esca scoperta, ' ' fuori dal mare piccolo. */
  shots: string;
  afloat: Kind[];
  /** Le proprie navi, oppure quelle affondate degli altri; tutte a fine partita. */
  ships: Ship[];
  stats: Stats;
  points: number;
  total: number;
  wins: number;
  place: number;
  /** Partite vinte in questa serie. */
  sets: number;
  /** Mossa speciale: la propria, oppure quella di un altro dopo che l'ha usata davanti a tutti. */
  move: MoveId | null;
  moved: boolean;
  /** Salterà il prossimo turno. */
  held: Held | null;
  /** Casella della propria papera esca; a fine partita anche quella degli altri. */
  decoy: number | null;
}

export interface RoomView {
  code: string;
  mode: Mode;
  side: Side;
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
  /** Si gioca con le mosse speciali. */
  moves: boolean;
  best: Best;
  /** Chi ha vinto la serie. */
  champion: string | null;
  /** Tiri di scorta rimasti a chi sta giocando, dopo un'abbuffata. */
  spare: number;
  echo: Echo | null;
  lucky: Lucky | null;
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
  /** La mossa la decide la nave più lunga; servono solo i dati che riguardano quella. */
  | { t: 'move'; target?: string; x?: number; y?: number; vertical?: boolean; kind?: Kind }
  | { t: 'rules'; moves: boolean; best: Best }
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

export type ErrorCode = 'no-room' | 'full' | 'bad-fleet' | 'not-your-turn' | 'bad-shot' | 'bad-move' | 'replaced';

export interface ScoreRow {
  nick: string;
  points: number;
  wins: number;
  matches: number;
}
