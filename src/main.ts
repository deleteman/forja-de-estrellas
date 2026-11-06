import './style.css';
import { rules } from './rules/config';
import { Game } from './game';
import { VIEW_H, VIEW_W, createScreen, onViewResize } from './render/screen';
import { chooseRenderer } from './render/rendererKind';
import {
  benchFromUrl,
  benchSurfacePlanet,
  benchSystemStar,
  buildBenchWorld,
} from './render/perf/benchScene';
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
const bench = benchView ? buildBenchWorld(rules) : undefined;
const game = new Game(canvas, ctx, rules, bench);
// La escena arranca en pausa: los dos renders enseñan lo mismo (con ▶ se ve en movimiento).
if (bench && !game.time.paused) game.time.togglePause();
if (bench && benchView === 'system') {
  const id = benchSystemStar(bench);
  if (id !== null) game.showSystem(id);
}
if (bench && benchView === 'surface') {
  // &giant=1: un gigante de la escena en vez del planeta oceánico.
  const giant = new URLSearchParams(window.location.search).get('giant') === '1';
  const id = benchSurfacePlanet(bench, giant);
  if (id !== null) game.showSurface(id);
  // &zoom=N: entra con esa zoom (0 = la más lejana); &col=X&row=Y: centrada en esa casilla;
  // &globe=1: en vista de globo.
  const q = new URLSearchParams(window.location.search);
  const num = (k: string) => (q.has(k) ? Number(q.get(k)) : null);
  game.setSurfaceView(num('zoom'), num('col'), num('row'), q.get('globe') === '1');
}
if (new URLSearchParams(window.location.search).has('perf')) game.togglePerf();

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
      // ?light=1: modo ligero (sin brillo, lente ni ondas) hasta que lo elija Quality (sesión 6).
      scene.setLight(new URLSearchParams(window.location.search).get('light') === '1');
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
