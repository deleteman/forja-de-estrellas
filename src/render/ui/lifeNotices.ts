// Avisos generales de la vida que se ven en cualquier pantalla (mapa, sistema o superficie).
// Funciones puras: del evento y el mundo sale el texto; game.ts lo enseña.
import { elementByZ } from '../../rules/elements';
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
  const civ = findCiv(world, Number(e.civId));
  const planet = findPlanet(world, Number(e.planetId));
  const target = findBody(world, Number(e.starId));
  if (!civ || !planet || !target) return null;
  // Su sistema natal: el de su planeta de origen o, si ya no existe, el primero que tiene.
  const homeStar = findBody(world, findPlanet(world, civ.homeId)?.hostId ?? civ.systems[0] ?? -1);
  const from = homeStar ? ` del sistema ${displayName(homeStar)}` : '';
  return (
    `Civilización ${civ.name}${from} ha colonizado el planeta ${planetName(planet)}` +
    ` del sistema ${displayName(target)}`
  );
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
  tribe: 'Ya tiene una civilización',
};

const REFUSED: Partial<Record<PlaceOutcome, string>> = {
  needs_sea: 'Los microbios van en el mar',
  needs_land: 'La tribu necesita tierra',
  needs_microbes: 'Primero hacen falta microbios',
  needs_complex: 'Primero hace falta vida compleja',
  no_star: 'Aquí no se puede',
};
