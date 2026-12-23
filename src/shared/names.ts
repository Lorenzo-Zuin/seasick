import { cleanNick } from './rules';

/*
 * Controllo dei nomi: volgarità, insulti pesanti e bestemmie non entrano in stanza né in classifica.
 * Nessun elenco è completo: per fermare un'altra parola basta aggiungerla qui, con una prova in test/names.test.ts.
 */

/** Radici vietate in qualunque punto di una parola. Ogni lettera può essere ripetuta. */
const STEMS = [
  'cazz', 'kazz', 'merd', 'stronz', 'strunz', 'puttan', 'vaffa', 'fancul', 'incula', 'inculo', 'culatton', 'leccacul', 'coglion', 'koglion',
  'minchi', 'mignott', 'sborr', 'pompin', 'bocchinar', 'segaiol', 'succhiamel', 'sucamel', 'bagasci', 'troion', 'scopami', 'scopat', 'trombami',
  'fottut', 'fottit', 'fottere', 'bastard', 'mortacc', 'pedofil', 'stupr', 'porn', 'vagin', 'froci', 'ricchion', 'negracc', 'terron',
  'mongoloid', 'handicappat', 'spastic', 'hitler', 'mussolini', 'nazist',
  'fuck', 'phuck', 'bitch', 'biatch', 'nigger', 'nigga', 'faggot', 'asshole', 'arsehole', 'asshat', 'dumbass', 'cocksuck', 'dickhead', 'dickface', 'blowjob', 'handjob', 'rimjob',
  'deepthroat', 'gangbang', 'creampie', 'bukkake', 'orgasm', 'clitor', 'jizz', 'bullshit', 'dipshit', 'whore', 'prostitut', 'shemale', 'wetback', 'bollock', 'bellend', 'knobhead',
  'mierda', 'cabron', 'pendejo', 'putain', 'salope', 'connard', 'encule', 'arschloch', 'scheiss',
];
/** Vietate solo all'inizio di una parola: dentro altre parole sono innocue. */
const STARTS = [
  'shit(?!ak|z)', 'cunt', 'slut', 'motherf', 'rapist', 'retard', 'nigg(?!l)', 'wank(?!el)', 'suckm[aey]', 'lickm[ey]', 'dio(?:can|porc|boi|bon|ladr|maial|besti|merd|lup|serpent|infam)',
  '(?:madon+a|cristo|gesu|al+ah)(?:porc|can[ei]?$|maial|ladr|troi|besti|boi)',
  '(?:porc|maial|ladr|besti|can|boi|mannaggi)[a-z]?(?:al|la|il)?(?:madon+a|cristo|gesu|al+ah)', '(?:porc|orc|maial|ladr|boi|cane)[a-z]{0,2}dio',
];
/** Vietate solo come parola intera. */
const WHOLE = [
  'caz', 'cazo', 'kazo', 'katzo', 'culo', 'kulo', 'culi', 'culone', 'inculat[aeio]', 'fica', 'figa', 'fighe', 'fregna', 'troi[ae]', 'zoccol[ae]',
  'pene', 'peni', 'pisci[oa]', 'pisciare', 'cag[ao]', 'cagare', 'cagat[ae]', 'cagon[aei]', 'cacare', 'tette', 'tetton[ae]', 'negr[aeio]', 'suca', 'sucate', 'fotti',
  'scopare', 'trombare', 'bocchino', 'ritardat[oa]', 'nazi', 'duce', 'heil', 'kkk', 'dio', 'iddio',
  'sesso', 'puta', 'puto', 'joder', 'ficken',
];
/** Parole inglesi vietate da sole, anche al plurale: dentro altre parole sono innocue («cocktail», «Dickens», «Uruguay»). */
const ENGLISH = [
  '(?:im|ur|so|super|mega)?gay', 'gaylord', 'gayboy', 'homo', 'lesbo', 'queer', 'fag', 'dyke', 'trann(?:y|ie)', '(?:big|huge|fat|small|my)?(?:dick|cock|ass|arse|tit|boob)', 'titties',
  'prick', 'twat', 'cum', 'cumshot', 'pussy', 'pussies', 'penis', 'anus', 'anal', 'clit', 'dildo', 'milf', 'thot', 'skank', 'hooker', 'nudes', 'sex', 'sexy', 'hentai', 'xxx',
  'rape', 'raped', 'piss(?:ed|er|ing|off)?', 'crap', 'crappy', 'tosser', 'fuk', 'fck', 'fcuk', 'fuq', 'mofo', 'wtf', 'stfu', 'kys', 'tard', 'coon', 'chink', 'gook', 'spic', 'kike',
];
/** Contengono una parola vietata ma vanno benissimo, soprattutto in mare. */
const FINE = /barcazz[ae]|cazza(?:re)? (?:la|il|le|i|lo|randa|scotta|fiocco)\b|cazzuol[ae]|cazzott[oi]|supercazzol[ae]|puttanesca|cavallo di troia|mer (?:du|de|des)\b|moby dick|dick (?:tracy|dastardly)|van dyke|homo (?:sapiens|erectus|habilis)|cum laude|maine coon|cime di rape/g;

