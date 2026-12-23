import { describe, expect, it } from 'vitest';
import {
  CELLS, FLEET, STYLES, afloat, botAim, cellIndex, cleanChat, cleanNick, parseFleet, randomFleet, resolveShot, shipCells,
} from '../src/shared/rules';

const empty = '.'.repeat(CELLS);
const line = () => FLEET.map(({ kind }, i) => ({ kind, x: 0, y: i, vertical: false, style: STYLES[i % STYLES.length] }));

describe('flotta', () => {
  it('genera flotte casuali sempre valide', () => {
    for (let i = 0; i < 500; i++) {
      const fleet = randomFleet();
      expect(parseFleet(fleet)).toEqual(fleet);
      expect(new Set(fleet.flatMap(shipCells)).size).toBe(24);
    }
  });

  it('accetta stili misti nella stessa flotta', () => {
    expect(new Set(parseFleet(line())!.map((s) => s.style)).size).toBe(STYLES.length);
  });

  it('rifiuta flotte truccate', () => {
    const bad = (change: (f: any[]) => unknown) => {
      const f: any[] = line();
      return parseFleet(change(f) ?? f);
    };
    expect(bad((f) => { f[1].y = 0; })).toBeNull();
    expect(bad((f) => { f[0].x = 6; })).toBeNull();
    expect(bad((f) => { f[0].x = -1; })).toBeNull();
    expect(bad((f) => { f[0].x = 0.5; })).toBeNull();
    expect(bad((f) => { f[0].style = 'invisibile'; })).toBeNull();
    expect(bad((f) => { f[0].kind = 'motovedetta'; })).toBeNull();
    expect(bad((f) => f.slice(1))).toBeNull();
    expect(bad(() => 'ciao')).toBeNull();
    expect(bad(() => FLEET.map(() => null))).toBeNull();
  });
});

describe('tiri', () => {
  it('acqua, colpito, affondato', () => {
    const ships = line();
    let r = resolveShot(ships, empty, 9, 9)!;
    expect(r.result).toBe('miss');
    r = resolveShot(ships, r.shots, 0, 5)!;
    expect(r.result).toBe('hit');
    r = resolveShot(ships, r.shots, 1, 5)!;
    expect(r.result).toBe('sunk');
    expect(r.ship!.kind).toBe('motovedetta');
    expect(r.shots[cellIndex(0, 5)] + r.shots[cellIndex(1, 5)]).toBe('##');
    expect(afloat(ships, r.shots)).toHaveLength(FLEET.length - 1);
    // Le navi da una casella affondano al primo colpo.
    r = resolveShot(ships, r.shots, 0, 7)!;
    expect(r.result).toBe('sunk');
    expect(r.ship!.kind).toBe('scialuppa');
  });

  it('rifiuta caselle già colpite o fuori dal mare', () => {
    const shots = resolveShot(line(), empty, 3, 3)!.shots;
    expect(resolveShot(line(), shots, 3, 3)).toBeNull();
    expect(resolveShot(line(), empty, 10, 0)).toBeNull();
    expect(resolveShot(line(), empty, 0, -1)).toBeNull();
  });
});

describe('bot', () => {
  it('finisce sempre la partita senza ripetere caselle', () => {
    for (let i = 0; i < 100; i++) {
      const ships = randomFleet();
      let shots = empty;
      let n = 0;
      while (afloat(ships, shots).length) {
        const at = botAim(shots, afloat(ships, shots).map((s) => s.kind));
        const r = resolveShot(ships, shots, at % 10, Math.floor(at / 10));
        expect(r).not.toBeNull();
        shots = r!.shots;
        expect(++n).toBeLessThanOrEqual(CELLS);
      }
    }
  });
});

describe('chat', () => {
  it('pulisce il testo senza interpretarlo', () => {
    expect(cleanChat('  ciao\n\n a   tutti\u0000\u202e ')).toBe('ciao a tutti');
    expect(cleanChat('<b>boom</b>')).toBe('<b>boom</b>');
    expect(cleanChat('perché? 🦆 👩\u200d🚒')).toBe('perché? 🦆 👩\u200d🚒');
  });
  it('accorcia i messaggi lunghi e scarta quelli vuoti', () => {
    expect([...cleanChat('🦆'.repeat(300))]).toHaveLength(140);
    for (const no of ['', '   ', '\u200d\u200b', null, 7, {}]) expect(cleanChat(no)).toBe('');
  });
});

describe('soprannome', () => {
  it('pulisce spazi, caratteri invisibili e lunghezza', () => {
    expect(cleanNick('  Capitan   Uncino \u202e\u0000')).toBe('Capitan Uncino');
    expect(cleanNick('x'.repeat(50))).toHaveLength(16);
    expect(cleanNick('')).toBe('Mozzo');
    expect(cleanNick({})).toBe('Mozzo');
  });
});
