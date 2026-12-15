// Planetas (sección 6 del GDD): el disco que se forma al encenderse una estrella de gas
// enriquecido, la formación de los planetas, su tipo cuando la estrella cambia de fase, la
// desintegración radiactiva y lo que los poderes de sistema les hacen. Nada aquí dibuja.
//
// Las órbitas son círculos fijos: un planeta solo guarda su distancia (UA) y un ángulo inicial;
// la vista de sistema hace girar el ángulo con el tiempo. No hay gravedad entre planetas.
import type { SeedCheck } from './lifePowers';
import type { Rules } from '../rules/config';
import { groupForZ } from '../rules/elements';
import { CARBON_ELEMENTS, IRON_ELEMENTS } from '../rules/groups';
import { mergeSeeds, seededElements } from './seeds';
import {
  BAR_KEYS,
  barsFromComposition,
  formationClass,
  habitableZone,
  iceLineAU,
  initialRings,
  isTemperate,
  jitterBars,
  jitterCount,
  luminosityForMass,
  luminosityForPhase,
  normalizeBars,
  orbitSlots,
  planetClassAt,
  planetCount,
  planetTemp,
  presentGroups,
  systemScale,
  type Bars,
  type PlanetClass,
  type PlanetFacts,
} from '../rules/planets';
import { climateTotal, type ClimateOffset } from '../rules/climate';
import { impactForce, magmaHeat } from '../rules/planetImpacts';
import { bornWater, formationMass, sizeCategory, sizeRoll } from '../rules/planetSizes';
import { classifyPlanet } from '../rules/planetTypes/registry';
import type { SurfaceEdits, SurfaceRelief } from '../rules/surface';
import { bodyMetallicity, displayName, isAliveStar, type Body } from './bodies';
import { discoverFromFactory } from './ejecta';
import type { PlanetLife } from './life';
import { orbitAllowed } from '../rules/multiples';
import type { PlanetStats } from '../rules/population';
import { nextRandom } from './rng';
import { companionLight, orbitLimits } from './starSystems';
import { emit, findBody, type World } from './state';
import { UNDER_ICE_TYPE } from '../rules/life';
import { habitableGiantRoll, type Tide } from '../rules/moons';
import { hashSeed, seededRandom } from '../rules/names';
import { MOON_ID_BASE } from './moonIds';
import { bornMoons } from './moons';

/** Una línea del historial del planeta («deshelado en el año 4.100 millones»). */
export interface PlanetHistory {
  year: number;
  kind:
    | 'born'
    | 'type'
    | 'comet'
    | 'asteroid'
    | 'moon'
    | 'decay'
    | 'orbit'
    | 'heat'
    | 'life'
    | 'extinct'
    | 'impact'
    | 'captured'
    | 'civ'
    | 'civ_stage'
    | 'civ_end'
    | 'conquered'
    | 'seceded'
    | 'mutation'
    | 'survived'
    | 'nuclear'
    | 'nuclear_survivor'
    | 'fallout_end'
    | 'steered'
    | 'exodus'
    | 'meteor'
    | 'blight'
    | 'drought'
    | 'flare'
    | 'climate'
    | 'sea_level'
    | 'flooded'
    | 'climate_extinction'
    | 'greenhouse'
    | 'snowball'
    | 'bombardment'
    | 'supervolcano'
    | 'flash_melt'
    | 'defended'
    | 'belt_gathered'
    | 'ocean_found'
    | 'ice_opened'
    | 'freed'
    | 'thawed'
    | 'base'
    | 'probed'
    | 'base_lost'
    | 'terraform';
  /** Tipo nuevo, elemento regalado, escalones de calor, civilización... según `kind`. */
  value?: string | number;
  from?: string;
  /** Quién lo hizo (la civilización que pone una colonia). */
  who?: string;
  /** Por qué pasó (una extinción, una civilización que desaparece...). */
  cause?: string;
  /** Casilla de la superficie donde pasó (meteorito, supervolcán): el render dibuja ahí. */
  tile?: number;
  /** Vida sembrada que no pudo vivir: qué le faltó (ver SeedCheck en sim/lifePowers.ts). */
  unfit?: SeedCheck;
}

/** Lo propio de una luna (rules/moons.ts). Su ángulo es `angle` y su distancia a la estrella, la de su planeta. */
export interface MoonInfo {
  orbit: number;
  tide: Tide;
  ocean: boolean;
  big?: boolean;
  /** Gira alrededor de un gigante (lo copia updateMoons de su planeta cada paso). */
  giant?: boolean;
  /** Ya se sabe que tiene océano (lo sondeó una civilización o la vida brilla en sus grietas). */
  oceanFound?: boolean;
  /** Base de una civilización sobre el hielo (moonColonies.ts): la vida de debajo sigue aparte. */
  base?: MoonBase;
}

