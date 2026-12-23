import { describe, expect, it } from 'vitest';
import { decentNick, rude } from '../src/shared/names';
import { NICKS, SHIP_NAMES } from '../src/client/texts';

describe('nomi', () => {
  it.each([
    'dio alpaca gay', 'caz bell', 'Cazzone', 'c4zz0', 'C.A.Z.Z.O', 'c a z z o', 'ca zzo', 'CAZZZZOOO', 'càzzo', 'саzzo', 'testadicazzo',
    'porco dio', 'Porcodio', 'porcoddio', 'dio cane', 'diocan', 'D10 cane', 'd1o porco', 'Porca Madonna', 'madonna troia', 'Cristo cane', 'Gesù ladro',
    'merda', 'm3rd4', 'Stronzo 2', 'str0nz0', 'vaffanculo', 'Vaffan Culo', 'figlio di troia', 'culo', 'culoooo', 'fi ga', 'fiiiga', 'coglione',
    'negro', 'hitler', 'nazi', 'frocio', 'fuck you', 'FuUuck', 'f*u*c*k', 'shit', 'bullshit', 'pu77ana', 'Minchione', 'suca', 'ＣＡＺＺＯ',
  ])('ferma «%s»', (nick) => expect(rude(nick)).toBe(true));

  it.each([
    'scemo chi legge', 'Capitan Acciuga', 'Claudio', 'Diogene', 'Dioniso', 'Diodoro', 'Radio Mare', 'Gay Pirate', 'D10', 'Affondato D10', 'Barcazza', 'Barcazza Zoppa',
    'Cazza la randa', 'Supercazzola', 'Cavallo di Troia', 'Puttanesca', 'Moby Dick', 'Cockpit', 'Negroni', 'Penne al Pesto', 'Penelope', 'Piscina', 'Smeraldo', 'Montecristo',
    'Monte Cristo', 'Madonna', 'Omer Doro', 'Alcazar', 'Cazorla', 'Scunthorpe', 'Yoshitaka', 'Shitake', 'Canale', 'Calcolo', 'Ridicolo', 'Culinaria', 'Inculcare', 'Porco Rosso',
    'Cime di Rape', 'Cacatua', 'Cacao', 'Pesce Sega', 'Finocchio', 'Zoccolo Duro', 'Pisolo', 'Mer du Nord', 'Analisi', 'Ragazzo', 'Pazzo', 'Nico 77', 'Sofia 2015', '李小龙', 'Дмитрий',
    'Nave Orca', 'Orchidea', 'Candido', 'Bon Dia', 'Assassino', 'Pescatore', 'Scopa', 'Troy', 'Tettuccio', 'Figaro', 'Fico', 'Fig', 'Duca', 'Sucre', 'Peniche', '🐙', 'A', 'Mozzo',
  ])('lascia passare «%s»', (nick) => expect(rude(nick)).toBe(false));

  it('i nomi proposti e quelli delle navi passano tutti', () => {
    const all = [...NICKS, ...Object.values(SHIP_NAMES).flatMap((s) => Object.values(s)), 'Capitan Bullone', 'Nostromo Nando', 'Contessa Cozza', 'Mozzo Molla', 'Zia Triglia', 'Ammiraglio Alga'];
    expect(all.filter(rude)).toEqual([]);
  });

  it('chi si siede con un nome volgare ne riceve un altro', () => {
    const given = decentNick('porco dio');
    expect(rude(given)).toBe(false);
    expect([...given].length).toBeLessThanOrEqual(16);
    expect(decentNick('  Capitan Acciuga ')).toBe('Capitan Acciuga');
    expect(decentNick('')).toBe('Mozzo');
  });
});
