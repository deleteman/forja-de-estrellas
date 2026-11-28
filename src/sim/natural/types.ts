// Catástrofes de superficie que pasan solas (fase 9, anexo 1 § 5). Cada una es un módulo con
// `update` registrado en registry.ts; se llaman cada `climate.evaluateMy` millones de años desde
// updateClimate con los años transcurridos. Sus números están en data/climate.json `disasters`.
import type { Rules } from '../../rules/config';
import type { Body } from '../bodies';
import type { Planet } from '../planets';
import type { World } from '../state';

export interface NaturalContext {
  world: World;
  rules: Rules;
  p: Planet;
  host: Body;
  /** Años desde la última vez. */
  years: number;
}

export interface NaturalDisaster {
  id: string;
  update(ctx: NaturalContext): void;
}