const stretch = (stem: string) => [...stem].map((c) => `${c}+`).join('');
const whole = `(?:${WHOLE.join('|')}|(?:${ENGLISH.join('|')})[sz]?)$`;
const rough = new RegExp(`${STEMS.map(stretch).join('|')}|^(?:${STARTS.join('|')})|^${whole}`);
/** Come sopra, ma solo dall'inizio: serve per le parole spezzate da uno spazio. */
const split = new RegExp(`^(?:${STEMS.map(stretch).join('|')}|${STARTS.join('|')}|${whole})`);

/** Cifre, simboli e lettere di altri alfabeti usati al posto delle nostre. */
const LOOKALIKE: Record<string, string> = {
  0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '€': 'e', '|': 'i',
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', к: 'k', м: 'm', т: 't', в: 'b', н: 'h',
  α: 'a', ε: 'e', ο: 'o', ρ: 'p', κ: 'k', τ: 't', ι: 'i', υ: 'u', ν: 'v',
};

/** Toglie le lettere tirate in lungo: «culoooo» torna «culo». */
const squeeze = (w: string) => w.replace(/([a-z])\1{2,}/g, '$1').replace(/([a-z])\1+$/, '$1');

/** Vero se una scrittura del nome, già divisa in parole, contiene qualcosa di vietato. */
function dirty(text: string): boolean {
  const plain = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/(?<=[a-z])!(?=[a-z])/g, 'i')
    .replace(/[^a-z\s]/gu, (c) => LOOKALIKE[c] ?? ' ')
    .replace(/\s+/g, ' ')
    .replace(FINE, ' ');
  const words = plain.split(' ').filter(Boolean);
  // «D10» è una casella: da sola va bene, accanto a un insulto no.
  const cell = /(?<![a-z\d])d10(?![a-z\d])/i.test(text);
  if (words.some((w) => !(cell && w === 'dio') && (rough.test(w) || rough.test(squeeze(w))))) return true;
  return words.some((_, i) => words.slice(i + 1).some((_, n) => split.test(squeeze(words.slice(i, i + n + 2).join('')))));
}

/** Vero se il nome contiene una volgarità, anche travestita con cifre, accenti, punti, spazi o maiuscole. */
export function rude(nick: string): boolean {
  // «GayPirata» si legge anche «Gay Pirata», e in «nome123» le cifre in fondo non sono lettere.
  return [nick, nick.replace(/(?<=\p{Ll})(?=\p{Lu})/gu, ' ')].some((n) => dirty(n) || dirty(n.replace(/(?<![\p{L}\d])\d+|\d+(?![\p{L}\d])/gu, ' ')));
}

const SOAPED = ['Bocca di Sapone', 'Mozzo Sboccato', 'Lingua a Mollo', 'Pesce Muto'];

/** Il nome con cui ci si siede: ripulito e, se è volgare, cambiato. */
export function decentNick(raw: unknown): string {
  const nick = cleanNick(raw);
  return rude(nick) ? SOAPED[Math.floor(Math.random() * SOAPED.length)] : nick;
}
