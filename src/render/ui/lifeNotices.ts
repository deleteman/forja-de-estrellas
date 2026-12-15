// Avisos generales de la vida que se ven en cualquier pantalla (mapa, sistema o superficie).
// Funciones puras: del evento y el mundo sale el texto; game.ts lo enseña.
import type { StrikeResult } from '../../sim/surfaceDisasters';
import type { Rules } from '../../rules/config';
import { personalityOf } from '../../rules/civs';
import { elementByZ } from '../../rules/elements';
import { raceOf } from '../../rules/races';
import { displayName } from '../../sim/bodies';
import type { PlaceOutcome, PlaceResult } from '../../sim/placeLife';
import { unfitText } from './planetHistory';
import { findCiv } from '../../sim/civ';
import type { SimEvent } from '../../sim/events';
import { findPlanet, planetName } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';

/** Segundos que se ve un aviso de colonización (es largo: hay que poder leerlo). */
export const COLONY_NOTICE_SECONDS = 4;

/**
 * «Civilización X del sistema Y ha colonizado el planeta O del sistema G» para un `civ_claimed`
 * con planeta (colonia). null si no es una colonia o ya no existe lo que nombra.
 */
export function colonyNotice(world: World, e: SimEvent): string | null {
  if (e.type !== 'civ_claimed' || e.planetId == null) return null;
  // Una mudanza tiene su propio aviso (exodusNotice).
  if (e.kind === 'exodus') return null;
  const civ = findCiv(world, Number(e.civId));
  const planet = findPlanet(world, Number(e.planetId));
  const target = findBody(world, Number(e.starId));
  if (!civ || !planet || !target) return null;
  // Su sistema natal: el de su planeta de origen o, si ya no existe, el primero que tiene.
  const homeStar = findBody(world, findPlanet(world, civ.homeId)?.hostId ?? civ.systems[0] ?? -1);
  const from = homeStar ? ` del sistema ${displayName(homeStar)}` : '';
  const verb =
    e.how === 'settled'
      ? 'se ha asentado en'
      : e.how === 'base'
        ? 'ha puesto una base sobre el hielo de'
        : 'ha colonizado';
  const owner = planet.hostPlanetId !== undefined ? findPlanet(world, planet.hostPlanetId) : undefined;
  const what = planet.moon
    ? `la luna ${planetName(planet)}${owner ? ` de ${planetName(owner)}` : ''}`
    : `el planeta ${planetName(planet)}`;
  return `Civilización ${civ.name}${from} ${verb} ${what} del sistema ${displayName(target)}`;
}

/**
 * Avisos de la guerra nuclear: «X desata una guerra nuclear en Y» y, si otra vivía allí, «Z
 * sobrevive a la guerra nuclear de X en Y, pero vuelve a W» (llega después y la sustituye).
 */
export function nuclearNotice(e: SimEvent, rules: Rules): string | null {
  if (e.type === 'nuclear_war') {
    return `${String(e.name)} desata una guerra nuclear en ${String(e.planet)}`;
  }
  if (e.type !== 'nuclear_survived') return null;
  const base = `${String(e.name)} sobrevive a la guerra nuclear de ${String(e.from)} en ${String(e.planet)}`;
  if (!e.regressed) return `${base} y queda al mando`;
  const stage = rules.life.stages.find((s) => s.id === e.stage)?.label ?? String(e.stage);
  return `${base}, pero vuelve a ${stage.toLowerCase()}`;
}

/**
 * «Las colonias de X alrededor de Y se independizan: nace Z (N sistemas)» para un `civ_seceded`.
 */
export function secessionNotice(e: SimEvent): string | null {
  if (e.type !== 'civ_seceded') return null;
  return (
    `Las colonias de ${String(e.from)} alrededor de ${String(e.star)} se independizan:` +
    ` nace ${String(e.name)} (${String(e.systems)} sistemas)`
  );
}