/** La base sobre el hielo: de quién, desde cuándo y si ya sondeó el océano. */
export interface MoonBase {
  civId: number;
  since: number;
  probed?: boolean;
}

/** Una zona de la superficie (casilla central y radio en casillas) vacía hasta el año `until`. */
export interface Blight {
  tile: number;
  radius: number;
  until: number;
}

export interface Planet {
  id: number;
  hostId: number;
  name: string;
  cls: PlanetClass;
  type: string;
  /** Distancia a la estrella en UA. */
  distance: number;
  /** Ángulo con el que empezó su órbita (radianes). */
  angle: number;
  /** Brillo de la estrella al formarse (para la escala de la vista y los gigantes helados). */
  baseLuminosity: number;
  /** Masa en Tierras (fase 9). En partidas de antes falta y se deriva con su semilla (massOf). */
  mass?: number;
  bars: Bars;
  /** Elementos presentes (números atómicos). */
  elements: number[];
  /** Escalones de Calentar (+) y enfriar (−). */
  heat: number;
  /** Clima en grados (fase 9): la tendencia, que mueven las civilizaciones; sin él, 0. */
  climate?: number;
  /** Desvíos del clima que acaban solos (un volcán, un invierno de impacto). */
  climateOffsets?: ClimateOffset[];
  /** Último umbral de clima apuntado en su historia (0: ninguno). */
  climateLevel?: number;
  /** Año desde el que el clima está en su umbral de ahora (para los finales sostenidos). */
  climateSince?: number;
  /** Umbral más caliente desde que el clima salió de 0 (sin él, el de ahora; solo si es > 0). */
  climatePeak?: number;
  /**
   * Invernadero descontrolado (sim/climateEndings/runaway.ts): empieza en `start` con el clima en
   * `fromC` y en `until` el planeta es un mundo de lava; `done` cuando ya lo es (no tiene vuelta).
   */
  greenhouse?: { start: number; until: number; fromC: number; done?: boolean };
  /** Bombardeo temprano: `on` mientras dura (ya avisado), `done` cuando acabó. */
  bombardment?: 'on' | 'done';
  /** Supervolcán que una Electrónica vio venir: estalla en `year` en `tile` (defenses.ts). */
  eruption?: { tile: number; year: number; civId: number };
  /** Año en que empezó la bola de nieve temporal (sin ella, no está helado). */
  frozenSince?: number;
  /** Casillas de las ciudades que se hundió el mar al subir (ruinas bajo el agua). */
  sunken?: number[];
  /** Solo las lunas (fase 10): el planeta alrededor del que giran (`hostId` sigue siendo la estrella). */
  hostPlanetId?: number;
  /** Solo las lunas: órbita en radios de su planeta, marea, océano bajo el hielo y si es la grande. */
  moon?: MoonInfo;
  /**
   * Luna helada empujada a la zona templada (sim/moonPowers.ts): sigue helada `chillK` kelvin por
   * debajo hasta el año `until`, y entonces se deshiela.
   */
  thaw?: { until: number; chillK: number };
  /** Civilización que lo terraformó (su bandera en la ficha; sim/terraform.ts). */
  terraformedBy?: number;
  /** Ya ha fabricado sus elementos por desintegración (lleva el icono radiactivo). */
  radioactive: boolean;
  /** Tras una guerra nuclear: año hasta el que el planeta queda radiactivo e inhabitable. */
  fallout?: number;
  /** Año desde el que tiene uranio y torio (cuenta atrás de la desintegración). */
  uraniumSince: number | null;
  bornYear: number;
  /** Fase de la estrella la última vez que se miró (para saber qué cambió el tipo). */
  hostPhase: string;
  history: PlanetHistory[];
  /** Vida del planeta (null: sin vida). */
  life: PlanetLife | null;
  /** Años seguidos cumpliendo las cinco condiciones de la vida. */
  stableYears: number;
  /** Año de la última catástrofe que le alcanzó (supernova cercana...). */
  lastCatastrophe: number | null;
  /** Tiene anillos (restos de un planeta roto contra él). */
  rings: boolean;
  /** Año del choque que lo dejó fundido (océano de magma) y kelvin que le quedan de más. */
  moltenSince: number | null;
  impactHeatK: number;
  /** Gira alrededor de las dos estrellas de una pareja cerrada (le dan luz las dos). */
  circumbinary?: boolean;
  /** Casillas de la superficie que ha cambiado el jugador (fase 5; sin ediciones, no está). */
  surface?: SurfaceEdits;
  /** El jugador le subió tierra cuando no tenía ninguna (Arquitecto de continentes). */
  builtLand?: boolean;
  /** Niveles de relieve puestos a mano (Subir y Hundir; fase 5): casilla → nivel. */
  relief?: SurfaceRelief;
  /** Zonas de la superficie vaciadas por una plaga: nadie funda ciudad en ellas hasta `until`. */
  blights?: Blight[];
  /** Año hasta el que la superficie queda arrasada (marrón y sin plantas) tras una supernova o
   * un rayo gamma. */
  scorchedUntil?: number;
  /** Muestras de su población para la gráfica de la pestaña Vida (rules/population.ts). */
  stats?: PlanetStats;
}

