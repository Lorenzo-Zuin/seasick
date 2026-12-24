import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown, readonly env: unknown) {} } }));
const { DAY_MAX, Scores } = await import('../src/server/scores');

/** La classifica vera, sopra un SQLite in memoria. */
function open() {
  const db = new DatabaseSync(':memory:');
  let alarm: number | null = null;
  const exec = (q: string, ...v: SQLInputValue[]) => {
    const rows = db.prepare(q).all(...v);
    return { toArray: () => rows, one: () => rows[0] };
  };
  const ctx = { storage: { sql: { exec }, getAlarm: async () => alarm, setAlarm: async (t: number) => void (alarm = t) } };
  return new Scores(ctx as never, {} as never);
}
const entry = (lid: string, nick = lid) => ({ lid, nick, points: 10, won: true });

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00Z') }));
afterEach(() => void vi.useRealTimers());

describe('partite valide al giorno', () => {
  it('oltre il tetto le partite di un giocatore non contano più, quelle degli altri sì', async () => {
    const s = open();
    for (let i = 0; i < DAY_MAX + 5; i++) await s.add([entry('anna'), entry(`avversario ${i}`)]);
    const { rows } = s.top();
    expect(rows[0]).toEqual({ nick: 'anna', points: DAY_MAX * 10, wins: DAY_MAX, matches: DAY_MAX });
    await s.add([entry('anna'), entry('bruno')]);
    await s.add([entry('anna'), entry('bruno')]);
    expect(s.top().rows.slice(0, 2)).toMatchObject([{ nick: 'anna', matches: DAY_MAX }, { nick: 'bruno', matches: 2 }]);
  });

  it('cambiare nome non serve: il tetto vale per la persona', async () => {
    const s = open();
    for (let i = 0; i < DAY_MAX + 5; i++) await s.add([entry('anna', `Anna ${i % 3}`)]);
    expect(s.top().rows.reduce((n, r) => n + r.matches, 0)).toBe(DAY_MAX);
  });

  it('a mezzanotte, ora italiana, si riparte', async () => {
    const s = open();
    for (let i = 0; i < DAY_MAX + 1; i++) await s.add([entry('anna')]);
    vi.setSystemTime(new Date('2026-12-23T23:00:01Z'));
    await s.add([entry('anna')]);
    expect(s.top().rows).toEqual([{ nick: 'anna', points: 10, wins: 1, matches: 1 }]);
  });
});
