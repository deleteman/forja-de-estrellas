// Naves interestelares (fase 8, src/sim/ships.ts): sin límite de alcance, el destino más cercano
// aunque esté a 100 celdas, tardan lo que dice la regla y cambian de destino si el suyo se ocupa.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { withLaws } from '../src/rules/laws';
import { deserialize, serialize } from '../src/save/serialize';
import { AchievementTracker } from '../src/achievements/tracker';
import { displayName, type Body } from '../src/sim/bodies';
import { createCiv, killCiv, type Civ } from '../src/sim/civ';
import { updateExpansion } from '../src/sim/expansion';
import { startLife } from '../src/sim/life';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { shipOf, shipPosition, shipYears } from '../src/sim/ships';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import { journalText } from '../src/journal/text';
import { Camera } from '../src/render/camera';
import { VIEW_W } from '../src/render/screen';
import { drawShip } from '../src/render/civLayer';
import { shipText } from '../src/render/ui/shipText';
import { RecordingPainter } from './helpers/recordingPainter';

const ALL_NEEDED = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
/** Mapa grande (512 × 512) para poner destinos lejos. */
const big = withLaws(rules, { ...rules.laws, mapSize: 2 });

function calm(): Rules {
  const r = structuredClone(big);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.life.expansion.colonyEveryMy = 1e9;
  r.life.personalities = r.life.personalities.map((k) => ({ ...k, expansionPace: 1 }));
  return r;
}

function star(world: World, x: number, y: number): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x, y, composition }, big);
}

