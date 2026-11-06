import './style.css';
import { rules } from './rules/config';
import { Game } from './game';
import { VIEW_H, VIEW_W, createScreen, onViewResize } from './render/screen';
import { chooseRenderer } from './render/rendererKind';
import { benchFromUrl, buildBenchWorld } from './render/perf/benchScene';
import { tryFullscreen, tryLockLandscape } from './input/orientation';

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
// ?bench=region: la escena de referencia, con semilla fija, para comparar los dos renders.
const bench = benchFromUrl(window.location.search) ? buildBenchWorld(rules) : undefined;
const game = new Game(canvas, ctx, rules, bench);
if (new URLSearchParams(window.location.search).has('perf')) game.togglePerf();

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
      game.setSceneRenderer(scene);
    } catch (err) {
      console.warn('No se pudo arrancar Pixi; sigue el Canvas 2D', err);
    }
  })();
}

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
