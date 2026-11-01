import './style.css';
import { rules } from './rules/config';
import { Game } from './game';
import { createScreen } from './render/screen';
import { tryFullscreen, tryLockLandscape } from './input/orientation';

const app = document.getElementById('app');
if (!app) throw new Error('Falta el elemento #app');

const { canvas, ctx } = createScreen(app);
const game = new Game(canvas, ctx, rules);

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
