// Fase 5: pinceles de terreno. Lo pintado se guarda, cambia solo las casillas pintadas y tiene
// efecto real en el planeta (barra de agua, tipo, roca y gases del volcán, civilización ahogada).
import { SURFACE_DISASTERS } from '../src/sim/surfaceDisasters';
import { describe, expect, it } from 'vitest';
import { LIFE_PLACERS } from '../src/sim/placeLife';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { BAR_KEYS } from '../src/rules/planets';
import {
  SURFACE,
  brushTiles,
  seaFractionForWater,
  waterForSeaFraction,
  type SurfaceMap,
} from '../src/rules/surface';
import { isFertile } from '../src/rules/surfaceLife';
import { tileLevel } from '../src/rules/surface';
import { PAN_TOOL, SURFACE_BUTTONS } from '../src/input/surfaceTools';
import { SurfaceView } from '../src/render/screens/surfaceView';
import { UiFrame } from '../src/render/ui/widgets';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { SURFACE_TOOLS, paintSurface, withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const s = rules.surface;
const tracker = { unlocked: [], seen: [], years: {} };

function setup(water = 0.12, seed = 9): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, seed);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.18 }, water);
  drainEvents(world);
  return { world, star, p };
}

const seaSet = (map: SurfaceMap) => {
  const out: boolean[] = [];
  for (let k = 0; k < map.rel.length; k++) out.push(map.rel[k]! < 0);
  return out;
};
const landTiles = (map: SurfaceMap) => seaSet(map).flatMap((sea, k) => (sea ? [] : [k]));
const seaTiles = (map: SurfaceMap) => seaSet(map).flatMap((sea, k) => (sea ? [k] : []));
/** Casillas de un nivel del relieve. */
const levelTiles = (map: SurfaceMap, level: string) =>
  [...map.rel.keys()].filter((k) => tileLevel(map.rel[k]!, rules.surface) === level);

/** Hunde las casillas hasta que todas son mar (una montaña necesita dos pasadas). */
function sinkToSea(world: World, p: Planet, star: Body, tiles: number[]) {
  let last = paintSurface(world, rules, p, 'sink', tiles);
  let typeChanged = last.typeChanged;
  for (let i = 0; i < 3; i++) {
    const map = planetSurface(world, rules, p, star);
    const left = tiles.filter((k) => map.rel[k]! >= 0);
    if (left.length === 0) break;
    last = paintSurface(world, rules, p, 'sink', left);
    typeChanged ||= last.typeChanged;
  }
  // Si alguna pasada le cambió el tipo, cuenta.
  return { ...last, typeChanged };
}

describe('pinceles: reglas puras', () => {
  it('el pincel es un disco que da la vuelta a lo ancho y no pasa de los polos', () => {
    expect(brushTiles(500, 0, 96, 48)).toEqual([500]);
    expect(brushTiles(500, 1, 96, 48)).toHaveLength(9);
    const big = brushTiles(5 * 96 + 10, 3, 96, 48);
    expect(big.length).toBeGreaterThan(20);
    expect(big.length).toBeLessThan(49);
    // En la columna 0, el pincel sigue por el otro borde.
    expect(brushTiles(5 * 96, 1, 96, 48)).toContain(5 * 96 + 95);
    // En la fila de arriba no sale del mapa.
    for (const k of brushTiles(3, 3, 96, 48)) expect(k).toBeGreaterThanOrEqual(0);
  });

  it('la barra de agua y la fracción de mar van y vuelven; con todo el mar, la barra máxima', () => {
    for (const f of [0.1, 0.4, 0.8, 0.99]) {
      expect(seaFractionForWater(waterForSeaFraction(f, s), s)).toBeCloseTo(f, 9);
    }
    expect(waterForSeaFraction(1, s)).toBe(s.maxWaterBar);
    const n = s.cols * s.rows;
    expect(Math.round(seaFractionForWater(s.maxWaterBar, s) * n)).toBe(n);
  });

  it('withWater fija el agua y reparte el resto, sumando 1', () => {
    const bars = withWater({ iron: 0.2, rock: 0.2, water: 0.2, gases: 0.2, carbon: 0.2 }, 0.6);
    expect(bars.water).toBe(0.6);
    expect(BAR_KEYS.reduce((t, k) => t + bars[k], 0)).toBeCloseTo(1, 12);
    expect(bars.iron).toBeCloseTo(0.1, 12);
  });

  it('cada pincel de la barra tiene su efecto, y cada efecto su botón', () => {
    const ids = SURFACE_BUTTONS.filter((b) => !b.life && !b.disaster)
      .map((b) => b.id)
      .filter((id) => id !== PAN_TOOL);
    expect(ids.sort()).toEqual(Object.keys(SURFACE_TOOLS).sort());
    // Los de vida, con los de sim/placeLife.ts.
    const life = SURFACE_BUTTONS.filter((b) => b.life).map((b) => b.id);
    expect(life.sort()).toEqual(Object.keys(LIFE_PLACERS).sort());
    // Y los desastres, con los de sim/surfaceDisasters.ts.
    const disasters = SURFACE_BUTTONS.filter((b) => b.disaster).map((b) => b.id);
    expect(disasters.sort()).toEqual(Object.keys(SURFACE_DISASTERS).sort());
  });
});

