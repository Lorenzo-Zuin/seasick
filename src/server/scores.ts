import { DurableObject } from 'cloudflare:workers';
import type { ScoreRow } from '../shared/types';
import { rude } from '../shared/names';
import type { Env } from './index';

export interface ScoreEntry {
  lid: string;
  nick: string;
  points: number;
  won: boolean;
}

const day = (at = Date.now()): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date(at));

/** Classifica del giorno: a mezzanotte (ora italiana) si cancella tutto. */
export class Scores extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS scores (
        day TEXT, lid TEXT, nick TEXT, points INTEGER, wins INTEGER, matches INTEGER,
        PRIMARY KEY (day, lid, nick))`,
    );
  }

  async add(entries: ScoreEntry[]): Promise<void> {
    this.purge();
    for (const e of entries) {
      this.ctx.storage.sql.exec(
        `INSERT INTO scores VALUES (?, ?, ?, ?, ?, 1)
         ON CONFLICT (day, lid, nick) DO UPDATE SET
           points = points + excluded.points, wins = wins + excluded.wins, matches = matches + 1`,
        day(), e.lid, e.nick, e.points, e.won ? 1 : 0,
      );
    }
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 3_600_000);
  }

  top(): { rows: ScoreRow[] } {
    const rows = this.ctx.storage.sql
      .exec<ScoreRow & Record<string, SqlStorageValue>>(
        'SELECT nick, points, wins, matches FROM scores WHERE day = ? ORDER BY points DESC, wins DESC, matches LIMIT 200',
        day(),
      )
      .toArray();
    // Il controllo vale anche per i nomi salvati prima di una parola aggiunta all'elenco.
    return { rows: rows.filter((r) => !rude(r.nick)).slice(0, 20) };
  }

  async alarm(): Promise<void> {
    this.purge();
    const left = this.ctx.storage.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores').one().n;
    if (left) await this.ctx.storage.setAlarm(Date.now() + 3_600_000);
  }

  private purge(): void {
    this.ctx.storage.sql.exec('DELETE FROM scores WHERE day <> ?', day());
  }
}