/**
 * Planeta errante: expulsado de su sistema, cruza el mapa en línea recta (dx, dy: dirección, a
 * rules.planets.rogues.speed celdas por paso) hasta que otra estrella lo captura (sim/rogues.ts).
 */
export interface Rogue {
  planet: Planet;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Estrella de la que salió (no lo vuelve a capturar). */
  fromId: number;
  /** Sus lunas, que viajan con él (fase 10). */
  moons?: Planet[];
}

/** Cinturón de asteroides: lo que queda de dos planetas rotos en un choque. */
export interface Belt {
  id: number;
  hostId: number;
  distance: number;
  /** Ángulo donde chocaron (para dibujar cómo se reparte). */
  angle: number;
  bars: Bars;
  elements: number[];
  bornYear: number;
  /** Lo que le queda (1 lleno; cada impacto en un planeta lo vacía un poco). Sin él, 1. */
  left?: number;
}

/**
 * Choque entre planetas en curso: el lanzado viaja `travelSeconds` hasta el otro, se resuelve
 * (`outcome` deja de ser null) y el desenlace se ve `aftermathSeconds` más. Dura segundos reales.
 */
export interface Impact {
  id: number;
  hostId: number;
  strikerId: number;
  targetId: number;
  /** Distancia de la que sale el lanzado y a la que llega (la del otro). */
  fromDistance: number;
  toDistance: number;
  /** Ángulo de órbita del que recibe (para situar el desenlace aunque se rompa). */
  targetAngle: number;
  force: number;
  seconds: number;
  outcome: string | null;
  /** Resultado fijado al lanzarlo (una luna contra su planeta), sin tirar en la tabla. */
  forced?: { outcome: string; level: string };
}

/** Disco que gira unos segundos antes de condensarse en planetas. */
export interface Disk {
  hostId: number;
  count: number;
  seconds: number;
}

/** Entradas que guarda el historial de un planeta (se ven todas en la pestaña Historia). */
export const HISTORY_KEPT = 60;

/** ¿Sigue radiactivo por una guerra nuclear? */
export function inFallout(world: World, p: Planet): boolean {
  return p.fallout !== undefined && world.year < p.fallout;
}

export function planetName(p: Planet): string {
  if (p.name) return p.name;
  return p.id >= MOON_ID_BASE ? `Luna ${p.id - MOON_ID_BASE + 1}` : `Planeta ${p.id}`;
}

export function planetsOf(world: World, hostId: number): Planet[] {
  return world.planets.filter((p) => p.hostId === hostId).sort((a, b) => a.distance - b.distance);
}

/**
 * Los cuerpos donde la vida sigue las reglas de un planeta (comprobaciones, catástrofes,
 * civilizaciones, población): los planetas y las lunas, salvo las de océano bajo el hielo, que
 * tienen las suyas (sim/moonLife.ts). Una luna templada es así un planeta a todos los efectos.
 */
export function lifeBodies(world: World): Planet[] {
  if (world.moons.length === 0) return world.planets;
  const out = [...world.planets];
  for (const m of world.moons) if (m.type !== UNDER_ICE_TYPE) out.push(m);
  return out;
}

/** Un planeta o una luna por su id. */
export function findPlanet(world: World, id: number): Planet | undefined {
  // Una luna empujada fuera de su planeta conserva su id y pasa a world.planets.
  if (id >= MOON_ID_BASE) {
    return world.moons.find((p) => p.id === id) ?? world.planets.find((p) => p.id === id);
  }
  return world.planets.find((p) => p.id === id);
}

/** Quita las lunas de un planeta que ya no está (`moon_lost`, con la causa del planeta). */
export function dropMoonsOf(world: World, planetId: number, cause: string): void {
  const lost = world.moons.filter((m) => m.hostPlanetId === planetId);
  if (lost.length === 0) return;
  world.moons = world.moons.filter((m) => m.hostPlanetId !== planetId);
  for (const m of lost) {
    emit(world, {
      type: 'moon_lost',
      id: m.id,
      planetId,
      hostId: m.hostId,
      moonType: m.type,
      cause,
      hasLife: m.life !== null,
      civId: m.life?.civId ?? null,
      lifeStageIndex: m.life?.stage ?? null,
      name: planetName(m),
    });
  }
}

