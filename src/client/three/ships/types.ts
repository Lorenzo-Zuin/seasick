import type { Kind } from '../../../shared/types';
import type { Kit, V3 } from '../kit';

/** Taglio degli occhi: quanto scende la palpebra e quanto si inclina verso il naso. */
export interface Mood {
  lid: string;
  drop: number;
  tilt: number;
}

export interface Built {
  /** Posizione degli occhi (due, simmetrici) e loro raggio. */
  eyes: [x: number, y: number, z: number, r: number];
  hat?: [x: number, y: number, z: number, size: number];
  spin?: { kit: Kit; at: V3; axis: 'x' | 'y' | 'z'; speed: number }[];
  flag?: { at: V3; color: string; size: number };
  /** Altezza a cui la nave fluttua sull'acqua. */
  hover?: number;
  mood?: Partial<Mood>;
}

export type Maker = (k: Kit, L: number) => Built;
export type Fleet = Record<Kind, Maker>;
export const HALF = Math.PI / 2;
export const TAU = Math.PI * 2;
