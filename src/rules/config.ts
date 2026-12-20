// Tipos de data/rules.json. Los números los decide el diseñador en ese archivo, nunca aquí.
import type { BoatRules } from './shore';
import rulesJson from '../../data/rules.json';

export interface StarBand {
  max: number;
  type: string;
}

/** Una fábrica de elementos (sección 4 del GDD): qué ilumina y qué echa al gas. */
export interface Factory {
  /** Elementos cuyo `source` en elements.json coincide se descubren. */
  sources: string[];
  /** Elementos extra que se descubren por número atómico. */
  elements: number[];
  /** Fracción de la masa expulsada que se convierte en cada grupo (por nombre de grupo). */
  yields: Record<string, number>;
  /** Radio del gas expulsado, en celdas: base + perSolar × masa, hasta max. */
  radius: { base: number; perSolar: number; max: number };
  /** Parte del CNO fabricado que es carbono (el resto, oxígeno y nitrógeno). */
  carbonShare?: number;
  /** Parte del neón–hierro fabricado que es hierro (el resto, roca). */
  ironShare?: number;
}

/**
 * Masa al formarse, por clase: baseMass (Tierras) × masa de la estrella ^ starExponent ×
 * (metalicidad / solar) ^ metalExponent × (distancia / línea de hielo) ^ distanceExponent, con la
 * razón de distancias entre minRatio y maxRatio y el resultado entre min y max. Los planetas de
 * antes de tener masa usan legacyRatio (no se sabe dónde nacieron).
 */
export interface SizeMassRules {
  baseMass: number;
  starExponent: number;
  metalExponent: number;
  distanceExponent: number;
  minRatio: number;
  maxRatio: number;
  legacyRatio: number;
  min: number;
  max: number;
}

/** Píxeles de radio en la vista de sistema: de minPx a maxPx según el radio (en Tierras). */
export interface SizePxRules {
  minPx: number;
  maxPx: number;
  minRadius: number;
  maxRadius: number;
}

/** Una categoría de tamaño (tabla en orden: la primera de su clase con masa ≤ maxMass). */
export interface SizeCategory {
  id: string;
  label: string;
  cls: string;
  /** null: sin tope. */
  maxMass: number | null;
  /** Fracción de su agua y su aire que pierde cada millón de años (los pequeños). */
  loseVolatilesPerMy?: number;
  /** Al nacer retiene su agua × waterKeep. */
  waterKeep?: number;
  /** Población por ciudad × popFactor. */
  popFactor?: number;
  /** Etapa → cuánto más dura la etapa de antes de llegar a ella («trampa de la supertierra»). */
  stageTime?: Record<string, number>;
}

export interface PlanetSizeRules {
  seedSalt: number;
  /** Variación al azar: × e^(spread × (2·azar − 1)). */
  spread: number;
  solarMetallicity: number;
  /** Tope del factor de la metalicidad: [mínimo, máximo]. */
  metalLimits: number[];
  rocky: SizeMassRules;
  giant: SizeMassRules;
  /** Radio en Tierras: rocoso masa^rockyExponent; gigante giantCoef × masa^giantExponent hasta giantMax. */
  radius: { rockyExponent: number; giantCoef: number; giantExponent: number; giantMax: number };
  px: { rocky: SizePxRules; giant: SizePxRules };
  categories: SizeCategory[];
}

/** Números de los planetas (sección 6 del GDD). Distancias en UA, temperaturas en kelvin. */
export interface PlanetRules {
  /** Metalicidad mínima del gas para que haya disco y planetas. */
  minMetallicity: number;
  maxCount: number;
  /** Zona templada: entre habitable[0] × √L y habitable[1] × √L. */
  habitable: number[];
  /** Línea de hielo: iceLine × √L. */
  iceLine: number;
  /** Metalicidad con la que sale el número máximo de planetas. */
  fullMetallicity: number;
  /** Las estrellas de menos de 1 sol tienen menos planetas: × masa ^ countMassExponent. */
  countMassExponent: number;
  /** Las órbitas se reparten en progresión geométrica entre innerAU y outerAU (× √L). */
  innerAU: number;
  outerAU: number;
  spacingJitter: number;
  /** Fuera de la línea de hielo salen gigantes si la estrella tiene al menos esta masa. */
  giantMinMass: number;
  /** Más allá de iceGiantFactor × línea de hielo, el gigante es helado. */
  iceGiantFactor: number;
  /** Segundos reales que gira el disco antes de condensarse en planetas. */
  diskSeconds: number;
  /** Brillo L = M ^ luminosityExponent. */
  luminosityExponent: number;
  /** La gigante roja multiplica su brillo por esto. */
  redGiantBrightness: number;
  /** Brillo de las estrellas de neutrones y los agujeros negros (la enana blanca se enfría). */
  remnantLuminosity: number;
  /** T = equilibriumK × L ^ 0,25 / √d. */
  equilibriumK: number;
  /** A partir de lavaK un rocoso es de lava; por debajo de snowK, bola de nieve. */
  lavaK: number;
  snowK: number;
  /** Fracción de agua mínima para ser oceánico. */
  oceanWater: number;
  /** Planeta de hierro si hierro ≥ ironRatio × roca. */
  ironRatio: number;
  /** Cuánto hidrógeno y helio retiene un planeta rocoso. */
  rockyGasRetention: number;
  /** Un grupo cuenta como presente si es al menos esta fracción de los metales del planeta. */
  elementPresence: number;
  /** Agua que añade un cometa, cuánto aporta un asteroide y kelvin de cada escalón de calor. */
  cometWater: number;
  asteroidAmount: number;
  /** Cometas y asteroides lanzados: segundos reales de viaje y de golpe tras chocar. */
  bolides: { travelSeconds: number; aftermathSeconds: number };
  heatStepK: number;
  /** Más allá de ejectAU × √L un planeta sale despedido del sistema. */
  ejectAU: number;
  /** Dos órbitas más cerca que este margen (en logaritmo de la distancia) chocan. */
  collisionGap: number;
  /**
   * Cuando su estrella hace supernova, los planetas a menos de supernovaVaporizeAU × √L (L: brillo
   * con que nació la estrella) se evaporan; los de más lejos salen despedidos.
   */
  supernovaVaporizeAU: number;
  /** Masa, radio y categoría de tamaño de los planetas (rules/planetSizes.ts). */
  sizes: PlanetSizeRules;
  /** Azar al formarse un sistema (rules/planets.ts, «formación»). */
  formation: {
    /** Todo el sistema se estira o encoge entre estos factores (mueve la línea de hielo). */
    scaleMin: number;
    scaleMax: number;
    /** Planetas de más o de menos, hasta este número. */
    countJitter: number;
    /** Cada barra de composición varía hasta ± esta fracción. */
    barJitter: number;
    /** Probabilidad de un gigante dentro de la línea de hielo (júpiter caliente). */
    hotGiantChance: number;
    /** Probabilidad de un rocoso helado fuera de la línea de hielo. */
    rockyBeyondIceChance: number;
    /** Lunas como máximo al nacer, por clase. */
    /** Probabilidad de nacer con anillos, por clase. */
    rings: { rocky: number; giant: number };
  };
  /**
   * Planetas errantes: celdas por paso a las que cruzan el mapa, y a qué distancia (celdas) se
   * los traga un agujero negro. Una estrella viva los captura dentro de su gravedad entera
   * (`fullGravityCells` de rules/physics.ts), no a `captureCells`.
   */
  rogues: { speed: number; captureCells: number };
  /** Choques entre planetas (se ven: viaje, impacto y desenlace). */
  impacts: ImpactRules;
  /** Vueltas por segundo de la órbita más interior en la vista de sistema. */
  orbitSpeed: number;
  /** Tercera ley de Kepler: años = UA^auExponent / masa^massExponent (masa en soles). */
  orbit: {
    auExponent: number;
    massExponent: number;
    daysPerYear: number;
    /** Cuánto puede apartarse un año del nuestro para contar como «terrestre» (fracción). */
    earthYearTolerance: number;
    /** Proporciones entre años que cuentan como resonancia ([2, 1]: uno tarda el doble). */
    resonances: number[][];
    resonanceTolerance: number;
    /** Tope de vueltas por segundo en la vista: por encima, un planeta no se puede tocar. */
    maxTurnsPerSecond: number;
  };
}

