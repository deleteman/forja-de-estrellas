// Tipos de data/rules.json. Los números los decide el diseñador en ese archivo, nunca aquí.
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
}

export interface Rules {
  version: number;
  sim: { stepYears: number; stepsPerSecond: number; speeds: number[]; maxStepsPerFrame: number };
  map: { cols: number; rows: number; cellAU: number };
  gas: {
    /** Soles por unidad de densidad de gas. */
    gasToSolar: number;
    maxDensity: number;
    /** Reparto del gas recién pintado entre los 8 grupos de elementos. */
    primordial: number[];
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
  };
  physics: {
    gravity: number;
    softening: number;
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
  };
  remnants: {
    whiteDwarf: { base: number; perSolar: number; max: number };
    neutronStarMass: number;
    /** Una estrella de neutrones que pasa de esta masa colapsa en agujero negro. */
    neutronToBlackHole: number;
    blackHoleFraction: number;
    directCollapseFraction: number;
    whiteDwarfFadeMy: number;
    whiteDwarfPx: number;
    neutronStarPx: number;
    /** Píxeles por raíz cuadrada de la masa del agujero negro. */
    blackHolePx: number;
    /** Fracción del gas de su celda que traga un agujero negro en cada paso. */
    blackHoleAccretion: number;
  };
  collisions: {
    minRadiusCells: number;
    tidalCells: number;
    blackHoleMergeLoss: number;
    kilonovaEjecta: number;
    cannibal: { massRatio: number; rangeFactor: number; ratePerMy: number };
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
    flare: { everyMyMin: number; everyMyMax: number; radiusAU: number };
  };
  planets: { minMetallicity: number; maxCount: number; habitable: number[]; iceLine: number };
  life: {
    stableMy: number;
    supernovaDangerCells: number;
    collapseChance: number;
    collapseEveryMy: number;
    atomSelfDestruct: number;
  };
  laws: {
    gravity: number;
    fusion: number;
    starPace: number;
    lifeEase: number;
    initialMetallicity: number;
    dangerousSupernovae: boolean;
    civilizations: boolean;
    decay: boolean;
    chaos: boolean;
  };
}

export const rules: Rules = rulesJson;