/**
 * Apunta algo en el historial del planeta. Si pasa de HISTORY_KEPT entradas se olvida la más
 * vieja, salvo el nacimiento, que se queda siempre como primera línea.
 */
export function rememberPlanet(p: Planet, entry: PlanetHistory): void {
  p.history.push(entry);
  if (p.history.length <= HISTORY_KEPT) return;
  p.history.splice(p.history[0]?.kind === 'born' ? 1 : 0, 1);
}

/** Lo que decide el tipo del planeta, con el brillo actual de su estrella. */
export function planetFacts(p: Planet, host: Body, rules: Rules): PlanetFacts {
  return {
    cls: p.cls,
    distanceAU: p.distance,
    luminosity:
      luminosityForPhase(host.phase, host.mass, rules, host.phaseYears) +
      (p.circumbinary ? (host.companionL ?? 0) : 0),
    baseLuminosity: p.baseLuminosity,
    heat: p.heat,
    impactHeatK: p.impactHeatK - (p.thaw?.chillK ?? 0),
    climateC: planetClimateC(p),
    bars: p.bars,
    ...(p.moon
      ? {
          moon: {
            tide: p.moon.tide,
            ocean: p.moon.ocean,
            big: p.moon.big === true,
            giant: p.moon.giant === true,
          },
        }
      : {}),
  };
}

/** Clima de ahora en grados: tendencia + desvíos. */
export function planetClimateC(p: Pick<Planet, 'climate' | 'climateOffsets'>): number {
  return climateTotal(p.climate ?? 0, p.climateOffsets);
}

/**
 * El clima que miran los umbrales: el de arriba más los escalones de Calentar y Enfriar, que
 * cuentan como un grado cada uno y no se pasan con el tiempo (anexo 1 § 3; decisión del diseñador:
 * cada escalón sigue moviendo además `heatStepK` la temperatura, que ya suma planetTemp).
 */
export function thresholdClimateC(p: Pick<Planet, 'climate' | 'climateOffsets' | 'heat'>): number {
  return planetClimateC(p) + (p.heat ?? 0);
}

/** Temperatura media (kelvin) y si está en la zona templada. */
export function planetClimate(
  p: Planet,
  host: Body,
  rules: Rules,
): { tempK: number; temperate: boolean } {
  const tempK = planetTemp(planetFacts(p, host, rules), rules);
  return { tempK, temperate: isTemperate(tempK, rules) };
}

/**
 * Al encenderse una estrella: si su gas tiene metales suficientes, se forma un disco
 * (`disk_formed`) que en diskSeconds se condensa en planetas. Devuelve cuántos saldrán.
 */
export function startDisk(world: World, rules: Rules, star: Body): number {
  if (!isAliveStar(star)) return 0;
  // La pequeña de una pareja cerrada no tiene planetas propios: los de las dos son de la mayor.
  const limits = orbitLimits(world, rules, star);
  if (limits.maxAU <= limits.minAU) return 0;
  const count = jitterCount(
    planetCount(bodyMetallicity(star), star.mass, rules),
    nextRandom(world.rng),
    rules,
  );
  if (count <= 0) return 0;
  world.disks.push({ hostId: star.id, count, seconds: 0 });
  emit(world, {
    type: 'disk_formed',
    id: star.id,
    planets: count,
    name: displayName(star),
    x: star.x,
    y: star.y,
  });
  return count;
}

/** Elementos ya descubiertos cuyo grupo está presente en la composición. */
function elementsIn(world: World, comp: number[], rules: Rules): number[] {
  const groups = new Set(presentGroups(comp, rules));
  return Object.keys(world.discovered)
    .map(Number)
    .filter((z) => groups.has(groupForZ(z)))
    .sort((a, b) => a - b);
}

/** Elige `count` de las órbitas posibles (con el generador del mundo), de dentro afuera. */
function chooseDistances(world: World, rules: Rules, luminosity: number, count: number): number[] {
  const slots = orbitSlots(luminosity, rules);
  const order = slots.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(world.rng) * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const jitter = rules.planets.spacingJitter;
  const scale = systemScale(nextRandom(world.rng), rules);
  return order
    .slice(0, count)
    .sort((a, b) => a - b)
    .map((i) => slots[i]! * scale * (1 + jitter * (nextRandom(world.rng) * 2 - 1)));
}

