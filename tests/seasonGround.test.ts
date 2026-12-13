// La nieve del invierno va en el suelo dibujado (13 dic): las casillas que hiela la estación salen
// en tileLooks como nieve o mar helado, con su dibujo y sus orillas, y cambian a saltos
// (weather.seasonSteps). Los cuadrados lisos solo quedan donde el suelo no la lleva. En Pixi, lo que
// no se ve se rehornea poco a poco (lod.rebakePerFrame).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SURFACE } from '../src/rules/surface';
import { FROZEN, frozenMask, seasonalIce, seasonStepTime } from '../src/rules/weather';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET } from '../src/render/pixi/assets/Tileset';
import { CHUNK, chunkSigs, visibleChunks } from '../src/render/pixi/surface/chunks';
import { tileLooks } from '../src/render/pixi/surface/tileLooks';
import { sceneOf } from '../src/render/surfaceScene';
import { drawSeasons, frozenTiles } from '../src/render/surfaceWeather';
import { addStar, createWorld, drainEvents } from '../src/sim/world';
import { formPlanets } from '../src/sim/planets';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { withWater } from '../src/sim/surfaceEdit';

const s = rules.surface;
const biomeIds = SURFACE.biomes.map((b) => b.id);

function frozenScene() {
  const world = createWorld(rules, 9);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 }, 0.14);
  drainEvents(world);
  return { world, p, scene: sceneOf(world, rules, p)! };
}

/** Un momento de pleno invierno en un hemisferio. */
const winter = (s.weather.seasonSeconds * 3) / 4;

describe('la nieve del invierno en el suelo dibujado', () => {
  it('el hielo cambia a saltos de seasonSteps por estación', () => {
    const step = s.weather.seasonSeconds / s.weather.seasonSteps;
    expect(seasonStepTime(step * 3.4, s)).toBeCloseTo(step * 3, 9);
    expect(seasonStepTime(step * 3, s)).toBeCloseTo(step * 3, 9);
    const { scene } = frozenScene();
    const list = seasonalIce(scene.map, s);
    const n = scene.map.biome.length;
    expect(frozenMask(list, n, step * 3.1, s)).toEqual(frozenMask(list, n, step * 3.9, s));
  });

  it('en invierno hay casillas heladas y tileLooks las dibuja como nieve o mar helado', () => {
    const { world, p, scene } = frozenScene();
    const frozen = frozenTiles(scene, winter, rules);
    const iced = [...frozen.mask.keys()].filter((k) => frozen.mask[k]);
    expect(iced.length).toBeGreaterThan(0);
    const input = {
      scene,
      seed: world.mapSeed,
      planetId: p.id,
      tileset: TILESET,
      palette: PALETTE,
      surface: s,
    };
    const plain = tileLooks(input);
    const cold = tileLooks({ ...input, frozen: frozen.mask });
    for (const k of iced) {
      const want = frozen.mask[k] === FROZEN.seaIce ? 'sea_ice' : 'snow';
      if (scene.layer.rivers?.[k]) continue;
      expect(biomeIds[cold.biome[k]!]).toBe(want);
      expect(cold.sig[k]).not.toBe(plain.sig[k]);
      // El mar helado no lleva agua que se mueve.
      if (want === 'sea_ice') expect(cold.water[k]).toBe(0);
    }
    // Lo que no se hiela queda igual... salvo las vecinas, que reciben el borde de la nieve.
    const P = TILESET.detail.pairs.length;
    const touched = [...Array(cold.sig.length).keys()].filter(
      (k) => !frozen.mask[k] && cold.sig[k] !== plain.sig[k],
    );
    expect(touched.length).toBeGreaterThan(0);
    for (const k of touched) {
      const pairs = cold.detail.pairs.subarray(k * P, k * P + P);
      const before = plain.detail.pairs.subarray(k * P, k * P + P);
      expect([...pairs]).not.toEqual([...before]);
    }
  });

  it('la clave solo cambia si cambia alguna casilla; en verano no hay hielo de más', () => {
    const { scene } = frozenScene();
    const a = frozenTiles(scene, winter, rules);
    expect(frozenTiles(scene, winter + 0.01, rules)).toBe(a);
    const summer = frozenTiles(scene, s.weather.seasonSeconds / 4, rules);
    // En el verano del norte, el sur está en invierno: hay hielo, pero otro.
    expect(summer.key).not.toBe(a.key);
  });

  it('los cuadrados lisos solo se pintan donde el suelo no lleva el hielo', () => {
    const { scene } = frozenScene();
    const calls: number[] = [];
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect: () => calls.push(ctx.globalAlpha),
    };
    const f = { x: 0, y: 0, cw: 4, ch: 4, scroll: 0, width: 400 };
    expect(drawSeasons(ctx, scene, f, winter, rules, 1)).toBe(0);
    expect(calls.length).toBe(0);
    drawSeasons(ctx, scene, f, winter, rules, 0.25);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((a) => Math.abs(a - 0.75) < 1e-9)).toBe(true);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('firmas de trozo y trozos a la vista (lo que no se ve se rehornea poco a poco)', () => {
    const cols = 192;
    const rows = 96;
    const sig = new Uint32Array(cols * rows);
    const a = chunkSigs(sig, cols, rows);
    sig[5 * cols + 40] = 7;
    const b = chunkSigs(sig, cols, rows);
    const changed = [...a.keys()].filter((c) => a[c] !== b[c]);
    expect(changed).toEqual([Math.floor(40 / CHUNK)]);
    const seen = visibleChunks({ cell: 16, top: 0, scroll: 0, viewW: 480, viewH: 256 }, cols, rows);
    expect([...seen].sort((x, y) => x - y)).toEqual([0]);
    // Con la vuelta del mapa, también el último trozo.
    const wrap = visibleChunks({ cell: 16, top: 0, scroll: 180, viewW: 480, viewH: 256 }, cols, rows);
    expect(wrap.has(Math.floor(185 / CHUNK))).toBe(true);
    expect(wrap.has(0)).toBe(true);
    expect(rules.surface.lod.rebakePerFrame).toBeGreaterThan(0);
  });
});
