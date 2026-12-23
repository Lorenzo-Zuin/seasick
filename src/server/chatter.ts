import { EMOTES } from '../shared/rules';

/** Cosa rispondono i bot quando qualcuno scrive nella chat della stanza. */
const ANSWERS = [
  'Chiedilo ai gabbiani, io sto remando.',
  'Sì. Cioè no. Aspetta, da che parte è la prua?',
  'Non posso dirlo: qui a bordo anche le cozze hanno orecchie.',
  'Certo che sì, l’ha detto il mio pappagallo.',
  'Domanda profonda. Più o meno trenta metri.',
];
const REMARKS = [
  'Parole forti per chi ha una papera in flotta.',
  'Ho capito tutto, tranne il senso.',
  'Meno chiacchiere e più ciambelle di salvataggio!',
  'Lo scrivo sul diario di bordo, subito sotto «comprare il pane».',
  'Il mio cannone è commosso.',
  'Aspetta che finisco il gelato e ti affondo.',
  'La mia bussola indica sempre il frigorifero.',
  'Bella questa. La racconto ai pesci.',
];

const pick = (list: readonly string[]): string => list[Math.floor(Math.random() * list.length)];

export const botFace = (): string => pick(EMOTES);
export const botReply = (text: string): string => pick(/\?\s*$/.test(text) ? ANSWERS : REMARKS);
