import { DurableObject } from 'cloudflare:workers';
import type { Mode, Side } from '../shared/types';
import type { Env } from './index';

const WORDS = (
  'ACCIUGA ALGA ANCORA ARAGOSTA BALENA BOA BRANZINO CALAMARO CANOTTO COZZA DELFINO FARO GABBIANO GAMBERO ' +
  'GONDOLA GRANCHIO LAGUNA MAREA MEDUSA MOLO NASELLO ORATA PAGURO PAPERA PEDALO PINNA POLPO REMO RICCIO ' +
  'SALVAGENTE SARDINA SCOGLIO SEPPIA SGOMBRO SIRENA SPRITZ SQUALO TONNO TRIGLIA VELA VONGOLA ZATTERA'
)
  .split(' ')
  .filter((w) => w.length <= 9);

/** Una stanza pubblica in attesa scade se non dà più notizie di sé. */
const STALE_MS = 10 * 60_000;
/** Per quanto si tiene il posto a chi è stato mandato in una stanza e non è ancora entrato. */
const HOLD_MS = 8_000;
/** Posti liberi di una stanza, tolti quelli già promessi. */
const SEATS = 'free - (SELECT COUNT(*) FROM held WHERE held.code = waiting.code) AS seats';

/** Il porto: crea le stanze e tiene l'elenco di quelle pubbliche con posti liberi. */
export class Port extends DurableObject<Env> {
  private line: Promise<unknown> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS waiting (code TEXT PRIMARY KEY, mode INTEGER, free INTEGER, seen INTEGER)',
    );
    // Le stanze in attesa salvate prima del mare piccolo hanno tutte dieci caselle per lato.
    if (!ctx.storage.sql.exec<{ name: string }>('PRAGMA table_info(waiting)').toArray().some((c) => c.name === 'side')) {
      ctx.storage.sql.exec('ALTER TABLE waiting ADD COLUMN side INTEGER NOT NULL DEFAULT 10');
    }
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS held (code TEXT, until INTEGER)');
  }

  /** Una richiesta alla volta: due arrivi nello stesso istante devono finire nella stessa stanza. */
  quick(mode: Mode, side: Side): Promise<string> {
    const next = this.line.then(() => this.assign(mode, side));
    this.line = next.catch(() => {});
    return next;
  }

  private async assign(mode: Mode, side: Side): Promise<string> {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    sql.exec('DELETE FROM waiting WHERE seen < ?', now - STALE_MS);
    sql.exec('DELETE FROM held WHERE until < ?', now);
    let code = '';
    while (!code) {
      const row = sql.exec<{ code: string }>(`SELECT code, ${SEATS} FROM waiting WHERE mode = ? AND side = ? AND seats > 0 ORDER BY seats, seen LIMIT 1`, mode, side).toArray()[0];
      if (!row) break;
      // Il conto dei posti lo decide la stanza: quello scritto qui può essere vecchio.
      this.report(row.code, mode, side, await this.env.ROOMS.getByName(row.code).openSeats());
      if (sql.exec(`SELECT ${SEATS} FROM waiting WHERE code = ? AND seats > 0`, row.code).toArray().length) code = row.code;
    }
    code ||= await this.create(mode, side, true, true);
    sql.exec('INSERT INTO held (code, until) VALUES (?, ?)', code, now + HOLD_MS);
    return code;
  }

  async create(mode: Mode, side: Side, open: boolean, again: boolean): Promise<string> {
    for (;;) {
      const word = WORDS[Math.floor(Math.random() * WORDS.length)];
      const code = `${word}-${100 + Math.floor(Math.random() * 900)}`;
      if (await this.env.ROOMS.getByName(code).init(code, mode, side, open, again)) {
        if (open) this.report(code, mode, side, mode);
        return code;
      }
    }
  }

  /** La stanza comunica i posti liberi davvero. Chi è appena entrato libera la sua prenotazione. */
  report(code: string, mode: Mode, side: Side, free: number): void {
    const sql = this.ctx.storage.sql;
    if (free <= 0) {
      sql.exec('DELETE FROM waiting WHERE code = ?', code);
      sql.exec('DELETE FROM held WHERE code = ?', code);
      return;
    }
    const before = sql.exec<{ free: number }>('SELECT free FROM waiting WHERE code = ?', code).toArray()[0]?.free ?? free;
    if (before > free) {
      sql.exec(
        'DELETE FROM held WHERE rowid IN (SELECT rowid FROM held WHERE code = ? ORDER BY until LIMIT ?)',
        code, before - free,
      );
    }
    sql.exec('INSERT OR REPLACE INTO waiting (code, mode, side, free, seen) VALUES (?, ?, ?, ?, ?)', code, mode, side, free, Date.now());
  }
}