/**
 * Choques entre planetas. La fuerza del golpe es |ln(distancia nueva / distancia vieja)|: cuanto
 * más lejos se lanza un planeta, más fuerte llega.
 */
export interface ImpactRules {
  /** Segundos reales del viaje hasta el impacto y del desenlace que se ve después. */
  travelSeconds: number;
  aftermathSeconds: number;
  /** Fuerza hasta la que el golpe es suave, desde la que es fuerte y desde la que es brutal
   * (entre suave y fuerte, medio). */
  softMax: number;
  hardMin: number;
  brutalMin: number;
  /** Una bola de nieve que choca con un rocoso le da el agua de tantos cometas. */
  waterComets: number;
  /** Kelvin que suma un océano de magma y millones de años que tarda en enfriarse del todo. */
  magmaK: number;
  magmaMy: number;
  /** Parte de las barras del planeta tragado que se suma al gigante. */
  swallowShare: number;
  /** Despojo de hierro: parte de todo lo que no es hierro que le queda al planeta golpeado. */
  stripKeep: number;
  /** Probabilidad de que un golpe sea rasante (uno brutal y rasante lanza fuera al pequeño). */
  grazeChance: number;
  /** Soles de la enana marrón que nace de dos gigantes que chocan a lo bestia. */
  brownDwarfMass: number;
  /** Probabilidad de que los restos de un planeta con vida siembren otro del sistema. */
  debrisLifeChance: number;
}

/** Elementos que aparecen tarde: rayos cósmicos, desintegración y efímeros. */
export interface LateElementRules {
  cosmicRays: { after: string[]; delayMy: number };
  decay: { delayMy: number; needs: number[] };
  ephemeral: { elements: number[]; delaySeconds: number; seconds: number };
}

/**
 * Elementos que pide una etapa: un número atómico, o «todos» / «alguno» de una lista (que a su
 * vez puede llevar más listas). Así se escribe «cobre y estaño, o hierro».
 */
export type Requirement = number | { all: Requirement[] } | { any: Requirement[] };

/** Una etapa de la vida (tabla de la sección 7 del GDD). */
export interface StageRules {
  id: string;
  label: string;
  /** Millones de años en esta etapa antes de intentar la siguiente (null: para siempre). */
  durationMy: number | null;
  /** Elementos que hacen falta en el planeta para entrar en ella. */
  requires?: Requirement;
  /** Millones de años sin colapsos ni catástrofes que hacen falta para entrar en ella. */
  stableMy?: number;
  /** Fábrica de elementos sintéticos que trabaja en esta etapa (lab_atom...). */
  lab?: string;
  /** Al entrar, riesgo único de autodestrucción (atomSelfDestruct). */
  selfDestruct?: boolean;
  /** Sistemas que tiene que tener la civilización para entrar en ella (la Galáctica). */
  minSystems?: number;
}

/**
 * Lo que hace una galáctica cada `everyMy` (src/sim/galactic/): apartar su estrella de un peligro
 * a dangerCells o menos (empujón de pushCells), encender una estrella con el gas que haya a
 * radiusCells de un sistema suyo (si junta minSolar soles) y formar un planeta con el polvo a
 * radiusCells de su estrella (minSolar soles).
 */
export interface GalacticRules {
  everyMy: number;
  shield: { dangerCells: number; pushCells: number };
  ignite: { radiusCells: number; minSolar: number };
  formPlanet: { radiusCells: number; minSolar: number };
}

export interface Personality {
  id: string;
  label: string;
  alliance: number;
  expansionPace: number;
  labPace: number;
}

export interface PopulationRules {
  perCity: number[];
  firstCityShare: number;
  animalsPerTile: number;
  microbesPerTile: number;
  dropShare: number;
  samples: number;
}