export const TEMPERATE_GIANT_SALT = 0x54474e54;

/**
 * Gigante en la zona templada (anexo 1 § 2, `habitableGiantOdds`, azar propio de la estrella): el
 * planeta de la zona se hace gigante, o si no hay ninguno, el más cercano se lleva a su centro (si
 * esa órbita es estable). Devuelve su índice en `distances` (que puede cambiar) o -1.
 */
function temperateGiant(
  world: World,
  rules: Rules,
  star: Body,
  baseL: number,
  distances: number[],
  limits: ReturnType<typeof orbitLimits>,
): number {
  const roll = seededRandom(hashSeed(world.mapSeed, star.id, TEMPERATE_GIANT_SALT))();
  const canGiant = star.mass >= rules.planets.giantMinMass;
  if (distances.length === 0 || !habitableGiantRoll(star.type, canGiant, roll)) return -1;
  const [lo, hi] = habitableZone(baseL, rules);
  const mid = Math.sqrt(lo * hi);
  let best = 0;
  for (let i = 1; i < distances.length; i++) {
    if (Math.abs(Math.log(distances[i]! / mid)) < Math.abs(Math.log(distances[best]! / mid))) {
      best = i;
    }
  }
  const d = distances[best]!;
  if (d >= lo && d <= hi) return best;
  if (!orbitAllowed(mid, limits)) return -1;
  distances[best] = mid;
  return best;
}

/** Condensa el disco: crea los planetas y emite `planet_born` por cada uno. */
export function formPlanets(world: World, rules: Rules, star: Body, count: number): Planet[] {
  // En una estrella múltiple solo quedan las órbitas estables (y en una pareja cerrada los
  // planetas giran alrededor de las dos, con la luz de ambas).
  const limits = orbitLimits(world, rules, star);
  const baseL = luminosityForMass(star.mass, rules) + companionLight(world, rules, star, true);
  const distances = chooseDistances(world, rules, baseL, count).filter((d) =>
    orbitAllowed(d, limits),
  );
  const giantAt = temperateGiant(world, rules, star, baseL, distances, limits);
  return distances.map((distance, i) => {
    const roll = () => nextRandom(world.rng);
    // La tirada de siempre se hace igual: el gigante templado no mueve el azar del mundo.
    const rolled = formationClass(
      planetClassAt(distance, baseL, star.mass, rules),
      star.mass >= rules.planets.giantMinMass,
      roll(),
      rules,
    );
    const cls = i === giantAt ? 'giant' : rolled;
    const bars = jitterBars(
      barsFromComposition(star.composition, cls, rules),
      BAR_KEYS.map(() => roll()),
      rules,
    );
    return addPlanet(world, rules, star, { distance, cls, bars, fresh: true });
  });
}

/**
 * Crea un planeta de esa estrella con su distancia, clase y barras (lo demás sale de la estrella:
 * elementos, tipo, lunas y anillos), lo apunta y emite `planet_born`. Lo usan los discos y los
 * escenarios, que traen sus planetas.
 */
export function addPlanet(
  world: World,
  rules: Rules,
  star: Body,
  spec: { distance: number; cls: PlanetClass; bars: Bars; mass?: number; fresh?: boolean },
): Planet {
  const limits = orbitLimits(world, rules, star);
  const baseL = luminosityForMass(star.mass, rules) + companionLight(world, rules, star, true);
  const roll = () => nextRandom(world.rng);
  const { distance, cls } = spec;
  const id = world.nextPlanetId++;
  // La masa usa su propio azar (no mueve el del mundo): sale del disco donde nace.
  const mass =
    spec.mass ??
    formationMass(
      {
        cls,
        starMass: star.mass,
        metallicity: bodyMetallicity(star),
        iceRatio: distance / iceLineAU(baseL, rules),
        roll: sizeRoll(id, world.year, rules),
      },
      rules,
    );
  // Recién formado del disco, el tamaño decide cuánta agua retiene (los escenarios traen la suya).
  const bars = spec.fresh ? bornWater(spec.bars, sizeCategory(cls, mass, rules)) : spec.bars;
  // Mismo orden de tiradas que antes de las lunas (ángulo, lunas, anillos): la partida no cambia.
  const angle = nextRandom(world.rng) * Math.PI * 2;
  const moonRoll = roll();
  const p: Planet = {
    id,
    hostId: star.id,
    name: '',
    cls,
    type: '',
    distance,
    angle,
    baseLuminosity: baseL,
    mass,
    bars,
    // Lo sembrado a mano en su nube, seguro (aunque su grupo sea poco).
    elements: mergeSeeds(elementsIn(world, star.composition, rules), seededElements(world, star)),
    heat: 0,
    radioactive: false,
    uraniumSince: null,
    bornYear: world.year,
    hostPhase: star.phase,
    history: [],
    life: null,
    stableYears: 0,
    lastCatastrophe: null,
    rings: initialRings(cls, roll(), rules),
    moltenSince: null,
    impactHeatK: 0,
    circumbinary: limits.circumbinary,
  };
  p.type = classifyPlanet(planetFacts(p, star, rules), rules);
  rememberPlanet(p, { year: world.year, kind: 'born', value: p.type });
  world.planets.push(p);
  const { temperate } = planetClimate(p, star, rules);
  const moons = bornMoons(world, rules, p, star, moonRoll);
  emit(world, {
    type: 'planet_born',
    moons: moons.length,
    id: p.id,
    hostId: star.id,
    planetType: p.type,
    planetClass: cls,
    temperate,
    distance,
    x: star.x,
    y: star.y,
  });
  return p;
}

