// El suelo horneado de un pueblo (render/surface/townGround.ts): del tamaño del plano a la densidad
// de los sprites, con textura (no un color liso), el borde entre hierba y suelo deshecho, calles con
// bordillo y raya, sombra al pie de cada edificio y nada sobre el agua.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { KIND, settlementLayout, type SettlementInput } from '../src/rules/settlementLayout';
import {
  GROUND_PATTERNS,
  bakeGround,
  stageGround,
  type GroundImage,
} from '../src/render/surface/townGround';

const s = rules.surface.settlement;
const T = s.spritePxPerTile / s.sub;
const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;
const GRASS = '#4a9a3a';

function input(stage: string, over: Partial<SettlementInput> = {}): SettlementInput {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) tiles.push(center + dj * COLS + di);
  return {
    tile: center,
    tiles,
    cols: COLS,
    rows: 20,
    isLand: () => true,
    stage,
    stageIds: stages,
    rel: civStages.indexOf(stage),
    race: 'human',
    seed: 5,
    planetId: 2,
    ...over,
  };
}

function bake(stage: string, over: Partial<SettlementInput> = {}) {
  const plan = settlementLayout(input(stage, over), s);
  const img = bakeGround(plan, stageGround(stage, stages), () => GRASS, T, 9)!;
  return { plan, img };
}

const px = (img: GroundImage, x: number, y: number) => {
  const i = (y * img.w + x) * 4;
  return [img.rgba[i]!, img.rgba[i + 1]!, img.rgba[i + 2]!, img.rgba[i + 3]!];
};
const hex = (c: number[]) =>
  `#${c
    .slice(0, 3)
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
const light = (c: number[]) => c[0]! + c[1]! + c[2]!;

/** Los texeles de las subceldas de un tipo. */
function texelsOf(plan: ReturnType<typeof bake>['plan'], img: GroundImage, k: number): number[][] {
  const g = plan.ground!;
  const out: number[][] = [];
  for (let n = 0; n < g.kind.length; n++) {
    if (g.kind[n] !== k) continue;
    const cx = n % g.w;
    const cy = Math.floor(n / g.w);
    for (let ly = 0; ly < T; ly++)
      for (let lx = 0; lx < T; lx++) out.push(px(img, cx * T + lx, cy * T + ly));
  }
  return out;
}

describe('suelo horneado de los pueblos', () => {
  it('mide lo que el plano a la densidad de los sprites', () => {
    const { plan, img } = bake('metals');
    expect(img.w).toBe(plan.ground!.w * T);
    expect(img.h).toBe(plan.ground!.h * T);
  });

  it('cada etapa tiene su suelo con dibujos que existen', () => {
    for (const stage of civStages) {
      const look = stageGround(stage, stages);
      for (const l of [look.ground, look.path, look.plaza]) {
        expect(GROUND_PATTERNS[l.pattern], `${stage} ${l.pattern}`).toBeDefined();
        expect(l.colors).toHaveLength(3);
      }
    }
  });

  it('el suelo y la hierba tienen textura, no un color liso', () => {
    for (const stage of civStages) {
      const { plan, img } = bake(stage);
      const ground = new Set(texelsOf(plan, img, KIND.ground).map(hex));
      expect(ground.size, stage).toBeGreaterThanOrEqual(3);
    }
    const { plan, img } = bake('tribes');
    expect(new Set(texelsOf(plan, img, KIND.nature).map(hex)).size).toBeGreaterThanOrEqual(3);
  });

  it('el borde entre hierba y suelo se deshace: en las subceldas de suelo se cuela algo de hierba', () => {
    const { plan, img } = bake('tribes');
    const groundColors = new Set(stageGround('tribes', stages).ground.colors);
    const grassy = texelsOf(plan, img, KIND.ground).filter(
      (c) => !groundColors.has(hex(c)) && c[1]! > c[0]!,
    );
    expect(grassy.length).toBeGreaterThan(0);
  });

  it('nada sobre el agua: lo que no es tierra queda transparente', () => {
    const isLand = (k: number) => k % COLS >= 20;
    const { plan, img } = bake('metals', { isLand });
    const g = plan.ground!;
    // La columna de texeles de la subcelda x = -1 (casilla de mar) no se ve.
    const cx = -1 - g.x;
    for (let y = 0; y < img.h; y++) expect(px(img, cx * T + 2, y)[3]).toBe(0);
    expect(texelsOf(plan, img, KIND.ground).every((c) => c[3] === 255)).toBe(true);
  });

  it('las calles llevan bordillo y, desde Electrónica, raya en medio', () => {
    const { plan, img } = bake('electronic');
    const look = stageGround('electronic', stages);
    const colors = new Set(texelsOf(plan, img, KIND.street).map(hex));
    expect(colors.has(look.street!.curb)).toBe(true);
    expect(colors.has(look.street!.mark!)).toBe(true);
    const ind = bake('industrial');
    const indLook = stageGround('industrial', stages);
    expect(
      new Set(texelsOf(ind.plan, ind.img, KIND.street).map(hex)).has(indLook.street!.curb),
    ).toBe(true);
  });

  it('la sombra al pie oscurece el suelo bajo cada edificio', () => {
    const { plan, img } = bake('metals');
    const g = plan.ground!;
    const look = stageGround('metals', stages);
    const lightest = Math.max(
      ...look.ground.colors.map((c) =>
        light([
          parseInt(c.slice(1, 3), 16),
          parseInt(c.slice(3, 5), 16),
          parseInt(c.slice(5, 7), 16),
        ]),
      ),
    );
    for (const b of plan.buildings) {
      // Justo debajo de la base, en el centro del pie.
      const x = Math.round((b.x - g.x + b.w / 2) * T);
      const y = (b.y - g.y + b.h) * T;
      const c = px(img, x, y);
      if (c[3] === 0) continue;
      expect(light(c), b.def.id).toBeLessThan(lightest);
    }
  });

  it('la fogata de Tribus tiene su anillo de piedras', () => {
    const { plan, img } = bake('tribes');
    const stones = new Set(stageGround('tribes', stages).stones!);
    const f = plan.features.find((x) => x.kind === 'fire')!;
    const g = plan.ground!;
    let found = 0;
    for (let y = 0; y < f.h * T; y++) {
      for (let x = 0; x < f.w * T; x++) {
        if (stones.has(hex(px(img, (f.x - g.x) * T + x, (f.y - g.y) * T + y)))) found++;
      }
    }
    expect(found).toBeGreaterThan(4);
  });

  it('mismo plano y semilla, misma imagen', () => {
    const a = bake('industrial').img;
    const b = bake('industrial').img;
    expect(Buffer.from(a.rgba).equals(Buffer.from(b.rgba))).toBe(true);
  });
});
