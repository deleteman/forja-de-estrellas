import './style.css';
import { rules } from './rules/config';
import { Game } from './game';
import { VIEW_H, VIEW_W, createScreen, onViewResize } from './render/screen';
import { chooseRenderer } from './render/rendererKind';
import renderJson from '../data/render.json';
import {
  QualityProbe,
  paletteFilterOn,
  qualityChoice,
  type RenderOverrides,
} from './render/quality';
import {
  benchFromUrl,
  benchSurfacePlanet,
  benchSystemStar,
  buildBenchWorld,
} from './render/perf/benchScene';
import { buildTownsWorld, townsCapital, townsStart } from './render/perf/townsScene';
import { seedLineages } from './render/perf/lineageScene';
import { shownCrowds } from './render/surface/people';
import { buildGalacticWorld, galacticCapital } from './render/perf/galacticScene';
import { runSimBenchPage, simBenchFromUrl } from './render/perf/simBenchPage';
import { tryFullscreen, tryLockLandscape } from './input/orientation';
import type { SimEvent } from './sim/events';

const app = document.getElementById('app');
if (!app) throw new Error('Falta el elemento #app');

// La escena se dibuja con Canvas 2D (por defecto) o con Pixi (`?renderer=pixi`, docs/MIGRACION.md).
function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const kind = chooseRenderer(window.location.search, localStore());
const screen = createScreen(app, kind === 'pixi');
const { canvas, ctx } = screen;
// ?bench=region o ?bench=system: la escena de referencia, con semilla fija, para comparar los dos
// renders (en el mapa o dentro del sistema de su pareja central).
const benchView = benchFromUrl(window.location.search);
// ?bench=galactic: una galáctica que ya domina 40 sistemas, para probarla sin jugar desde cero.
const query = new URLSearchParams(window.location.search);
// ?bench=towns: un planeta con civilización por etapa (de Tribus a Galáctica) para probar los
// planos de los pueblos; &race= fija la raza (si no, van por turnos) y &stage= cuál se abre.
// ?bench=lineage: la misma, con notables en la capital a punto de dejar linaje (lineageScene.ts).
const towns =
  benchView === 'towns' || benchView === 'lineage' ? buildTownsWorld(rules, query.get('race')) : null;
const bench = towns
  ? towns.world
  : benchView === 'galactic'
    ? buildGalacticWorld(rules)
    : benchView
      ? buildBenchWorld(rules)
      : undefined;
const game = new Game(canvas, ctx, rules, bench);
// La escena arranca en pausa: los dos renders enseñan lo mismo (con ▶ se ve en movimiento). La
// galáctica no: es para verla jugar.
if (bench && benchView !== 'galactic' && !game.time.paused) game.time.togglePause();
if (bench && benchView === 'galactic') {
  const capital = galacticCapital(bench);
  if (capital) game.camera.centerOn(capital.x, capital.y);
}
if (bench && benchView === 'system') {
  const id = benchSystemStar(bench);
  if (id !== null) game.showSystem(id);
}
if (bench && benchView === 'surface') {
  // &giant=1: un gigante de la escena en vez del planeta oceánico.
  const giant = new URLSearchParams(window.location.search).get('giant') === '1';
  const id = benchSurfacePlanet(bench, giant);
  if (id !== null) game.showSurface(id);
  // &zoom=N: entra con casillas de N px (2 = lo más lejos); &col=X&row=Y: centrada en esa casilla;
  // &globe=1: en vista de globo.
  const q = new URLSearchParams(window.location.search);
  const num = (k: string) => (q.has(k) ? Number(q.get(k)) : null);
  game.setSurfaceView(num('zoom'), num('col'), num('row'), q.get('globe') === '1');
}
if (towns) {
  const start = townsStart(towns.planets, query.get('stage'));
  if (start) game.showSurface(start.planetId);
  const num = (k: string) => (query.has(k) ? Number(query.get(k)) : null);
  // Sin &col=&row=, centrada en la capital (con &zoom=, ya se ve el plano).
  const capital = start ? townsCapital(towns.world, rules, start.planetId) : null;
  game.setSurfaceView(
    num('zoom'),
    num('col') ?? capital?.col ?? null,
    num('row') ?? capital?.row ?? null,
  );
}
/** En ?bench=lineage, en cuanto se ve gente en la capital: sus notables y el reloj adelantado. */
let lineagePending = benchView === 'lineage';
function seedLineageScene(): void {
  if (!lineagePending || !towns) return;
  const start = townsStart(towns.planets, query.get('stage'));
  const capital = start ? townsCapital(towns.world, rules, start.planetId) : null;
  if (!start || !capital) return;
  const tile = Math.floor(capital.row) * rules.surface.cols + Math.floor(capital.col);
  const crowd = shownCrowds().find((c) => c.tile === tile && c.crowd.active > 0)?.crowd;
  if (!crowd) return;
  lineagePending = false;
  const seeded = seedLineages(game.world, crowd, rules);
  if (seeded) game.world.year = seeded.year;
  console.info('Escena de linajes', seeded);
}
if (new URLSearchParams(window.location.search).has('perf')) game.togglePerf();
// ?bench=sim: mide la simulación (gas por celda, cada parte del paso por cuerpo) con el juego en
// pausa, para decidir el universo grande de la fase 8 con los números del móvil.
if (simBenchFromUrl(window.location.search)) {
  if (!game.time.paused) game.time.togglePause();
  runSimBenchPage(app, rules);
}