/** Los discos giran en segundos reales; al acabar, se condensan. */
export function updateDisks(world: World, rules: Rules, seconds: number): void {
  if (world.disks.length === 0) return;
  world.disks = world.disks.filter((d) => {
    const host = findBody(world, d.hostId);
    if (!host) return false;
    d.seconds += seconds;
    if (d.seconds < rules.planets.diskSeconds) return true;
    formPlanets(world, rules, host, d.count);
    return false;
  });
}

/**
 * Recalcula el tipo con el brillo actual y emite `planet_type_changed` si cambia. `cause` es la
 * fase nueva de la estrella (`red_giant`, `white_dwarf`...) o el poder que lo provocó.
 */
export function reclassify(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  cause?: string,
): boolean {
  const phaseChanged = host.phase !== p.hostPhase;
  p.hostPhase = host.phase;
  const next = classifyPlanet(planetFacts(p, host, rules), rules);
  if (next === p.type) return false;
  const from = p.type;
  p.type = next;
  rememberPlanet(p, { year: world.year, kind: 'type', value: next, from });
  emit(world, {
    type: 'planet_type_changed',
    id: p.id,
    hostId: host.id,
    fromType: from,
    planetType: next,
    cause: cause ?? (phaseChanged ? host.phase : 'other'),
    temperate: planetClimate(p, host, rules).temperate,
    x: host.x,
    y: host.y,
  });
  return true;
}

/** Quita un planeta y lo apunta en el diario. */
export function destroyPlanet(
  world: World,
  p: Planet,
  cause: string,
  x?: number,
  y?: number,
): void {
  world.planets = world.planets.filter((q) => q.id !== p.id);
  if (p.moon) world.moons = world.moons.filter((q) => q.id !== p.id);
  dropMoonsOf(world, p.id, cause);
  emit(world, {
    type: 'planet_destroyed',
    id: p.id,
    hostId: p.hostId,
    planetType: p.type,
    name: planetName(p),
    cause,
    hasLife: p.life !== null,
    civId: p.life?.civId ?? null,
    lifeStageIndex: p.life?.stage ?? null,
    x,
    y,
  });
}

/**
 * Un planeta sale despedido de su sistema (`planet_ejected`). Si se sabe desde dónde, sigue como
 * planeta errante (sim/rogues.ts) en una dirección al azar.
 */
export function ejectPlanet(world: World, p: Planet, cause: string, x?: number, y?: number): void {
  world.planets = world.planets.filter((q) => q.id !== p.id);
  if (p.moon) world.moons = world.moons.filter((q) => q.id !== p.id);
  const rogue = typeof x === 'number' && typeof y === 'number';
  emit(world, {
    type: 'planet_ejected',
    id: p.id,
    hostId: p.hostId,
    planetType: p.type,
    name: planetName(p),
    cause,
    hasLife: p.life !== null,
    civId: p.life?.civId ?? null,
    lifeStageIndex: p.life?.stage ?? null,
    rogue,
    x,
    y,
  });
  // Sin estrella no hay vida que aguante (el diario la da por acabada con este mismo evento).
  p.life = null;
  p.stableYears = 0;
  if (!rogue) {
    dropMoonsOf(world, p.id, cause);
    return;
  }
  // Sus lunas se van con él (y vuelven a girar a su alrededor si otra estrella lo captura).
  const moons = world.moons.filter((m) => m.hostPlanetId === p.id);
  world.moons = world.moons.filter((m) => m.hostPlanetId !== p.id);
  const a = nextRandom(world.rng) * Math.PI * 2;
  world.rogues.push({
    planet: p,
    x: x!,
    y: y!,
    dx: Math.cos(a),
    dy: Math.sin(a),
    fromId: p.hostId,
    ...(moons.length > 0 ? { moons } : {}),
  });
}

