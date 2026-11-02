// Lo que se ve cuando algo cambia de golpe en la superficie que se está mirando, para que nada
// desaparezca de un fotograma al otro: las ciudades perdidas arden y echan humo unos segundos,
// los cambios grandes del mapa se funden poco a poco (la vista guarda el mapa de antes), y cada
// entrada nueva de la historia del planeta sale en un aviso; si es una catástrofe, con un
// destello rojo y una sacudida. Solo dibuja: mira la escena y la historia, no la simulación.
import type { City } from '../rules/surfaceLife';
import type { Planet, PlanetHistory } from '../sim/planets';
import { drawText, measureText } from './font';
import { VIEW_W } from './screen';
import type { SurfaceScene } from './surfaceScene';
import { historyText, isCatastrophe } from './ui/planetHistory';
import { THEME, fitLabel, type UiFrame } from './ui/widgets';

/** Segundos que arde una ciudad perdida, que dura el destello y la sacudida, y el aviso. */
export const RUIN_SECONDS = 5;
export const FLASH_SECONDS = 1.2;
export const SHAKE_SECONDS = 0.7;
export const BANNER_SECONDS = 5;
/** Segundos que tarda en fundirse un cambio grande del mapa. */
export const FADE_SECONDS = 1.5;
/** Un cambio es grande si cambia de color al menos esta fracción de las casillas. */
export const BIG_CHANGE = 0.03;

/** Ciudades que estaban y ya no están (o que ahora son de otra civilización). */
export function lostCities(before: readonly City[], after: readonly City[]): City[] {
  return before.filter((c) => !after.some((a) => a.tile === c.tile && a.civId === c.civId));
}

/** Fracción de casillas que cambiaron de color. */
export function changedShare(before: readonly string[], after: readonly string[]): number {
  if (before.length !== after.length || before.length === 0) return 1;
  let n = 0;
  for (let k = 0; k < before.length; k++) if (before[k] !== after[k]) n++;
  return n / before.length;
}

/** Las entradas de la historia posteriores a `last` (todas si `last` ya no está). */
export function newEntries(
  history: readonly PlanetHistory[],
  last: PlanetHistory | undefined,
): PlanetHistory[] {
  if (!last) return [...history];
  const i = history.lastIndexOf(last);
  return i < 0 ? [...history] : history.slice(i + 1);
}

interface Ruin {
  tile: number;
  color: string;
  at: number;
}

/** Dónde se dibuja el mapa (para situar las ruinas). */
export interface FxFrame {
  top: number;
  cell: number;
  cols: number;
  scroll: number;
  mapW: number;
}

export class SurfaceFx {
  private planetId: number | null = null;
  private scene: SurfaceScene | null = null;
  private last: PlanetHistory | undefined;
  private ruins: Ruin[] = [];
  private flashAt = -Infinity;
  private banner: { text: string; bad: boolean; at: number } | null = null;

  /** Empieza a mirar otro planeta: lo que ya pasó no se anuncia. */
  private reset(p: Planet, scene: SurfaceScene): void {
    this.planetId = p.id;
    this.scene = scene;
    this.last = p.history.at(-1);
    this.ruins = [];
    this.flashAt = -Infinity;
    this.banner = null;
  }

  /**
   * Compara con lo que se veía en el fotograma anterior. Devuelve true si el mapa cambió tanto
   * que conviene fundir el de antes con el nuevo.
   */
  observe(p: Planet, scene: SurfaceScene, clock: number): boolean {
    if (this.planetId !== p.id || !this.scene) {
      this.reset(p, scene);
      return false;
    }
    let big = false;
    const prev = this.scene;
    if (prev !== scene) {
      for (const c of lostCities(prev.layer.cities, scene.layer.cities)) {
        this.ruins.push({
          tile: c.tile,
          color: prev.civs.get(c.civId)?.color ?? '#c8c8c8',
          at: clock,
        });
      }
      big = prev.map === scene.map ? changedShare(prev.colors, scene.colors) >= BIG_CHANGE : true;
      this.scene = scene;
    }
    const fresh = newEntries(p.history, this.last);
    this.last = p.history.at(-1);
    // De varias a la vez se anuncia la peor (o la última).
    const pick = [...fresh].reverse().find(isCatastrophe) ?? fresh.at(-1);
    if (pick) this.announce(historyText(pick), isCatastrophe(pick), clock);
    this.ruins = this.ruins.filter((r) => clock - r.at < RUIN_SECONDS);
    return big;
  }