// En la escena de referencia, &at=bh centra el mapa en un agujero negro y &fx=<evento> lo dispara
// en el centro de la pantalla (&fxDelay=segundos: más tarde), para ver los efectos en los dos renders.
function benchEffects(): void {
  if (!bench) return;
  const q = new URLSearchParams(window.location.search);
  if (q.get('at') === 'bh') {
    const hole = game.world.bodies.find((b) => b.phase === 'black_hole');
    if (hole) game.camera.centerOn(hole.x, hole.y);
  }
  const type = q.get('fx');
  if (!type) return;
  const fire = () => {
    const c = game.camera;
    const x = c.x + VIEW_W / c.cellPx / 2;
    const y = c.y + VIEW_H / c.cellPx / 2;
    game.bus.publish({ type, x, y, mass: 20, year: game.world.year } as SimEvent);
  };
  setTimeout(fire, Number(q.get('fxDelay') ?? 0) * 1000);
}

// data/render.json puede fijar calidad y filtro de paleta por encima de la dirección y del navegador.
const overrides = renderJson as RenderOverrides;
const quality = qualityChoice(window.location.search, localStore(), overrides);
const paletteOn = paletteFilterOn(window.location.search, localStore(), overrides);
/** Mientras se mide la calidad al arrancar: recibe el tiempo de cada fotograma. */
let qualityStep: ((dtMs: number) => void) | null = null;

if (kind === 'pixi') {
  // Pixi se carga aparte: quien juega con Canvas no lo descarga. Hasta que esté listo (o si el
  // móvil no tiene WebGL) la escena la sigue pintando el Canvas 2D.
  void (async () => {
    try {
      const { PixiRenderer } = await import('./render/pixi/PixiRenderer');
      const layer = document.createElement('canvas');
      layer.id = 'scene';
      screen.addLayerBelow(layer);
      const scene = await PixiRenderer.create(layer, VIEW_W, VIEW_H);
      onViewResize((w, h) => scene.resize(w, h));
      scene.resize(VIEW_W, VIEW_H); // por si la pantalla giró mientras cargaba
      // Calidad (render/quality.ts): la pedida o, en automático, normal mientras se mide el
      // arranque. La escena de referencia no se mide: siempre igual, para comparar.
      scene.setQuality(quality === 'auto' ? 'normal' : quality, paletteOn);
      if (quality === 'auto' && !bench) {
        const probe = new QualityProbe();
        qualityStep = (dt) => {
          const mode = probe.add(dt);
          if (!mode) return;
          scene.setQuality(mode, paletteOn);
          qualityStep = null;
          console.info(`Calidad del render: ${mode}`);
        };
      }
      game.setSceneRenderer(scene);
      benchEffects();
    } catch (err) {
      console.warn('No se pudo arrancar Pixi; sigue el Canvas 2D', err);
    }
  })();
}

if (kind !== 'pixi') benchEffects();

let last = performance.now();
function frame(now: number): void {
  const dt = now - last;
  last = now;
  game.frame(dt);
  seedLineageScene();
  qualityStep?.(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Al volver de otra pestaña no se recupera el tiempo perdido.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    last = performance.now();
    game.time.reset();
  }
});

tryLockLandscape();
window.addEventListener(
  'pointerdown',
  () => {
    tryFullscreen();
    tryLockLandscape();
  },
  { once: true },
);

// Acceso desde la consola del navegador para depurar.
(window as unknown as { game: Game }).game = game;