/**
 * Supernova de su estrella: los planetas cercanos se evaporan (`planet_destroyed`) y los lejanos
 * salen despedidos (`planet_ejected`), porque la estrella pierde de golpe casi toda su masa.
 * Ambos con causa `supernova`.
 */
export function blastSystem(
  world: World,
  rules: Rules,
  star: Body,
): { destroyed: number; ejected: number } {
  const out = { destroyed: 0, ejected: 0 };
  for (const p of planetsOf(world, star.id)) {
    const limit = rules.planets.supernovaVaporizeAU * Math.sqrt(Math.max(p.baseLuminosity, 0));
    if (p.distance < limit) {
      destroyPlanet(world, p, 'supernova', star.x, star.y);
      out.destroyed++;
    } else {
      ejectPlanet(world, p, 'supernova', star.x, star.y);
      out.ejected++;
    }
  }
  removeBeltsOf(world, star.id);
  return out;
}

/** Desintegración: un rocoso con uranio y torio fabrica polonio, radón... tras delayMy. */
function updateDecay(world: World, rules: Rules, p: Planet, host: Body): void {
  const d = rules.lateElements.decay;
  if (!rules.laws.decay || p.radioactive || p.cls !== 'rocky') return;
  if (!d.needs.every((z) => p.elements.includes(z))) {
    p.uraniumSince = null;
    return;
  }
  p.uraniumSince ??= world.year;
  if (world.year - p.uraniumSince < d.delayMy * 1e6) return;
  p.radioactive = true;
  rememberPlanet(p, { year: world.year, kind: 'decay' });
  emit(world, {
    type: 'decay_elements',
    id: p.id,
    hostId: host.id,
    name: planetName(p),
    x: host.x,
    y: host.y,
  });
  const fresh = discoverFromFactory(world, rules, 'decay', [planetName(p)], host.x, host.y);
  for (const z of fresh) if (!p.elements.includes(z)) p.elements.push(z);
}

/** Los cinturones de una estrella desaparecen con ella. */
export function removeBeltsOf(world: World, hostId: number): void {
  world.belts = world.belts.filter((b) => b.hostId !== hostId);
}

/** El océano de magma se va enfriando hasta desaparecer. */
function coolMagma(world: World, rules: Rules, p: Planet): void {
  if (p.moltenSince === null) return;
  p.impactHeatK = magmaHeat(world.year - p.moltenSince, rules);
  if (p.impactHeatK <= 0) p.moltenSince = null;
}

/** Cada paso: planetas sin estrella se pierden, los demás miran su tipo y su uranio. */
export function updatePlanets(world: World, rules: Rules): void {
  for (const b of world.belts) if (!findBody(world, b.hostId)) removeBeltsOf(world, b.hostId);
  for (const p of [...world.planets]) {
    const host = findBody(world, p.hostId);
    if (!host) {
      destroyPlanet(world, p, 'host_lost');
      continue;
    }
    coolMagma(world, rules, p);
    reclassify(world, rules, p, host);
    updateDecay(world, rules, p, host);
  }
}

// ——— Lo que hacen los poderes de sistema ———

function hostOf(world: World, p: Planet): Body | undefined {
  return findBody(world, p.hostId);
}

/** Cometa de hielo: sube la barra de agua. */
export function cometHit(world: World, rules: Rules, p: Planet): void {
  const host = hostOf(world, p);
  p.bars = normalizeBars({ ...p.bars, water: p.bars.water + rules.planets.cometWater });
  rememberPlanet(p, { year: world.year, kind: 'comet' });
  emit(world, { type: 'comet_hit', id: p.id, hostId: p.hostId, x: host?.x, y: host?.y });
  if (host) reclassify(world, rules, p, host, 'comet');
}

/**
 * La barra que engorda un asteroide de este elemento, o null si es un elemento traza (litio,
 * berilio, boro y todo lo que pesa más que el hierro: cobre, oro, lantánidos, uranio...). Una
 * roca de uranio no pesa nada al lado de un planeta: solo trae el elemento.
 */
export function asteroidBar(z: number): keyof Bars | null {
  if (CARBON_ELEMENTS.includes(z)) return 'carbon';
  if (IRON_ELEMENTS.includes(z)) return 'iron';
  const g = groupForZ(z);
  if (g === 0 || g === 1) return 'gases';
  if (g === 3) return 'water';
  if (g === 4) return 'rock';
  return null;
}