/**
 * Avisos de la huida (sim/exodus.ts): «X aleja su planeta Y de la gigante roja Z», «X acerca Y a
 * la enana blanca Z», «X huye de Y a W: se pierde el 40 % de su gente». null si no es uno de ellos.
 */
export function exodusNotice(e: SimEvent): string | null {
  if (e.type === 'planet_steered') {
    return e.outward
      ? `${String(e.name)} aleja su planeta ${String(e.planet)} de ${String(e.star)}, que se hincha`
      : `${String(e.name)} acerca su planeta ${String(e.planet)} al calor de ${String(e.star)}`;
  }
  if (e.type === 'civ_exodus') {
    return (
      `${String(e.name)} huye de ${String(e.from)} a ${String(e.planet)}:` +
      ` se pierde el ${String(e.loss)} % de su gente`
    );
  }
  return null;
}

/**
 * «Nace la civilización X en el planeta Y: reptilianos, expansiva» para un `civ_born`. null si la
 * civilización ya no existe.
 */
export function birthNotice(world: World, rules: Rules, e: SimEvent): string | null {
  if (e.type !== 'civ_born') return null;
  const civ = findCiv(world, Number(e.id));
  if (!civ) return null;
  const planet = findPlanet(world, Number(e.planetId));
  const where = planet ? ` en ${planetName(planet)}` : '';
  const kind = personalityOf(civ.personality, rules).label;
  return `Nace la civilización ${civ.name}${where}: ${raceOf(civ.race).label}, ${kind}`;
}

/** Lo que se avisa al poner vida en una casilla (Microbios, Animales, Tribu). */
export function placeLifeText(kind: string, r: PlaceResult): string {
  switch (r.outcome) {
    case 'ok':
      return PLACED[kind] ?? '¡Hecho!';
    case 'died':
      return r.unfit ? `No sobreviven: ${unfitText(r.unfit)}` : 'No sobreviven';
    case 'missing': {
      const names = (r.missing ?? []).map((z) => elementByZ(z)?.name.toLowerCase() ?? String(z));
      return `Falta ${names.join(', ')}`;
    }
    case 'has_life':
      return HAS[kind] ?? 'Ya tiene vida';
    default:
      return REFUSED[r.outcome] ?? 'Aquí no se puede';
  }
}

const PLACED: Record<string, string> = {
  microbes: '¡Microbios en el mar!',
  animals: '¡Llegan los animales!',
  tribe: '¡Nace una tribu!',
};

const HAS: Record<string, string> = {
  microbes: 'Ya tiene vida',
  animals: 'Ya tiene vida compleja',
  tribe: 'Ya hay una capital en esa casilla',
};

const REFUSED: Partial<Record<PlaceOutcome, string>> = {
  needs_sea: 'Los microbios van en el mar',
  needs_land: 'La tribu necesita tierra',
  needs_microbes: 'Primero hacen falta microbios',
  needs_complex: 'Primero hace falta vida compleja',
  no_star: 'Aquí no se puede',
};

/** Lo que pasó al soltar un desastre en la superficie. */
export function strikeText(kind: string, r: StrikeResult): string {
  const lost = r.citiesLost === 1 ? '1 ciudad' : `${r.citiesLost} ciudades`;
  const parts: string[] = [];
  if (kind === 'meteor') parts.push(r.citiesLost > 0 ? `¡Impacto! Arrasa ${lost}` : '¡Impacto!');
  else if (kind === 'plague')
    parts.push(r.citiesLost > 0 ? `La plaga vacía ${lost}` : 'La plaga vacía la región');
  else if (kind === 'drought')
    parts.push(
      r.tiles > 0 ? 'La sequía seca bosques y pastos' : 'Aquí no hay nada verde que secar',
    );
  else if (kind === 'flare') parts.push('¡Fogonazo! La estrella escupe luz sobre el planeta');
  if (r.extinction) parts.push('la vida compleja no sobrevive');
  if (r.regressed.length > 0) parts.push(`${r.regressed.join(', ')} retrocede una etapa`);
  return parts.join(': ');
}
