// Tipos del clima (fase 9, anexo 1 § 3): lo que hacen los umbrales, sumado en ClimateEffects.

/** Un bioma que cambia en una franja de latitud («*»: cualquier bioma de tierra). */
export interface BiomeShift {
  from: string;
  to: string;
  /** cold: latitudes frías; warm: la franja cálida; all: todo el planeta. */
  band: string;
}

/** Lo que el clima le hace ahora al planeta, sumando todos los umbrales cruzados. */
export interface ClimateEffects {
  /** Tamaño de los casquetes × caps (1: normal, 0: no hay). */
  caps: number;
  /** Niveles de relieve que sube (+) o baja (−) el mar. */
  sea: number;
  biomes: BiomeShift[];
  /** Pierde las ciudades y puertos de la costa. */
  coastLost: boolean;
  /** Franjas sin cosechas. */
  harvestLost: string[];
  /** Población × popFactor. */
  popFactor: number;
}

/** Un efecto de climate.json: su tipo (`kind`) y sus números. */
export interface EffectSpec {
  kind: string;
  [key: string]: unknown;
}

/** Un tipo de efecto: cómo suma lo suyo a lo que ya hay. Uno por archivo en kinds/. */
export interface EffectKind {
  id: string;
  apply(acc: ClimateEffects, spec: EffectSpec): void;
}