/** Números de la vida y las civilizaciones (sección 7 del GDD). */
export interface LifeRules {
  /** Millones de años seguidos cumpliendo las cinco condiciones para que aparezca la vida. */
  stableMy: number;
  /** Una supernova a esta distancia (celdas) o menos es una catástrofe. */
  supernovaDangerCells: number;
  /** Cada collapseEveryMy, probabilidad de colapso interno (baja una etapa). */
  collapseChance: number;
  collapseEveryMy: number;
  /** Probabilidad de autodestruirse al entrar en una etapa con selfDestruct. */
  atomSelfDestruct: number;
  /** Millones de años que un planeta queda radiactivo tras una guerra nuclear (autodestrucción). */
  falloutMy: number;
  /** Cada cuántos años se miran las condiciones y las etapas. */
  checkYears: number;
  /** Tipos de planeta donde puede haber vida (si están en la zona templada). */
  types: string[];
  /** Fracción mínima de la barra de agua. */
  minWater: number;
  /** Elementos que tienen que estar en el planeta (carbono, hidrógeno, nitrógeno...). */
  chnops: number[];
  /** La estrella tiene que tener al menos esta vida por delante (millones de años). */
  minStarLifeLeftMy: number;
  /** Tipos de estrella con fogonazos (alcanzan stars.flare.radiusAU). */
  flareStarTypes: string[];
  /** Eventos que cuentan como supernova cercana. */
  dangerEvents: string[];
  /** Cada cuánto fabrica un elemento sintético una civilización con laboratorio. */
  lab: { everyMyMin: number; everyMyMax: number };
  /** Etapa en la que la vida pasa a ser una civilización con nombre y bandera. */
  civFrom: string;
  /** Etapa desde la que una civilización sabe hacer cada cosa. */
  abilities: {
    /** Detecta a las civilizaciones de su mismo sistema (y se alía o pelea con ellas). */
    detect: string;
    /** Coloniza los planetas de sus sistemas. */
    colonize: string;
    /** Reclama sistemas (con naves, sin límite de alcance: sim/ships.ts). */
    claim: string;
    /** Sobrevive a una supernova cercana. */
    surviveSupernova: string;
    /** Vive en planetas que ya no son habitables (cúpulas): el clima no la mata. */
    surviveClimate: string;
    /** Si su planeta se abrasa (gigante roja), se muda a otro de su sistema que aguante. */
    evacuate: string;
    /** Mueve sus planetas a la zona templada cuando su estrella cambia (gigante, enana blanca). */
    steerPlanet: string;
    /** Flota: varias naves a la vez y mucho más rápidas (`expansion.fleet`). */
    fleet: string;
    /** Aparta su estrella de un peligro cercano (como Empujar). */
    shieldStar: string;
    /** Enciende una estrella con el gas de sus sistemas (como Comprimir). */
    igniteStar: string;
    /** Forma un planeta con el polvo de un sistema suyo (el disco de siempre). */
    formPlanet: string;
    /** Deshace en polvo un planeta sin vida que no puede colonizar y forma otro. */
    recyclePlanet: string;
    /** Ve venir el supervolcán de su planeta y evacúa la zona (sim/natural/defenses.ts). */
    predictEruption: string;
    /** Desvía los asteroides del cinturón que van a su planeta natal. */
    deflectHome: string;
    /** Desvía los asteroides del cinturón que van a cualquiera de sus planetas. */
    deflectAll: string;
    /** La gente de sus pueblos corre a refugiarse cuando llega un fogonazo (data/reactions.json). */
    shelterFlare: string;
    /** Con una plaga, la gente de sus pueblos se queda en casa (cuarentena). */
    quarantine: string;
    /** Junto a sus pueblos pastan animales domesticados (data/fauna.json, `tame`). */
    domesticate: string;
  };
  /** Ritmos y umbrales de las habilidades galácticas. */
  galactic: GalacticRules;
  /**
   * Por encima de domeMaxK ni las cúpulas aguantan. Quien se muda pierde entre lossMin y lossMax
   * de su gente y la recupera en recoverMy.
   */
  exodus: { domeMaxK: number; lossMin: number; lossMax: number; recoverMy: number };
  expansion: {
    /** Cada cuánto coloniza un planeta de sus sistemas. */
    colonyEveryMy: number;
    /** Tipos de planeta que puede colonizar. */
    colonyTypes: string[];
    /** Cada cuánto reclama un sistema nuevo. */
    claimEveryMy: number;
    /** Velocidad de las naves interestelares (celdas por millón de años); sin límite de alcance. */
    shipCellsPerMy: number;
    /** Con la habilidad `fleet`: naves a la vez, su velocidad y cada cuánto lanza una. */
    fleet: { ships: number; shipCellsPerMy: number; claimEveryMy: number };
    /**
     * Freno por tamaño: por encima de `sprawlFrom` sistemas, el tiempo entre reclamaciones se
     * multiplica por 1 + (sistemas − sprawlFrom) / sprawlSystems. Cuanto más grande, más despacio.
     */
    sprawlFrom: number;
    sprawlSystems: number;
    /**
     * Secesión: desde `minSystems`, cada comprobación tiene `chancePerMy` (por millón de años) de
     * que su sistema más lejano a la capital se independice con `share` de sus sistemas (los más
     * cercanos a él), `stageDrop` etapas por debajo.
     */
    secession: { minSystems: number; chancePerMy: number; share: number; stageDrop: number };
  };
  /**
   * Personalidades de civilización: `alliance` se suma a la probabilidad de aliarse; los ritmos
   * multiplican el tiempo entre colonias y reclamaciones (expansionPace) y entre elementos de
   * laboratorio (labPace): menos de 1 es más deprisa.
   */
  /**
   * Cuánto pesa la esperanza de vida de la raza (races.json `lifespan`) en sus ritmos: el del
   * laboratorio × vida^−lab y el de la expansión × vida^expansion (rules/civs.ts `civBias`).
   */
  longevity: { lab: number; expansion: number };
  personalities: Personality[];
  /** Guerras: probabilidad de que gane la menos favorita y de aliarse con un vecino. */
  war: { surprise: number; allianceChance: number };
  /**
   * Varias civilizaciones en un planeta (src/sim/sharedPlanets.ts): al llegar a civFrom, con
   * birthChance nacen hasta extraMax más a la vez; las de un mismo planeta se alían o pelean
   * (según su personalidad) tras meetAfterMy de convivir; y una interestelar que llega a un
   * sistema ajeno se asienta en un planeta ocupado con settleChance (si no, hay guerra).
   */
  sharedPlanet: {
    birthChance: number;
    extraMax: number;
    meetAfterMy: number;
    settleChance: number;
  };
  /** La Plaga quita esta fracción de sus sistemas (redondeando hacia abajo). */
  plague: { systemsLost: number };
  /**
   * Población (rules/population.ts): habitantes por ciudad en cada etapa desde Tribus (la primera
   * etapa empieza en firstCityShare de la suya), animales por casilla con vida compleja, microbios
   * por casilla de mar teñida, caída que sale en rojo (fracción) y muestras que guarda la gráfica.
   */
  population: PopulationRules;
  /**
   * Panspermia: cada millón de años, probabilidad de que un planeta con vida siembre otro
   * habitable a reachCells o menos; y de que un cometa lanzado a un planeta de un sistema con vida
   * lleve microbios.
   */
  panspermia: { chancePerMy: number; reachCells: number; cometChance: number };
  /** Estallido de rayos gamma: ancho y largo del rayo en celdas. */
  grb: { widthCells: number; lengthCells: number };
  stages: StageRules[];
}