describe('pinceles: efecto en el planeta', () => {
  it('hundir cambia solo las casillas pintadas y sube la barra de agua justo lo necesario', () => {
    const { world, star, p } = setup();
    const before = planetSurface(world, rules, p, star);
    const water = p.bars.water;
    const land = levelTiles(before, 'plain').slice(0, 40);
    const r = paintSurface(world, rules, p, 'sink', land);
    expect(r.tiles).toBe(40);
    const after = planetSurface(world, rules, p, star);
    expect(after.seaCount).toBe(before.seaCount + 40);
    const was = seaSet(before);
    const now = seaSet(after);
    for (let k = 0; k < was.length; k++) {
      expect(now[k], String(k)).toBe(land.includes(k) ? true : was[k]);
    }
    expect(p.bars.water).toBeGreaterThan(water);
  });

  it('subir tierra hace lo contrario: costa nueva y menos agua', () => {
    const { world, star, p } = setup();
    const before = planetSurface(world, rules, p, star);
    const water = p.bars.water;
    const sea = levelTiles(before, 'coast').slice(0, 25);
    paintSurface(world, rules, p, 'raise', sea);
    const after = planetSurface(world, rules, p, star);
    expect(after.seaCount).toBe(before.seaCount - 25);
    for (const k of sea) expect(after.rel[k]!).toBeGreaterThanOrEqual(0);
    expect(p.bars.water).toBeLessThan(water);
    // Subir la montaña no hace nada: ya está arriba del todo.
    const peaks = levelTiles(after, 'mountain').slice(0, 5);
    expect(peaks.length).toBeGreaterThan(0);
    expect(paintSurface(world, rules, p, 'raise', peaks).tiles).toBe(0);
  });

  it('hundir la tierra de un rocoso lo vuelve oceánico; subirla lo devuelve', () => {
    const { world, star, p } = setup(0.03);
    const host = star;
    // Poco carbono, para que no sea un planeta de carbono.
    p.bars = withWater({ iron: 0.2, rock: 0.6, water: 0, gases: 0.18, carbon: 0.02 }, 0.03);
    p.type = 'rocky';
    expect(p.bars.water).toBeLessThan(rules.planets.oceanWater);
    const map = planetSurface(world, rules, p, host);
    const r = sinkToSea(world, p, host, landTiles(map).slice(0, map.rel.length / 2));
    expect(p.bars.water).toBeGreaterThanOrEqual(rules.planets.oceanWater);
    expect(p.type).toBe('ocean');
    expect(r.typeChanged).toBe(true);
    const events = drainEvents(world);
    expect(events.find((e) => e.type === 'planet_type_changed')).toMatchObject({
      cause: 'surface',
    });
    expect(events.find((e) => e.type === 'surface_edited')).toMatchObject({ tool: 'sink' });
    const wet = planetSurface(world, rules, p, host);
    paintSurface(world, rules, p, 'raise', seaTiles(wet));
    expect(p.type).not.toBe('ocean');
  });

  it('bosque y desierto solo se pintan en tierra; el desierto no deja crecer la vida', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    expect(paintSurface(world, rules, p, 'forest', seaTiles(map).slice(0, 5)).tiles).toBe(0);
    const [a, b] = landTiles(map);
    paintSurface(world, rules, p, 'forest', [a!]);
    paintSurface(world, rules, p, 'desert', [b!]);
    const after = planetSurface(world, rules, p, star);
    const biome = (k: number) => SURFACE.biomes[after.biome[k]!]!.id;
    expect(biome(a!)).toBe('forest');
    expect(biome(b!)).toBe('desert');
    expect(isFertile(after, a!, SURFACE.biomes)).toBe(true);
    expect(isFertile(after, b!, SURFACE.biomes)).toBe(false);
    // Pintar un bioma de tierra no mueve el agua.
    expect(after.seaCount).toBe(map.seaCount);
  });

  it('el hielo congela el mar sin quitarlo y pone nieve en tierra', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const water = p.bars.water;
    const sea = seaTiles(map)[0]!;
    const land = landTiles(map)[0]!;
    paintSurface(world, rules, p, 'ice', [sea, land]);
    const after = planetSurface(world, rules, p, star);
    expect(SURFACE.biomes[after.biome[sea]!]!.id).toBe('sea_ice');
    expect(after.rel[sea]!).toBeLessThan(0);
    expect(SURFACE.biomes[after.biome[land]!]!.id).toBe('snow');
    expect(after.seaCount).toBe(map.seaCount);
    expect(p.bars.water).toBeCloseTo(water, 9);
  });

  it('el volcán levanta tierra (también en el mar) y añade roca y gases', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const sea = seaTiles(map).slice(0, 10);
    const rockShare = p.bars.rock / (1 - p.bars.water);
    const gasShare = p.bars.gases / (1 - p.bars.water);
    paintSurface(world, rules, p, 'volcano', sea);
    const after = planetSurface(world, rules, p, star);
    for (const k of sea) {
      expect(after.rel[k]!).toBeGreaterThan(0);
      expect(SURFACE.biomes[after.biome[k]!]!.id).toBe('volcano');
    }
    expect(p.bars.rock / (1 - p.bars.water)).toBeGreaterThan(rockShare);
    expect(p.bars.gases / (1 - p.bars.water)).toBeGreaterThan(gasShare * 0.999);
  });

  it('una civilización sin tierra se ahoga (life_ended con causa flood)', () => {
    const { world, star, p } = setup();
    startLife(world, p, star);
    createCiv(world, rules, p, star);
    drainEvents(world);
    const map = planetSurface(world, rules, p, star);
    const land = landTiles(map);
    const r1 = sinkToSea(world, p, star, land.slice(1));
    expect(r1.flooded).toBe(false);
    expect(p.life).not.toBeNull();
    const r2 = sinkToSea(world, p, star, land.slice(0, 1));
    expect(r2.flooded).toBe(true);
    expect(p.life).toBeNull();
    expect(drainEvents(world).find((e) => e.type === 'life_ended')).toMatchObject({
      cause: 'flood',
    });
    expect(planetSurface(world, rules, p, star).seaCount).toBe(map.rel.length);
  });

  it('un gigante no tiene suelo: no se pinta', () => {
    const { world, p } = setup();
    p.cls = 'giant';
    p.type = 'gas_giant';
    expect(paintSurface(world, rules, p, 'sink', [1, 2, 3]).tiles).toBe(0);
    expect(p.surface).toBeUndefined();
  });

  it('lo pintado sobrevive a guardar y cargar', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    paintSurface(world, rules, p, 'sink', landTiles(map).slice(0, 30));
    paintSurface(world, rules, p, 'volcano', seaTiles(map).slice(0, 3));
    const painted = planetSurface(world, rules, p, star);
    const loaded = deserialize(serialize(world, tracker, 0), rules)!;
    const lp = loaded.world.planets.find((x) => x.id === p.id)!;
    const ls = loaded.world.bodies.find((b) => b.id === star.id)!;
    expect(planetSurface(loaded.world, rules, lp, ls)).toEqual(painted);
  });
});

