import type { Kind, StyleId } from '../shared/types';

export const STYLE_NAMES: Record<StyleId, string> = {
  marina: 'Marina',
  pirati: 'Pirati',
  paperelle: 'Paperelle',
  serenissima: 'Serenissima',
  galattica: 'Galattica',
  buffet: 'Buffet',
};

export const SHIP_NAMES: Record<StyleId, Record<Kind, string>> = {
  marina: {
    ammiraglia: 'Portaerei Pancetta', corazzata: 'Corazzata Kotiomkin', incrociatore: 'Incrociatore Incerto',
    sottomarino: 'Sommergibile Limone', motovedetta: 'Motovedetta Multa',
    fregata: 'Traghetto in Ritardo', rimorchiatore: 'Rimorchiatore Rino',
    scialuppa: 'Boa Constrictor', canotto: 'Gommone Sgonfio',
  },
  pirati: {
    ammiraglia: 'Galeone Gargarozzo', corazzata: 'Brigantino Birbone', incrociatore: 'Goletta Losca',
    sottomarino: 'Barile Sommerso', motovedetta: 'Scialuppa Spilorcia',
    fregata: 'Zattera dei Naufraghi', rimorchiatore: 'Squalo Sdentato',
    scialuppa: 'Bomba Bagnata', canotto: 'Forziere Affamato',
  },
  paperelle: {
    ammiraglia: 'Mamma Papera', corazzata: 'Papera Bassotto', incrociatore: 'Fenicottero Rosa',
    sottomarino: 'Papera Palombara', motovedetta: 'Paperella Capitana',
    fregata: 'Coccodrillo Gonfiabile', rimorchiatore: 'Papera Unicorno',
    scialuppa: 'Anatroccolo Sprint', canotto: 'Uovo in Ammollo',
  },
  serenissima: {
    ammiraglia: 'Bucintoro', corazzata: 'Vaporetto Linea 1', incrociatore: 'Barca della Frutta',
    sottomarino: 'Paratoia del MOSE', motovedetta: 'Gondola',
    fregata: 'Bragozzo Baruffa', rimorchiatore: 'Taxi Salato',
    scialuppa: 'Bricola Storta', canotto: 'Spritz a Galla',
  },
  galattica: {
    ammiraglia: 'Astronave Madre', corazzata: 'Razzo Vagante', incrociatore: 'Disco Volante',
    sottomarino: 'Satellite Curioso', motovedetta: 'Capsula Smarrita',
    fregata: 'Caccia Stellare', rimorchiatore: 'Rover Fuori Rotta',
    scialuppa: 'Saturnino', canotto: 'Meteorite Timido',
  },
  buffet: {
    ammiraglia: 'Baguette da Sbarco', corazzata: "Hot Dog d'Assalto", incrociatore: 'Trancio di Pizza',
    sottomarino: 'Melanzana Subacquea', motovedetta: 'Gelato alla Deriva',
    fregata: 'Spiedino Spavaldo', rimorchiatore: "Fetta d'Anguria",
    scialuppa: 'Nigiri Navigante', canotto: 'Ciambella di Salvataggio',
  },
};

export const NICKS = [
  'Capitan Acciuga', 'Nonna Corsara', 'Barba Riccia', 'Lupo di Laguna', 'Mozzo Pasticcio', 'Zio Scoglio',
  'Contessa Vongola', 'Capitan Ciabatta', 'Ammiraglia Boh', 'Remo Storto', 'Pirata in Prova', 'Doge Distratto',
  'Capitan Bagnasco', 'Sirena Stonata', 'Nostromo Tremolo', 'Bagnino Capo',
];

export const EMOTE_FACES: Record<string, [face: string, label: string]> = {
  ciao: ['👋', 'Saluta'],
  risata: ['😂', 'Ridi'],
  pianto: ['😭', 'Piangi'],
  rabbia: ['😤', 'Sbuffa'],
  paura: ['🫣', 'Trema'],
  cuore: ['💙', 'Manda un cuore'],
  pomodoro: ['🍅', 'Lancia un pomodoro'],
  nanna: ['🥱', 'Sbadiglia'],
};

/** Frasi del telecronista. {a} spara, {b} subisce, {c} casella, {n} nome della nave. */
export const LINES = {
  missMine: [
    'Acqua. I pesci di {c} ringraziano per il massaggio.',
    'Niente in {c}, solo una medusa offesa.',
    '{c}: hai bagnato un gabbiano innocente.',
    'Acqua! Però che stile.',
    'In {c} c’era solo il mare, che comunque è bello.',
    'Mancato. Diamo la colpa al vento.',
  ],
  hitMine: [
    'Colpito! In {c} qualcuno ha rovesciato il caffè.',
    'Preso! {b} sta cercando il secchio.',
    'Centro in {c}! Senti che scricchiolio.',
    'Colpito! La nave dice «ahi».',
    'Bum in {c}. {b} finge indifferenza.',
  ],
  sunkMine: [
    '{n} va a fondo! L’assicurazione non risponde al telefono.',
    'A fondo: {n}. I pesci hanno un nuovo condominio.',
    'Addio {n}! E pensare che il bagno era fissato per domani.',
    '{n} cambia indirizzo: fondale, vista coralli.',
  ],
  missOnMe: [
    '{a} spara in {c}: acqua. Fischietta, fischietta.',
    '{a} manca il colpo. Le tue navi trattengono il fiato.',
    'In {c} non c’eri. Ottima idea, non esserci.',
    '{a} ha colpito il mare. Il mare non si è fatto niente.',
  ],
  hitOnMe: [
    'Ahia! {a} ti ha preso in {c}.',
    'Colpiti in {c}! Tutti a svuotare con le tazzine.',
    '{a} ha fatto un buco in {c}. Era una bella nave.',
    'Presi in {c}. Il cuoco di bordo è furioso.',
  ],
  sunkOnMe: [
    '{n} affonda con dignità. Più o meno.',
    'Un minuto di bolle per {n}.',
    '{a} manda a fondo {n}. Questa te la segni.',
  ],
  missOther: ['{a} spara a {b} in {c}: acqua.', '{a} annaffia il mare di {b}.'],
  hitOther: ['{a} colpisce {b} in {c}. Tu guarda e impara.', 'Botta in {c}! {b} non ha gradito.'],
  sunkOther: ['{a} affonda {n} di {b}. Una nave in meno a cui pensare.'],
  auto: ['Tempo scaduto: il cannone di {a} ha sparato da solo.'],
  first: ['Colpito al primo tiro! La chiamano fortuna del principiante.'],
  streak: ['Tre centri di fila! Il cannone fuma, l’ammiraglio pure.', 'Non si ferma più nessuno!'],
  out: ['{b} non ha più navi e torna a riva a nuoto.'],
} as const;

export function line(key: keyof typeof LINES, vars: Record<string, string> = {}): string {
  const list = LINES[key];
  const text = list[Math.floor(Math.random() * list.length)];
  return text.replace(/\{(\w)\}/g, (_, k: string) => vars[k] ?? '');
}

export const BOTTLE_NOTES = [
  '«Se leggi questo messaggio, hai pescato bene. Rimetti il tappo.»',
  '«Sono naufrago da tre giorni. L’isola ha il wifi. Non mandate aiuti.»',
  '«Cercasi seconda ciabatta, numero 43, vista l’ultima volta al largo.»',
  '«Qual è il colmo per un sommozzatore? Avere un tuffo al cuore.»',
  '«La mappa del tesoro è sul retro. Il retro è in un’altra bottiglia.»',
  '«Ricordati di bere acqua. Non questa.»',
];
