export interface Egg {
  id: string;
  title: string;
  hint: string;
  found: string;
}

export const EGGS: readonly Egg[] = [
  { id: 'kraken', title: 'Il Kraken', hint: 'C’è un nome che i marinai non scrivono mai. Tu scrivilo.', found: 'Hai scritto «kraken». Che coraggio.' },
  { id: 'spritz', title: 'Ora dell’aperitivo', hint: 'Arancione, con l’oliva. Ordinalo al mare.', found: 'Hai ordinato uno spritz grande come il mare.' },
  { id: 'acquaalta', title: 'Acqua alta', hint: 'A Venezia suonano le sirene quando arriva. Due parole, anche attaccate.', found: 'Stivali ai piedi: è salita la marea.' },
  { id: 'disco', title: 'Febbre del sabato mare', hint: 'Su, su, giù, giù… i giocatori di una volta sanno come continua.', found: 'Le navi ballano. Male, ma ballano.' },
  { id: 'cocco', title: 'Cocco bello', hint: 'In spiaggia lo senti gridare prima ancora di vederlo. È tondo e peloso.', found: 'È passato il venditore di cocco.' },
  { id: 'papera', title: 'La Papera Titanica', hint: 'Chiama l’animale da vasca da bagno più famoso del mondo.', found: 'Era molto, molto grande.' },
  { id: 'ufo', title: 'Incontri ravvicinati', hint: 'Tre lettere, tante luci, una mucca.', found: 'La mucca sta bene, scrive cartoline.' },
  { id: 'sole', title: 'Sole in vacanza', hint: 'Fai il solletico al sole o alla luna. Insisti.', found: 'Ora porta gli occhiali. Ogni altro clic fa scorrere le ore.' },
  { id: 'gabbiano', title: 'Disturbo ai gabbiani', hint: 'Loro volano tranquilli. Tu hai un puntatore.', found: 'Il gabbiano ha sporto reclamo.' },
  { id: 'bottiglia', title: 'Messaggio in bottiglia', hint: 'Ogni tanto il mare porta posta.', found: 'Hai letto la posta di qualcun altro.' },
  { id: 'c4', title: 'Una casella esplosiva', hint: 'Una lettera, un numero, un gran botto.', found: 'C4. Non serviva altro.' },
  { id: 'f1', title: 'Giro veloce', hint: 'Spara nella casella che va più forte di tutte.', found: 'F1: gomme morbide, mare bagnato.' },
  { id: 'a4', title: 'Formato standard', hint: 'La casella preferita dalle stampanti.', found: 'A4: colpito da un foglio piegato bene.' },
  { id: 'e4', title: 'Apertura di re', hint: 'La prima mossa più giocata a scacchi.', found: 'E4: ora tocca al nero.' },
  { id: 'b2', title: 'Invisibile ai radar', hint: 'Una casella che porta il nome di un bombardiere.', found: 'B2: non l’ha visto arrivare nessuno.' },
  { id: 'ottico', title: 'Buono sconto dall’ottico', hint: 'Sette tiri a vuoto di fila. Capita ai migliori.', found: 'Montatura offerta dal mare.' },
  { id: 'principiante', title: 'Fortuna del principiante', hint: 'Il primo colpo della partita è quello che conta.', found: 'Colpito al primo tiro della partita.' },
  { id: 'applausi', title: '92 minuti di applausi', hint: 'Affonda una certa corazzata della Marina. Il ragioniere capirà.', found: 'La Kotiomkin è affondata. Era una… avete capito.' },
  { id: 'fantozzi', title: 'La nuvola dell’impiegato', hint: 'Imbarcati con il cognome del ragioniere più sfortunato d’Italia.', found: 'Piove solo su di lui.' },
  { id: 'nettuno', title: 'Il re del mare', hint: 'Presentati con il nome del dio che comanda qui sotto.', found: 'Il mare si inchina.' },
  { id: 'solletico', title: 'Giù le mani dalla flotta', hint: 'Le navi soffrono il solletico. Dieci volte.', found: 'Hanno riso tutte.' },
  { id: 'titolo', title: 'Anche il titolo galleggia', hint: 'Per poco, se continui a cliccarlo.', found: 'Titolo recuperato dai sommozzatori.' },
  { id: 'nanna', title: 'Turno di notte', hint: 'Non toccare nulla per un minuto.', found: 'Si sono addormentate tutte.' },
  { id: 'natale', title: 'Babbo Mare', hint: 'Torna sotto le feste, tra l’8 dicembre e la Befana.', found: 'Cappelli di Natale per tutta la flotta.' },
];

/** Parole magiche: si scrivono sulla tastiera o si sussurrano dal diario di bordo. */
const WORDS: [RegExp, string][] = [
  [/kraken$/, 'kraken'],
  [/spritz$/, 'spritz'],
  [/acqua ?alta$/, 'acquaalta'],
  [/disco(teca)?$/, 'disco'],
  [/cocco$/, 'cocco'],
  [/(papera|quack)$/, 'papera'],
  [/ufo$/, 'ufo'],
];
const KONAMI = 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a';

export const wordEgg = (text: string): string | null => WORDS.find(([re]) => re.test(text.toLowerCase()))?.[1] ?? null;

const KEY = 'diario';
const load = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};
export const found = load();

/** Segna una scoperta. Restituisce la voce solo la prima volta. */
export function discover(id: string): Egg | null {
  const egg = EGGS.find((e) => e.id === id);
  if (!egg || found.has(id)) return null;
  found.add(id);
  localStorage.setItem(KEY, JSON.stringify([...found]));
  return egg;
}

export function listen(cast: (id: string) => void, idle: () => void): void {
  let typed = '';
  let keys: string[] = [];
  let timer = 0;
  const rest = () => {
    clearTimeout(timer);
    timer = window.setTimeout(idle, 60_000);
  };
  rest();
  addEventListener('pointermove', rest);
  addEventListener('pointerdown', rest);
  addEventListener('keydown', (e) => {
    rest();
    if (e.target instanceof HTMLInputElement) return;
    keys = [...keys, e.key].slice(-10);
    if (keys.join(' ') === KONAMI) return cast('disco');
    if (e.key.length !== 1) return;
    typed = (typed + e.key).slice(-14);
    const id = wordEgg(typed);
    if (id) {
      typed = '';
      cast(id);
    }
  });
}

export type Season = 'natale' | null;
export function season(d = new Date()): Season {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return (m === 12 && day >= 8) || (m === 1 && day <= 6) ? 'natale' : null;
}