/** Asteroide de regalo: añade al planeta un elemento ya descubierto. */
export function giftAsteroid(world: World, rules: Rules, p: Planet, z: number): boolean {
  if (!world.discovered[z]) return false;
  const host = hostOf(world, p);
  if (!p.elements.includes(z)) {
    p.elements.push(z);
    p.elements.sort((a, b) => a - b);
  }
  const bar = asteroidBar(z);
  if (bar) p.bars = normalizeBars({ ...p.bars, [bar]: p.bars[bar] + rules.planets.asteroidAmount });
  rememberPlanet(p, { year: world.year, kind: 'asteroid', value: z });
  emit(world, { type: 'asteroid_gift', id: p.id, hostId: p.hostId, z, x: host?.x, y: host?.y });
  if (host) reclassify(world, rules, p, host, 'asteroid');
  return true;
}

/** Calentar (+1) o enfriar (−1) un escalón. */
export function heatPlanet(world: World, rules: Rules, p: Planet, dir: 1 | -1): void {
  const host = hostOf(world, p);
  p.heat += dir;
  rememberPlanet(p, { year: world.year, kind: 'heat', value: p.heat });
  emit(world, { type: 'planet_heated', id: p.id, heat: p.heat, x: host?.x, y: host?.y });
  if (host) reclassify(world, rules, p, host, dir > 0 ? 'heat' : 'cool');
}

export type MoveOutcome = 'moved' | 'ejected' | 'impact' | 'busy';

/** ¿Está este planeta en medio de un choque (antes del impacto)? */
export function inImpact(world: World, p: Planet): boolean {
  return world.impacts.some(
    (i) => i.outcome === null && (i.strikerId === p.id || i.targetId === p.id),
  );
}

/**
 * Empujar un planeta a otra órbita. Más allá de ejectAU × √L sale despedido (`planet_ejected`).
 * Si su nueva órbita cae sobre la de otro planeta, empieza un choque (`planet_launched`) que se
 * ve y se resuelve en sim/impacts.ts según los dos planetas y la fuerza del golpe.
 */
export function movePlanet(world: World, rules: Rules, p: Planet, distance: number): MoveOutcome {
  if (inImpact(world, p)) return 'busy';
  const host = hostOf(world, p);
  const scale = Math.sqrt(Math.max(p.baseLuminosity, 1e-9));
  if (distance > rules.planets.ejectAU * scale) {
    ejectPlanet(world, p, 'push', host?.x, host?.y);
    return 'ejected';
  }
  const target = world.planets.find(
    (q) =>
      q.id !== p.id &&
      q.hostId === p.hostId &&
      Math.abs(Math.log(distance / q.distance)) < rules.planets.collisionGap,
  );
  if (target) {
    if (inImpact(world, target)) return 'busy';
    const impact: Impact = {
      id: world.nextImpactId++,
      hostId: p.hostId,
      strikerId: p.id,
      targetId: target.id,
      fromDistance: p.distance,
      toDistance: target.distance,
      targetAngle: target.angle,
      force: impactForce(p.distance, target.distance),
      seconds: 0,
      outcome: null,
    };
    world.impacts.push(impact);
    emit(world, {
      type: 'planet_launched',
      id: p.id,
      targetId: target.id,
      hostId: p.hostId,
      force: impact.force,
      x: host?.x,
      y: host?.y,
    });
    return 'impact';
  }
  // En una estrella múltiple, fuera de las órbitas estables sale despedido.
  if (host && !orbitAllowed(distance, orbitLimits(world, rules, host))) {
    ejectPlanet(world, p, 'unstable_orbit', host.x, host.y);
    return 'ejected';
  }
  p.distance = Math.max(distance, 1e-3);
  rememberPlanet(p, { year: world.year, kind: 'orbit', value: p.distance });
  if (host) reclassify(world, rules, p, host, 'orbit');
  return 'moved';
}

/** Tira el planeta al agujero negro más cercano a su estrella. False si no hay ninguno. */
export function throwIntoBlackHole(world: World, p: Planet): boolean {
  const host = hostOf(world, p);
  const holes = world.bodies.filter((b) => b.phase === 'black_hole');
  if (holes.length === 0) return false;
  const hx = host?.x ?? 0;
  const hy = host?.y ?? 0;
  holes.sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy));
  const bh = holes[0]!;
  destroyPlanet(world, p, 'black_hole', bh.x, bh.y);
  return true;
}

/** Pone nombre a un planeta (`planet_named`). */
export function namePlanet(world: World, p: Planet, name: string): boolean {
  const clean = name.trim().slice(0, 24);
  if (!clean || clean === p.name) return false;
  p.name = clean;
  const host = hostOf(world, p);
  emit(world, { type: 'planet_named', id: p.id, name: clean, x: host?.x, y: host?.y });
  return true;
}