/** Estrellas dobles, triples... (sim/multiples.ts, reglas puras en rules/multiples.ts). */
export interface MultipleRules {
  /** Estrellas como mucho en un sistema. */
  maxStars: number;
  /** Al encenderse una protoestrella de al menos minSplitMass: probabilidad de partirse en dos. */
  splitChance: number;
  minSplitMass: number;
  /** Probabilidad de cada estrella de más después de la pareja (triple, cuádruple...). */
  extraChance: number;
  /** Peso mínimo de cada compañera frente a la primera (0..1). */
  massShareMin: number;
  /** Separación de la pareja central al nacer, en UA (al azar en escala logarítmica). */
  sepAU: number[];
  /** Una pareja central a menos de closeAU es «cerrada»: los planetas giran alrededor de las dos. */
  closeAU: number;
  /** Cada estrella de fuera gira a al menos hierarchyFactor × la separación de la de dentro. */
  hierarchyFactor: number;
  /** Órbita liga dos cuerpos a menos de bindCells; a menos de tightCells, en pareja cerrada. */
  bindCells: number;
  tightCells: number;
  /** Captura: dos cuerpos a menos de captureCells y más lentos que captureSpeed (celdas/paso). */
  captureCells: number;
  captureSpeed: number;
  /** Radio en el mapa: al menos mapMinCells + nivel × mapLevelCells (las parejas reales son
   * mucho más pequeñas que una casilla). */
  mapMinCells: number;
  mapLevelCells: number;
  /** Vueltas por segundo real de la pareja central (las de fuera, más despacio). */
  turnsPerSecond: number;
  /** Planetas alrededor de las dos: más allá de pTypeFactor × separación. Alrededor de una:
   * por dentro de sTypeFactor × la distancia a la compañera más cercana. */
  pTypeFactor: number;
  sTypeFactor: number;
  /** Paso de gas en una pareja a menos de transferAU: soles por millón de años. */
  transferAU: number;
  transferPerMy: number;
  minDonorMass: number;
  /** Una enana blanca que recibe gas hace una nova cada novaEveryMy. */
  novaEveryMy: number;
  /** Dos cadáveres en pareja se acercan esta fracción por millón de años hasta mergeAU. */
  inspiralPerMy: number;
  mergeAU: number;
  /** Supernova en el sistema: probabilidad de que la compañera salga disparada, y su velocidad. */
  unbindChance: number;
  runawaySpeed: number;
  /** La vida en un planeta con dos soles necesita este múltiplo de estabilidad. */
  circumbinaryLifePace: number;
}

/** Desastres que se sueltan en la superficie (radios en casillas, tiempos en millones de años). */
export interface SurfaceDisasterRules {
  /** Cráter de `radius`; si solo hay vida compleja (sin civilización), extinctionChance de
   * devolverla a microbios, como los dinosaurios. */
  meteor: { radius: number; extinctionChance: number };
  /** Vacía las ciudades de la zona y nadie vuelve a fundar en ella durante `my`. */
  plague: { radius: number; my: number };
  /** El bosque y el pasto de la zona pasan a desierto. */
  drought: { radius: number };
  /** Si una civilización pierde al menos esta fracción de sus ciudades del planeta, baja una etapa. */
  cityLossForStageDown: number;
  /** Las catástrofes de `scorchKinds` (catastrophes.ts) dejan el mapa marrón y sin plantas `scorchMy`. */
  scorchMy: number;
  scorchKinds: string[];
}

/** Reloj cercano de la superficie (fase 11, hito 3). */
export interface CloseClockRules {
  speeds: { days: number; label: string }[];
  daysPerYear: number;
}

/**
 * Habitantes (fase 11, hito 4): como mucho maxAgents a la vista entre todos los pueblos, perHouse
 * por casa; el sim va a tickHz pasos por segundo real (maxTicksPerFrame de golpe como mucho). Las
 * necesidades suben `needs` por segundo; dormir suma nightRest de noche y trabajar dayWork de día;
 * noise es el azar de la elección. Una estancia dura lo de su estado × stay [mín, máx]; en la plaza
 * se pasea a wander subceldas. costs: lo que cuesta pisar cada suelo (campos de flujo).
 * Desde detailFromCell px se usa el sprite de detalle.
 */
export interface PeopleRules {
  maxAgents: number;
  perHouse: number;
  tickHz: number;
  maxTicksPerFrame: number;
  detailFromCell: number;
  needs: Record<string, number>;
  nightRest: number;
  dayWork: number;
  noise: number;
  stay: number[];
  wander: number;
  costs: Record<'nature' | 'ground' | 'path' | 'street' | 'plaza', number>;
  shadowAlpha: number;
  /** Edad desde la que se ve a alguien por el pueblo (años). */
  adultAge: number;
  /** Esperanza de vida por etapa (años; × `lifespan` de la raza en races.json). rules/lifespan.ts. */
  lifespan: Record<string, number>;
  /** Cuánto se aparta cada vida de la esperanza (0,2 = ±20 %). */
  lifeSpread: number;
  /**
   * Lo que hace cada acción del perfil (hito 5): `mood` se suma al ánimo; `needs` multiplica las
   * necesidades (0,5 = las alivia a la mitad); `states` se suma a esos estados mientras le dure.
   */
  actions: Record<
    'inspire' | 'bless' | 'curse' | 'leader',
    { mood: number; needs?: number; states?: Record<string, number> }
  >;
  /** Cuántos familiares, amigos y rivales enseña la ficha. */
  relations: { family: number; friends: number; rivals: number };
  /** Entradas que guarda la historia de un notable (las más viejas se van). */
  historyMax: number;
  /**
   * Luces de noche de los pueblos: con gente a la vista, se enciende la casa en la que hay alguien;
   * sin ella (de más lejos), `share` de las casas. `window` = lado de la ventana (× ancho del
   * edificio), `halo` = lado del halo (× ancho) con `haloAlpha`.
   */
  lights: { share: number; window: number; halo: number; haloAlpha: number };
  /**
   * Linajes (hito 8, sim/people/lineage.ts): cada rasgo de un notable pasa a la generación
   * siguiente de su sitio con `inheritChance` (y así de una en otra); pasadas `maxGenerations` el
   * linaje se acaba. Cada rasgo de un linaje vivo empuja su personalidad (traits.json
   * `personality` × `pushPerTrait`) y entre todas no pasan de `maxPush` (0,35 = la civilización va
   * un 35 % del camino hacia la otra). La ficha y el diario lo dicen desde `showFrom`.
   */
  lineage: {
    inheritChance: number;
    maxGenerations: number;
    pushPerTrait: number;
    maxPush: number;
    showFrom: number;
    /** Generaciones a las que un linaje se cuenta en el diario (`lineage_lasted`, logro Linaje). */
    lastedAt: number;
  };
}