function planet(world: World, host: Body): Planet {
  const p = formPlanets(world, big, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  p.elements = [...ALL_NEEDED];
  reclassify(world, big, p, host);
  drainEvents(world);
  return p;
}

function interstellar(world: World, host: Body): Civ {
  const p = planet(world, host);
  startLife(world, p, host);
  const civ = createCiv(world, big, p, host)!;
  civ.race = 'human';
  civ.stage = stageIndex('interstellar', big);
  civ.stageYears = -1e12;
  p.life!.stage = civ.stage;
  civ.claimYears = 1e15;
  drainEvents(world);
  return civ;
}

describe('naves interestelares', () => {
  it('va al destino más cercano aunque esté a 100 celdas, y tarda lo que dice la regla', () => {
    const r = calm();
    const world = createWorld(big, 1);
    const home = star(world, 100, 100);
    const civ = interstellar(world, home);
    const near = star(world, 200, 100);
    const far = star(world, 100, 250);
    planet(world, near);
    planet(world, far);
    updateExpansion(world, r, 1e4);
    const ship = shipOf(world, civ)!;
    expect(ship.toId).toBe(near.id);
    expect(ship.arriveYear - ship.departYear).toBeCloseTo(shipYears(100, r), 0);
    expect(shipYears(100, r)).toBe((100 / r.life.expansion.shipCellsPerMy) * 1e6);
    const e = drainEvents(world).find((x) => x.type === 'ship_launched')!;
    expect(e).toMatchObject({ civId: civ.id, starId: near.id, retarget: false });
    // A medio camino está a medio camino, y aún no ha reclamado nada.
    world.year = (ship.departYear + ship.arriveYear) / 2;
    expect(shipPosition(world, ship).x).toBeCloseTo(150, 6);
    updateExpansion(world, r, 1e4);
    expect(civ.systems).toEqual([home.id]);
    // Al llegar, lo reclama.
    world.year = ship.arriveYear;
    updateExpansion(world, r, 1e4);
    expect(civ.systems).toContain(near.id);
  });

  it('una sola nave en camino: espera a que llegue para lanzar otra', () => {
    const r = calm();
    const world = createWorld(big, 1);
    const civ = interstellar(world, star(world, 100, 100));
    planet(world, star(world, 300, 100));
    planet(world, star(world, 100, 300));
    updateExpansion(world, r, 1e4);
    civ.claimYears = 1e15;
    updateExpansion(world, r, 1e4);
    expect(world.ships).toHaveLength(1);
  });

  it('si al llegar el destino ya es de una aliada, sigue hacia el siguiente más cercano', () => {
    const r = calm();
    const world = createWorld(big, 1);
    const civ = interstellar(world, star(world, 100, 100));
    const first = star(world, 150, 100);
    planet(world, first);
    const second = star(world, 150, 160);
    planet(world, second);
    updateExpansion(world, r, 1e4);
    expect(shipOf(world, civ)!.toId).toBe(first.id);
    // Mientras viaja, otra civilización (aliada) se queda ese sistema.
    const other = interstellar(world, star(world, 400, 400));
    other.systems.push(first.id);
    civ.allies.push(other.id);
    world.year = shipOf(world, civ)!.arriveYear;
    updateExpansion(world, r, 1e4);
    const next = shipOf(world, civ)!;
    expect(next.toId).toBe(second.id);
    // Sale desde donde llegó, no desde casa.
    expect([next.fromX, next.fromY]).toEqual([150, 100]);
    expect(next.arriveYear - next.departYear).toBeCloseTo(shipYears(60, r), 0);
    const e = drainEvents(world).find((x) => x.type === 'ship_launched' && x.retarget)!;
    expect(e).toMatchObject({ starId: second.id });
  });

  it('si la civilización desaparece, su nave también', () => {
    const r = calm();
    const world = createWorld(big, 1);
    const civ = interstellar(world, star(world, 100, 100));
    planet(world, star(world, 200, 100));
    updateExpansion(world, r, 1e4);
    expect(world.ships).toHaveLength(1);
    killCiv(world, r, civ, 'war');
    updateExpansion(world, r, 1e4);
    expect(world.ships).toEqual([]);
  });

  it('las naves en camino se guardan; una partida de antes empieza sin ninguna', () => {
    const r = calm();
    const world = createWorld(big, 1);
    interstellar(world, star(world, 100, 100));
    planet(world, star(world, 200, 100));
    updateExpansion(world, r, 1e4);
    const tracker = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const text = serialize(world, tracker, 0);
    const back = deserialize(text, rules)!.world;
    expect(back.ships).toEqual(world.ships);
    expect(back.nextShipId).toBe(world.nextShipId);
    const old = JSON.parse(text);
    delete old.world.ships;
    delete old.world.nextShipId;
    const fresh = deserialize(JSON.stringify(old), rules)!.world;
    expect(fresh.ships).toEqual([]);
    expect(fresh.nextShipId).toBe(1);
  });
});

describe('la nave se ve', () => {
  function sailing() {
    const r = calm();
    const world = createWorld(big, 1);
    const civ = interstellar(world, star(world, 100, 100));
    const dest = star(world, 140, 100);
    planet(world, dest);
    updateExpansion(world, r, 1e4);
    return { r, world, civ, dest, ship: shipOf(world, civ)! };
  }

  it('la ficha dice adónde va y cuándo llega', () => {
    const { world, civ, dest, ship } = sailing();
    expect(shipText(world, civ)).toBe(`hacia ${displayName(dest)}: llega en 40 M años`);
    world.year = (ship.departYear + ship.arriveYear) / 2;
    expect(shipText(world, civ)).toBe(`hacia ${displayName(dest)}: llega en 20 M años`);
    world.ships = [];
    expect(shipText(world, civ)).toBeNull();
  });

  it('el diario cuenta la salida y el cambio de rumbo', () => {
    const { r, world, civ, dest } = sailing();
    const e = drainEvents(world).find((x) => x.type === 'ship_launched')!;
    expect(journalText(e, r, world)).toBe(`${civ.name} lanza una nave hacia ${displayName(dest)}`);
    expect(journalText({ ...e, retarget: true }, r, world)).toBe(
      `La nave de ${civ.name} cambia de rumbo hacia ${displayName(dest)}`,
    );
  });

  it('en el mapa: la nave, su estela y lo que le queda de camino', () => {
    const { world, ship } = sailing();
    world.year = (ship.departYear + ship.arriveYear) / 2;
    const cam = new Camera(512, 512);
    cam.centerOn(120, 100);
    const p = new RecordingPainter();
    drawShip(p, cam, world, ship, '#ff0000', 0);
    const [wx, wy] = cam.toScreen(120, 100);
    const sx = Math.round(wx);
    const sy = Math.round(wy);
    expect(p.rects.some((q) => q.x === sx && q.y === sy && q.color === '#ffffff')).toBe(true);
    const red = p.rects.filter((q) => q.color === '#ff0000');
    expect(red.some((q) => q.x < sx - 2)).toBe(true); // estela
    expect(red.some((q) => q.x > sx + 2)).toBe(true); // camino que queda
  });

  it('con zoom solo se dibuja el tramo del camino que se ve (una flota no hunde los fps)', () => {
    const r = calm();
    const world = createWorld(big, 1);
    const civ = interstellar(world, star(world, 100, 100));
    const dest = star(world, 1900, 100);
    planet(world, dest);
    updateExpansion(world, r, 1e4);
    const ship = shipOf(world, civ)!;
    world.year = ship.departYear + (ship.arriveYear - ship.departYear) * 0.1;
    const cam = new Camera(2048, 2048);
    cam.zoomAt(0, 0, 64);
    cam.centerOn(1000, 100);
    const p = new RecordingPainter();
    drawShip(p, cam, world, ship, '#ff0000', 0);
    // El camino que queda mide decenas de miles de píxeles; solo cuentan los de la pantalla.
    expect(p.rects.length).toBeGreaterThan(0);
    expect(p.rects.length).toBeLessThan(VIEW_W);
    for (const q of p.rects) {
      expect(q.x).toBeGreaterThanOrEqual(-8);
      expect(q.x).toBeLessThanOrEqual(VIEW_W + 8);
    }
  });
});