/** Un contexto falso que acepta cualquier llamada. */
function fakeCtx(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createImageData' || k === 'getImageData') {
        return (...a: number[]) => {
          const [w, h] = a.length > 2 ? [a[2]!, a[3]!] : [a[0]!, a[1]!];
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        };
      }
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

describe('pinceles: en la vista de superficie', () => {
  function drawView(view: SurfaceView, world: World, painted: Array<[string, number[]]>) {
    const ui = new UiFrame();
    view.draw(fakeCtx(), ui, world, rules, 0, 0, {
      close: () => {},
      paint: (_p, tool, tiles) => painted.push([tool, tiles]),
    });
    return ui;
  }

  it('con Mover arrastrar gira; con un pincel arrastrar pinta y no gira', () => {
    const { world, p } = setup();
    const view = new SurfaceView();
    view.enter(p);
    const painted: Array<[string, number[]]> = [];
    let ui = drawView(view, world, painted);
    const map = ui.draggables.find((d) => d.id === 'surface:map')!;
    map.onDrag!(100, 100);
    map.onDrag!(60, 100);
    map.onDrop!(60, 100);
    expect(view.scroll).not.toBe(0);
    expect(painted).toHaveLength(0);

    ui.buttons.find((b) => b.id === 'surface:tool:sink')!.onPress();
    expect(view.tool).toBe('sink');
    ui = drawView(view, world, painted);
    const scroll = view.scroll;
    const drag = ui.draggables.find((d) => d.id === 'surface:map')!;
    drag.onDrag!(100, 120);
    drag.onDrag!(101, 120); // la misma casilla: no repinta
    drag.onDrag!(140, 120);
    drag.onDrop!(140, 120);
    expect(view.scroll).toBe(scroll);
    expect(painted.map(([tool]) => tool)).toEqual(['sink', 'sink']);
    // Un toque también pinta.
    drag.onTap!(200, 120);
    expect(painted).toHaveLength(3);
  });

  it('tocar el pincel ya elegido cambia su tamaño, y el tamaño cambia las casillas', () => {
    const { world, p } = setup();
    const view = new SurfaceView();
    view.enter(p);
    view.tool = 'forest';
    view.brush = 0;
    const painted: Array<[string, number[]]> = [];
    let ui = drawView(view, world, painted);
    ui.draggables.find((d) => d.id === 'surface:map')!.onTap!(100, 120);
    // Cuántas casillas toca un pincel de radio r en mitad del mapa.
    const side = (r: number) => brushTiles(s.cols * 40 + 50, r, s.cols, s.rows).length;
    expect(painted[0]![1]).toHaveLength(side(s.brushRadii[0]!));
    ui.buttons.find((b) => b.id === 'surface:tool:forest')!.onPress();
    expect(view.brush).toBe(1);
    ui = drawView(view, world, painted);
    ui.draggables.find((d) => d.id === 'surface:map')!.onTap!(100, 120);
    expect(painted[1]![1]).toHaveLength(side(s.brushRadii[1]!));
    for (let i = 0; i < s.brushRadii.length; i++) {
      drawView(view, world, painted)
        .buttons.find((b) => b.id === 'surface:tool:forest')!
        .onPress();
    }
    expect(view.brush).toBe(1);
  });

  it('en un gigante no hay barra de pinceles', () => {
    const { world, p } = setup();
    p.cls = 'giant';
    p.type = 'gas_giant';
    const view = new SurfaceView();
    view.enter(p);
    const ui = drawView(view, world, []);
    expect(ui.buttons.some((b) => b.id.startsWith('surface:tool:'))).toBe(false);
  });
});
