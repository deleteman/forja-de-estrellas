// Catástrofes de superficie que ocurren solas (fase 9, anexo 1 § 5): bombardeo temprano,
// supervolcán, impacto de cinturón y deshielo brusco. Funciones puras con los números de
// data/climate.json `disasters`; la simulación está en src/sim/natural/.
import climateJson from '../../data/climate.json';

export interface NaturalDisastersData {
  bombardment: { my: number; beltExtraMy: number; deltaC: number };
  supervolcano: {
    chancePer100My: number;
    craterRadius: number;
    cityRadius: number;
    lifeRadius: number;
    lifeMy: number;
    /** Las cosechas pierden un turno: la población baja `popLoss` durante `harvestMy` M años. */
    popLoss: number;
    harvestMy: number;
    /** Una Electrónica lo ve venir `warnMy` M años antes y evacúa (defenses.ts). */
    warnMy: number;
  };
  beltImpact: {
    chancePer100My: number;
    reach: number;
    depletePerImpact: number;
    waveRadius: number;
  };
  flashMelt: { at: number; capsShare: number };
}

export const DISASTERS = (climateJson as unknown as { disasters: NaturalDisastersData }).disasters;

const PER = 100e6;

/** Probabilidad de que pase en `years` años algo que pasa con `per100My` cada 100 M años. */
export function chanceIn(per100My: number, years: number): number {
  if (per100My <= 0 || years <= 0) return 0;
  if (per100My >= 1) return 1;
  return 1 - Math.pow(1 - per100My, years / PER);
}

/** Año en que acaba el bombardeo temprano de un planeta nacido en `bornYear`. */
export function bombardmentEnd(bornYear: number, hasBelt: boolean, data = DISASTERS): number {
  const b = data.bombardment;
  return bornYear + (b.my + (hasBelt ? b.beltExtraMy : 0)) * 1e6;
}

/**
 * Lo que pesa la cercanía al cinturón (1 en su misma órbita, menos cuanto más lejos):
 * e^(−|ln(d / dCinturón)| / reach).
 */
export function beltProximity(planetAU: number, beltAU: number, reach: number): number {
  if (planetAU <= 0 || beltAU <= 0 || reach <= 0) return 0;
  return Math.exp(-Math.abs(Math.log(planetAU / beltAU)) / reach);
}

/** Probabilidad de impacto cada 100 M años de un planeta a esa distancia del cinturón. */
export function beltChancePer100My(planetAU: number, beltAU: number, data = DISASTERS): number {
  const b = data.beltImpact;
  return b.chancePer100My * beltProximity(planetAU, beltAU, b.reach);
}

/** Millones de años que pasan de media entre dos impactos (Infinity si no hay ninguno). */
export function meanEveryMy(per100My: number): number {
  return per100My > 0 ? 100 / per100My : Infinity;
}

/** ¿Es un deshielo brusco? Al cruzar `flashMelt.at` hacia arriba con casquetes de más de `capsShare`. */
export function isFlashMelt(crossedUpTo: number, capsShare: number, data = DISASTERS): boolean {
  return crossedUpTo === data.flashMelt.at && capsShare > data.flashMelt.capsShare;
}