/**
 * Un salto (anexo 2 §5): agacharse `crouch` s, `air` s en el aire subiendo hasta `height`
 * subceldas (parábola con gravedad) y `pause` s en el suelo, de ellas `land` aplastado al caer.
 * Avanza hasta `stride` subceldas. squash/stretch: cuánto se aplasta y se estira (sin cambiar área).
 */
export interface HopRules {
  height: number;
  air: number;
  pause: number;
  crouch: number;
  land: number;
  stride: number;
  squash: number;
  stretch: number;
}

/**
 * Animales de cerca (fase 11, hito 7, sim/fauna/): hasta maxAgents a la vista, a tickHz pasos por
 * segundo. Distancias en casillas salvo `catch` (subceldas). Pastan a `roam` de su sitio (los
 * domesticados a `tameRoam`), saltando en un paso con probabilidad `grazeHop`. Un depredador gana
 * `hunger` por segundo y caza desde `huntFrom` a lo que vea a `sight`; la presa huye de lo que tenga
 * a `fear`; a `catch` subceldas la atrapa y la presa vuelve a nacer a los `respawnSeconds` (su marca
 * se ve `markSeconds`). Con el invierno de su hemisferio, las manadas que migran bajan hasta
 * `migrateTiles` hacia el ecuador. Una manada lleva depredadores cerca con `predatorChance`, a
 * `predatorOffset` casillas. Los del agua y el aire no saltan: se deslizan de una subcelda a otra
 * en todo el ciclo del salto y se mueven en casi cada paso (`glideMove`), ondulando de lado `wave`
 * subceldas a `waveHz` vueltas por segundo; las aves van a `flyHeight` subceldas del suelo y
 * baten las alas (se estiran `flap` a `flapHz`).
 */
export interface FaunaRules {
  maxAgents: number;
  tickHz: number;
  maxTicksPerFrame: number;
  roam: number;
  tameRoam: number;
  sight: number;
  fear: number;
  catch: number;
  hunger: number;
  huntFrom: number;
  grazeHop: number;
  migrateTiles: number;
  predatorChance: number;
  predatorOffset: number;
  respawnSeconds: number;
  markSeconds: number;
  shadowAlpha: number;
  glideMove: number;
  wave: number;
  waveHz: number;
  flyHeight: number;
  flap: number;
  flapHz: number;
  /** Lo que puntúa dormir (de noche o de día según `sleeps` de la especie). */
  sleepScore: number;
  /** Lo que puntúa un susto (volcán, meteorito, fogonazo: data/fauna.json `reactions`). */
  scareScore: number;
  /** Lo que se aplasta quien duerme o se agazapa. */
  restSquash: number;
  /** Casillas que dejan hasta la tierra los animales del agua (la orilla dibujada; rules/shore.ts). */
  shore: number;
}

/** Capas de la superficie según el tamaño de la casilla en pantalla (fase 11). */
export type SurfaceLayer = 'edges' | 'tiles' | 'towns' | 'people';

export interface SurfaceLod {
  minCell: number;
  maxCell: number;
  /** Alejar hasta esta parte del mínimo pasa al globo (render/screens/surfaceView.ts `zoomAt`). */
  globeBelow: number;
  startCell: number;
  fade: number;
  bakeCells: number[];
  /**
   * Trozos horneados que no se ven y han cambiado (el hielo de una estación, la vida que crece): se
   * rehornean como mucho estos por fotograma; los que se ven, enseguida.
   */
  rebakePerFrame: number;
  layers: Record<SurfaceLayer, number>;
  /**
   * Suelo a `px` píxeles por casilla (art/terreno/, fase 11): se hornea solo lo que se ve, en
   * trozos de chunk × chunk casillas, como mucho perFrame por fotograma y maxChunks guardados (si
   * se ven más, no se pinta). Aparece fundiéndose de fadeFrom a from píxeles de casilla.
   */
  detail: {
    px: number;
    fadeFrom: number;
    from: number;
    chunk: number;
    maxChunks: number;
    perFrame: number;
  };
}

/**
 * Planos de los pueblos (fase 11, hito 2): cada casilla de ciudad se parte en sub × sub subceldas;
 * un sprite mide spritePxPerTile píxeles por casilla; entre edificios quedan `gap` subceldas.
 * ring: radio del círculo de Tribus como parte del de la ciudad. grid: calles cada `block`
 * subceldas. jitter: cuánto azar mueve el orden (organic). featureCells: lado de la fogata o la
 * plaza. buildingsPerTile: edificios por casilla de ciudad, por etapas desde Tribus.
 */
export interface SettlementRules {
  sub: number;
  spritePxPerTile: number;
  gap: number;
  ringShare: number;
  block: number;
  jitter: number;
  /** Desde esta casilla (px) se usa la imagen de detalle, que mide detailFactor veces la pequeña. */
  detailFromCell: number;
  detailFactor: number;
  /**
   * Suelo pisado (settlementGround.ts): hasta groundReach subceldas de lo construido, por etapas
   * desde Tribus, con el borde movido ± groundRough / 2; y propsPerTile objetos por casilla.
   */
  groundReach: number[];
  groundRough: number;
  propsPerTile: number[];
  featureCells: Record<string, number>;
  buildingsPerTile: number[];
}