  /** Un aviso (y, si es malo, destello y sacudida). También para cuando se pierde el planeta. */
  announce(text: string, bad: boolean, clock: number): void {
    this.banner = { text: text.charAt(0).toUpperCase() + text.slice(1), bad, at: clock };
    if (bad) this.flashAt = clock;
  }

  /** Desplazamiento de la sacudida en este momento. */
  shake(clock: number): [number, number] {
    const t = clock - this.flashAt;
    if (t < 0 || t >= SHAKE_SECONDS) return [0, 0];
    const a = 3 * (1 - t / SHAKE_SECONDS);
    return [Math.round(Math.sin(clock * 70) * a), Math.round(Math.cos(clock * 53) * a)];
  }

  /** Fuego y humo sobre las ciudades perdidas. */
  drawRuins(ctx: CanvasRenderingContext2D, f: FxFrame, clock: number): void {
    const u = Math.max(1, Math.round(f.cell / 4));
    for (const r of this.ruins) {
      const t = (clock - r.at) / RUIN_SECONDS;
      const i = r.tile % f.cols;
      const j = Math.floor(r.tile / f.cols);
      const y = f.top + j * f.cell;
      const x0 = ((((i - f.scroll) % f.cols) + f.cols) % f.cols) * f.cell;
      for (let x = Math.round(x0); x < VIEW_W; x += f.mapW) {
        // Un resplandor de incendio que late alrededor.
        ctx.globalAlpha = Math.max(0, (1 - t) * (0.45 + 0.25 * Math.sin(clock * 9 + r.tile)));
        ctx.fillStyle = '#ff6a2a';
        ctx.fillRect(x - u * 2, y - u * 2, f.cell + u * 4, f.cell + u * 4);
        // Lo que queda de la ciudad, del color de su civilización, se apaga.
        ctx.globalAlpha = Math.max(0, 1 - t * 1.5);
        ctx.fillStyle = r.color;
        ctx.fillRect(x + u, y + u, f.cell - 2 * u, f.cell - 2 * u);
        // Llamas que parpadean.
        ctx.globalAlpha = Math.max(0, 1 - t);
        for (let k = 0; k < 3; k++) {
          const flick = Math.floor(clock * 12 + k * 3 + r.tile) % 3;
          ctx.fillStyle = ['#ffd65a', '#ff8a3a', '#ff4a2a'][(flick + k) % 3]!;
          ctx.fillRect(x + k * u + (flick % 2), y + f.cell - u * (2 + flick), u, u * (1 + (k % 2)));
        }
        // Humo que sube.
        ctx.fillStyle = 'rgba(150, 150, 150, 0.8)';
        for (let k = 0; k < 3; k++) {
          const rise = ((clock * 1.5 + k / 3) % 1) * f.cell * 2;
          ctx.fillRect(x + f.cell / 2 + (k - 1) * u, Math.round(y - rise), u, u);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /** El destello rojo de una catástrofe, encima de todo el mapa. */
  drawFlash(ctx: CanvasRenderingContext2D, w: number, h: number, clock: number): void {
    const t = clock - this.flashAt;
    if (t < 0 || t >= FLASH_SECONDS) return;
    ctx.fillStyle = `rgba(255, 70, 40, ${(0.45 * (1 - t / FLASH_SECONDS)).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  /** El aviso arriba, en el centro; tocarlo abre la historia. */
  drawBanner(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    clock: number,
    y: number,
    onPress: () => void,
  ): void {
    if (!this.banner || clock - this.banner.at > BANNER_SECONDS) return;
    const text = fitLabel([this.banner.text], VIEW_W - 20);
    const w = measureText(text) + 12;
    const x = Math.round(VIEW_W / 2 - w / 2);
    const h = 13;
    const blink = this.banner.bad && clock - this.banner.at < 1 && Math.floor(clock * 6) % 2 === 0;
    ctx.fillStyle = this.banner.bad ? '#ff5a3a' : THEME.panelBorder;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = blink ? '#3a0a08' : '#0a0c1c';
    ctx.fillRect(x, y, w, h);
    drawText(ctx, text, x + 6, y + 4, this.banner.bad ? '#ffb0a0' : THEME.gold);
    ui.button({ x, y: y - 6, w, h: h + 12, id: 'surface:banner', onPress });
  }
}
