// Tipos de data/rules.json. Los números los decide el diseñador en ese archivo, nunca aquí.
import rulesJson from '../../data/rules.json';

export interface StarBand {
  max: number;
  type: string;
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
  powers: { pushStrength: number };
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
    phases: { mainSequence: number; redGiant: number; nebula: number; ironFlashSeconds: number };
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