/** Superficie de un planeta (fase 5, rules/surface.ts). Alturas relativas al nivel del mar. */
export interface SurfaceRules {
  /** Casillas de la rejilla (da la vuelta en horizontal). */
  cols: number;
  rows: number;
  /** Ruido de alturas: celdas de cada octava a lo ancho (a lo alto, la mitad) y su peso. */
  octaves: Array<{ cells: number; weight: number }>;
  /** Fracción de mar = maxSea × (1 − e^(−agua × seaPerWater)). */
  maxSea: number;
  seaPerWater: number;
  /** Barra de agua más alta que dan los pinceles (con mar en todo el planeta). */
  maxWaterBar: number;
  /** Kelvin de más en el ecuador, de menos en los polos (× latitud²) y en la cima más alta. */
  equatorK: number;
  poleK: number;
  altitudeK: number;
  /** Altura a la que queda una casilla subida a mano y profundidad de una hundida. */
  raiseHeight: number;
  sinkDepth: number;
  /**
   * Niveles del relieve: mar profundo por debajo de deepBelow, costa hasta 0, llano hasta
   * mountainFrom y montaña por encima. Subir o hundir una casilla a mano la deja en un nivel:
   * costa a −sinkDepth, llano a raiseHeight, montaña a mountainHeight y fosa a −deepDepth.
   */
  levels: { deepBelow: number; mountainFrom: number; deepDepth: number; mountainHeight: number };
  /** Gigantes: filas de cada banda, cuánto ondulan (casillas) y vueltas por segundo de la más rápida. */
  bandRows: number;
  bandWobble: number;
  bandSpeed: number;
  /**
   * Zoom continuo de la vista y capas por tamaño (fase 11, render/surfaceLod.ts). La casilla mide
   * de minCell a maxCell píxeles (un mapa más estrecho que el de un planeta, como una luna, sube el
   * mínimo para verse igual de ancho) y se entra con startCell. Cada capa de `layers` se ve entera
   * desde su tamaño de casilla y aparece fundiéndose desde ese tamaño / fade. Pixi hornea el suelo
   * a los tamaños de bakeCells y lo escala.
   */
  lod: SurfaceLod;
  /** Planos de los pueblos (fase 11, hito 2, rules/settlementLayout.ts). */
  settlement: SettlementRules;
  /**
   * Reloj cercano (fase 11, hito 3, sim/time.ts): desde que se ven las personas (capa `people` de
   * `lod`) el tiempo va en días por segundo, con sus propias velocidades (`days` por segundo y su
   * botón `label`); el mundo da un paso cuando los años acumulados llegan a `sim.stepYears`.
   */
  closeClock: CloseClockRules;
  /** Habitantes de los pueblos (fase 11, hito 4, sim/people/). */
  people: PeopleRules;
  /** Animales de cerca (fase 11, hito 7, sim/fauna/). */
  fauna: FaunaRules;
  /** Salto de personas y animales (fase 11, hito 4, rules/hop.ts). */
  hop: HopRules;
  /** Segundos reales de un día entero en la vista (con el tiempo corriendo). */
  daySeconds: number;
  /**
   * Tiempo en la vista (solo se ve, rules/weather.ts): nubes que cubren agua × cloudPerWater del
   * planeta (hasta cloudMaxCover) y se mueven cloudSpeed casillas por segundo con cloudAlpha
   * (cloudToolAlpha mientras se pinta con un pincel); y estaciones de seasonSeconds en las que
   * cada hemisferio se enfría y se calienta seasonK.
   */
  weather: {
    cloudPerWater: number;
    cloudMaxCover: number;
    cloudSpeed: number;
    cloudAlpha: number;
    cloudToolAlpha: number;
    /**
     * Forma de las nubes, propia y distinta del relieve: octavas de ruido con `cols` × `rows`
     * puntos de rejilla (menos filas que columnas por casilla = nubes estiradas en horizontal),
     * `warp` casillas de remolino, `bands` de peso para las franjas por latitud (húmedo en el
     * ecuador y a 60°, seco a 30° y en los polos) y `coreShare` de las nubes que son núcleo espeso.
     */
    /**
     * De cerca (casillas de fineFromCell px o más) las nubes se dibujan a `sub` texeles por casilla
     * (cloudMaskFine), con bordes redondeados en vez de cuadrados.
     */
    cloudFine: { fromCell: number; sub: number };
    cloudShape: {
      octaves: { cols: number; rows: number; weight: number }[];
      warp: number;
      bands: number;
      coreShare: number;
    };
    seasonK: number;
    seasonSeconds: number;
    /**
     * El hielo de las estaciones cambia a saltos: seasonSteps veces por estación entera (así el
     * suelo dibujado solo se rehornea en esos momentos, no en cada fotograma).
     */
    seasonSteps: number;
  };
  /** Radios de los tres tamaños de pincel, en casillas. */
  brushRadii: number[];
  /**
   * Ríos (rules/rivers.ts): hasta `count` fuentes en montañas a `spacing` casillas como poco, de
   * `maxLength` casillas como mucho. Una ciudad que iba a fundarse se va a la orilla libre de un
   * río si la hay entre las `bankPull` casillas siguientes de su camino; los campos llegan
   * `fieldReach` casillas más a lo largo del río.
   */
  rivers: {
    count: number;
    spacing: number;
    maxLength: number;
    bankPull: number;
    fieldReach: number;
  };
  /** Una masa de tierra cuenta como isla (Pangea, Archipiélago) desde estas casillas. */
  minIslandTiles: number;
  /** Radio (casillas) del cráter que deja cada ciudad en una guerra nuclear. */
  craterRadius: number;
  /** Lo que añade a las barras del planeta cada casilla de volcán. */
  volcanoBars: { rock: number; gases: number };
  /** Desastres de superficie (sim/surfaceDisasters.ts). */
  disasters: SurfaceDisasterRules;
  /** La vida en casillas (rules/surfaceLife.ts). */
  life: SurfaceLifeRules;
}

/**
 * La vida se extiende por la superficie desde donde empezó. Lo que tarda en llegar a cada casilla
 * es un camino con costes al azar (con semilla): cruzar el mar cuesta seaCost veces más.
 */
export interface SurfaceLifeRules {
  /** Millones de años que tardan los microbios en cubrir todo el mar. */
  microbesFullMy: number;
  /** Millones de años que tarda la vida compleja en cubrir toda la tierra fértil. */
  complexFullMy: number;
  seaCost: number;
  /** Lo que cuesta cruzar el mar para fundar ciudades al otro lado. */
  citySeaCost: number;
  /** Cuántas veces más cuesta cruzar una montaña (para la vida, las ciudades y las fronteras). */
  mountainCost: number;
  /** Casillas mínimas entre dos ciudades. */
  citySpacing: number;
  /** Casillas que se intentan dejar entre las capitales de pueblos distintos de un planeta. */
  capitalSpacing: number;
  /** Hasta cuántas casillas de su ciudad llega una frontera. */
  borderTiles: number;
  /** Ciudades al acabar cada etapa de civilización (la primera es Tribus). */
  citiesPerStage: number[];
  /** Casillas de radio que ocupa cada ciudad en cada etapa (choza → metrópolis). */
  cityRadius: number[];
  /** Casillas de campos de cultivo alrededor de la ciudad (en las etapas con `fields`). */
  fieldRadius: number;
  /** Bancos de peces (con vida compleja) y manadas en un planeta, y casillas mínimas entre ellos. */
  fishSchools: number;
  herds: number;
  /** Bandadas sobre los bosques y grupos de ballenas en el mar profundo (con vida compleja). */
  birdFlocks: number;
  whalePods: number;
  /** Manadas en la tierra que no es pasto (desierto, nieve, roca...; fase 11, hito 7). */
  wildHerds: number;
  decorSpacing: number;
  /** Fracción del mar con microbios que brilla a la vez. */
  shimmerShare: number;
  /**
   * Saltos en que se ve crecer la vida en la superficie (microbios y vida compleja): la escena
   * solo se rehace en cada salto, no en cada comprobación de la vida.
   */
  visualSteps: number;
  /** El barco de los puertos: su vuelta y lo que deja hasta la tierra (rules/shore.ts). */
  boat: BoatRules;
}

export interface Rules {
  version: number;
  sim: {
    stepYears: number;
    stepsPerSecond: number;
    speeds: number[];
    maxStepsPerFrame: number;
    /** Milisegundos de simulación por fotograma como mucho: con pasos lentos se dan menos. */
    stepBudgetMs: number;
  };
  map: {
    cols: number;
    rows: number;
    cellAU: number;
    /**
     * Años luz que vale una celda para la regla de medir (rules/distance.ts). El mapa no está a
     * escala: 10 cuadra con los peligros (supernova a 3 celdas = 30 años luz) y deja las galaxias
     * en enanas de unos 6.000 años luz. Dentro de un sistema manda su separación en UA.
     */
    lightYearsPerCell: number;
    /** Tamaños de mapa que elige la ley «Tamaño del mapa» (columnas, filas). */
    sizes: number[][];
    /** Tamaños de antes que ya no se ofrecen, pero con los que aún cargan partidas y escenarios. */
    legacySizes: number[][];
    /**
     * El universo infinito (la ley vale sizes.length): sin bordes. `cols × rows` es la zona del
     * principio (donde mira la cámara y se centra «volver al centro»); `limit`, hasta dónde llegan
     * las coordenadas en cada sentido. Se desbloquea con `reward` (tienda o título).
     */
    infinite: { reward: string; cols: number; rows: number; limit: number };
    /**
     * Bordes suaves (mapas con bordes): a menos de `cells` celdas del borde, un cuerpo que se
     * aleja frena (`brake` de su velocidad hacia fuera por paso) y se le empuja hacia dentro
     * (`push` por paso en el mismo borde, menos cuanto más lejos de él).
     */
    border: { cells: number; push: number; brake: number };
    /**
     * Infinito: cada `checkSteps` pasos, un cuerpo suelto sin nada (cuerpos, gas, la vista) a
     * `lostCells` celdas se pierde en el vacío y deja de moverse hasta que algo se le acerque.
     */
    void: { checkSteps: number; lostCells: number };
  };
  /** Universo por trozos (fase 8): el gas vive en trozos de size × size celdas. */
  chunks: {
    size: number;
    /** Un trozo vecino que no existe es pared salvo que el gas del borde pase de esto. */
    spawnDensity: number;
    /** Pasos que aguanta despierto un trozo tocado desde fuera (pintar, una explosión). */
    holdSteps: number;
    /** Trozos de margen alrededor de lo que se ve que también se difunden. */
    viewMargin: number;
    /** Trozos de gas que se difunden a la vez como mucho (los demás duermen). */
    maxAwake: number;
    /** Cuerpos que se mueven y atraen a la vez como mucho (los demás duermen). */
    maxActiveBodies: number;
  };
  gas: {
    /** Soles por unidad de densidad de gas. */
    gasToSolar: number;
    maxDensity: number;
    /** Reparto del gas recién pintado entre los 8 grupos de elementos. */
    primordial: number[];
    /** Gas «de nuestro barrio» (8 grupos y las tres marcas): la ley de metalicidad inicial a 1. */
    neighborhood: number[];
    /** Elementos que ya existen según la metalicidad inicial: los de cada origen desde `from`. */
    neighborhoodSources: Array<{ source: string; from: number }>;
    /** Radio en celdas de los tres tamaños de pincel. */
    brushRadii: number[];
    /** Densidad por segundo que añade el pincel en el centro. */
    paintRate: number;
    eraseRate: number;
    compressRadius: number;
    /** Fracción del gas que se junta por segundo (ritmo exponencial). */
    compressRate: number;
    /** Fracción que se reparte a cada vecina en cada paso. */
    diffusion: number;
    drift: number;
    driftRadius: number;
    /**
     * Cada estrella traga poco a poco el gas que tiene encima: en cada paso, `perStep[fase]` del
     * gas a `radius` celdas o menos (las fases que no están no tragan).
     */
    /**
     * Por debajo de esta densidad el gas es el velo casi invisible del mapa: la gravedad no lo
     * arrastra y las estrellas no lo tragan (si no, vaciarían el mapa entero poco a poco).
     */
    hazeDensity: number;
    accretion: { radius: number; perStep: Record<string, number> };
  };
  physics: {
    gravity: number;
    softening: number;
    /** Casillas hasta las que la atracción llega entera. */
    gravityRange: number;
    /** Casillas en que se apaga después, hasta 0. */
    gravityFade: number;
    /**
     * Los dos alcances (y el de Órbita) crecen con la masa del más pesado: × masa ^ exponent,
     * entre 1 y maxScale.
     */
    reachByMass: { exponent: number; maxScale: number };
    maxSpeed: number;
    friction: number;
    edgeBounce: number;
  };
  powers: {
    pushStrength: number;
    blackHoleMass: number;
    attractStrength: number;
    /** Densidad por segundo que añade Sembrar elemento. */
    seedRate: number;
    /** Encender a la fuerza gasta este múltiplo del gas que le falta a la enana marrón. */
    igniteCost: number;
    /** Radio (celdas) en que se reparte como gas una estrella borrada. */
    eraseRadius: number;
    /**
     * Alejado (zoom < 1), el pincel (y Borrar y Sembrar) crece como 1/zoom para dejar la misma
     * densidad por pasada que de cerca; como mucho este radio en celdas (por el coste por fotograma).
     */
    maxZoomedBrush: number;
  };
  remnants: {
    whiteDwarf: { base: number; perSolar: number; max: number };
    neutronStarMass: number;
    /** Una estrella de neutrones que pasa de esta masa colapsa en agujero negro. */
    neutronToBlackHole: number;
    blackHoleFraction: number;
    directCollapseFraction: number;
    /**
     * La enana blanca nace con brillo startL y se enfría hasta endL en coolMy (en escala
     * logarítmica). El gas que traga la calienta: cada sol le quita heatMyPerSolar de
     * enfriamiento. En el mapa nunca baja de minBrightness.
     */
    whiteDwarfCooling: {
      startL: number;
      endL: number;
      coolMy: number;
      heatMyPerSolar: number;
      minBrightness: number;
    };
    /**
     * Nova de una enana blanca que traga gas: al juntar `fuel` soles, lo quema de golpe, se
     * queda keepShare y lanza el resto como gas a ejectFromCells celdas o más. Alcanza a sus planetas a radiusAU o menos; a
     * una civilización sin cúpulas la mata con civKillChance.
     */
    nova: {
      fuel: number;
      keepShare: number;
      ejectFromCells: number;
      radiusAU: number;
      civKillChance: number;
    };
    whiteDwarfPx: number;
    neutronStarPx: number;
    /**
     * Tamaño de los agujeros negros (rules/blackHoles.ts `holeRadiusCells`): radio en celdas de
     * `minCells` (en `neutronToBlackHole` soles) a `maxCells` (en `supermassive.mass`), con el
     * logaritmo de la masa; la lente mide `lensScale` veces el disco.
     */
    blackHoleSize: { minCells: number; maxCells: number; lensScale: number };
    /** Fracción del gas de su celda que traga un agujero negro en cada paso. */
    blackHoleAccretion: number;
  };
  collisions: {
    minRadiusCells: number;
    tidalCells: number;
    blackHoleMergeLoss: number;
    kilonovaEjecta: number;
    cannibal: { massRatio: number; rangeFactor: number; ratePerMy: number };
    /** Choque de estrellas visible (render/fx/starMerge.ts), en segundos reales y celdas. */
    mergeFx: {
      /** Lo que tardan las dos en juntarse en espiral, las vueltas y desde qué separación mínima. */
      spiralSeconds: number;
      turns: number;
      startCells: number;
      /** La nueva sale hinchada `swell` veces y más brillante (`brightness`) y se encoge. */
      swellSeconds: number;
      swell: number;
      brightness: number;
      /** La cáscara de gas que se abre en anillo. */
      shellCells: number;
      shellSeconds: number;
      /** Destello aparte si cambia su destino. */
      fateFlashSeconds: number;
      /** Chorro del cuerpo comido al que come (accretion, swallow). */
      jetSeconds: number;
    };
  };
  nucleosynthesis: Record<string, Factory>;
  stars: {
    ignitionMass: number;
    brownDwarfMinMass: number;
    brownDwarfFadeMy: number;
    radiusBase: number;
    radiusExponent: number;
    radiusMax: number;
    bands: StarBand[];
    lifetimeBase: number;
    lifetimeExponent: number;
    phases: {
      mainSequence: number;
      redGiant: number;
      nebula: number;
      ironFlashSeconds: number;
      nebulaSeconds: number;
    };
    redGiantGrowth: number;
    chandrasekhar: number;
    directCollapse: number;
    /**
     * Fogonazos: uno cada everyMyMin–everyMyMax millones de años de joven (hasta youngMy); luego
     * la actividad se reduce a la mitad cada calmHalfMy. Por debajo de quietBelow la estrella
     * cuenta como tranquila para la vida. A la vida que aún no es civilización la mata con
     * killChance, la hace avanzar con mutateUpChance y retroceder con mutateDownChance.
     */
    flare: {
      everyMyMin: number;
      everyMyMax: number;
      radiusAU: number;
      youngMy: number;
      calmHalfMy: number;
      quietBelow: number;
      killChance: number;
      mutateUpChance: number;
      mutateDownChance: number;
    };
  };
  lateElements: LateElementRules;
  planets: PlanetRules;
  /**
   * Agujero negro supermasivo (fase 8): centro de una galaxia. `mass` es la de verdad (la que se
   * ve); en el mapa atrae como `gravityMass` soles (simplificación: si no, arrastraría el mapa),
   * con un núcleo suavizado de `coreCells` y hasta `reachCells` celdas. Se dibuja con su masa de
   * verdad en la curva de `remnants.blackHoleSize` (el más grande de todos). Las estrellas ligadas a él no tienen rozamiento (sim/galaxy.ts).
   */
  supermassive: {
    mass: number;
    gravityMass: number;
    coreCells: number;
    reachCells: number;
  };
  /**
   * Vista geopolítica (fase 8, rules/geo.ts): cada sistema de una civilización tiene una fuerza
   * (`systemPoints` por tenerlo, `popWeight` × log10 de su población y `planetPoints` por planeta
   * suyo) y un radio de
   * influencia (`baseCells`, + `perStageCells` por etapa desde `fromStage`, + `strengthCells` por
   * punto de fuerza). Una zona está disputada si la segunda llega a `disputedShare` de la primera;
   * parpadea si las dos pelearon hace menos de `warMy` M años. Se enciende sola con el zoom en
   * `showBelowZoom` o menos.
   */
  geo: {
    baseCells: number;
    perStageCells: number;
    fromStage: string;
    popWeight: number;
    planetPoints: number;
    systemPoints: number;
    strengthCells: number;
    disputedShare: number;
    showBelowZoom: number;
    warMy: number;
  };
  multiples: MultipleRules;
  life: LifeRules;
  surface: SurfaceRules;
  laws: {
    gravity: number;
    fusion: number;
    starPace: number;
    lifeEase: number;
    initialMetallicity: number;
    /** Índice en map.sizes (sizes.length = infinito); solo cuenta al crear la partida. */
    mapSize: number;
    dangerousSupernovae: boolean;
    civilizations: boolean;
    decay: boolean;
    chaos: boolean;
  };
  /** Rango y paso de cada deslizador de la pantalla de leyes. */
  lawLimits: Record<string, { min: number; max: number; step: number }>;
  /**
   * Polvo de estrellas (sección 11 del GDD): cuánto quita cada ley del polvo de un logro si se
   * mueve hacia su lado fácil (`weight` como mucho) y el mínimo que queda siempre. `easy` es
   * "up" o "down" en los deslizadores y "on" u "off" en los interruptores.
   */
  /**
   * Títulos (sección 11 del GDD), de menos a más: se llega a uno con `dust` de polvo ganado en
   * total o con `elements` elementos en el universo.
   */
  titles: Array<{ id: string; name: string; dust?: number; elements?: number; unlocks?: string[] }>;
  stardust: {
    min: number;
    laws: Record<string, { weight: number; easy: string }>;
  };
  /** Modo caos: cada `everyMy` millones de años, uno de estos eventos al azar según su peso. */
  chaos: {
    everyMy: number;
    events: Record<string, ChaosEventRules>;
  };
}

export interface ChaosEventRules {
  weight: number;
  /** Masa en soles de lo que entra (estrella errante, agujero vagabundo). */
  mass?: number[];
  /** Celdas por paso con las que entra por el borde. */
  speed?: number;
  /** Cometas que lanza el cometa gigante. */
  comets?: number;
}

export const rules: Rules = rulesJson;
