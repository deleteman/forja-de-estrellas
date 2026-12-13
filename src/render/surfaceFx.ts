// Lo que se ve cuando algo cambia de golpe en la superficie que se está mirando, para que nada
// desaparezca de un fotograma al otro: las ciudades perdidas arden y echan humo unos segundos,
// los cambios grandes del mapa se funden poco a poco (la vista guarda el mapa de antes), y cada
// entrada nueva de la historia del planeta sale en un aviso; si es una catástrofe, con un
// destello rojo y una sacudida. Solo dibuja: mira la escena y la historia, no la simulación.
import type { City } from '../rules/surfaceLife';
import type { Planet, PlanetHistory } from '../sim/planets';
import { drawText, measureText } from './font';
import {
  ASH_SECONDS,
  ERUPT_SECONDS,
  FALL_SECONDS,
  FOAM_SECONDS,
  TIDE_SECONDS,
  WAVE_SECONDS,
  disc,
  drawAsh,
  drawBombardment,
  drawEruption,
  drawFlood,
  drawStrike,
  floodOrder,
  type Flood,
  type FxFrame,
} from './naturalFx';
import type { PixelCtx } from './painter';
import type { Rubble } from './surface/buildings';
import { VIEW_W } from './screen';
import type { SurfaceScene } from './surfaceScene';
import { historyText, isCatastrophe } from './ui/planetHistory';
import { THEME, fitLabel, type UiFrame } from './ui/widgets';

/** Segundos que arde una ciudad perdida, que dura el destello y la sacudida, y el aviso. */
export const RUIN_SECONDS = 5;
/** Segundos reales que los escombros del plano de una ciudad perdida siguen viéndose de cerca. */
export const RUBBLE_SECONDS = 60;
export const FLASH_SECONDS = 1.2;
export const SHAKE_SECONDS = 0.7;
export const BANNER_SECONDS = 5;
/** Segundos que tarda en fundirse un cambio grande del mapa. */
export const FADE_SECONDS = 1.5;
/** Un cambio es grande si cambia de color al menos esta fracción de las casillas. */
export const BIG_CHANGE = 0.03;

/** Segundos de cada explosión nuclear (destello, bola de fuego y hongo) y entre una y otra. */
export const BLAST_SECONDS = 2.2;
export const BLAST_GAP = 0.25;
/** Una guerra nuclear sacude más tiempo que otra catástrofe. */
export const NUKE_SHAKE_SECONDS = 2;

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

export type { FxFrame } from './naturalFx';

export class SurfaceFx {
  private planetId: number | null = null;
  private scene: SurfaceScene | null = null;
  private last: PlanetHistory | undefined;
  private ruins: Ruin[] = [];
  /** Ciudades perdidas con la escena de antes: de cerca, sus edificios quedan en escombros. */
  private rubble: Array<{ scene: SurfaceScene; index: number; at: number }> = [];
  private blasts: Array<{ tile: number; at: number }> = [];
  private flashAt = -Infinity;
  private flashColor = '255, 70, 40';
  private shakeFor = SHAKE_SECONDS;
  private banner: { text: string; bad: boolean; at: number } | null = null;
  /** Catástrofes que pasan solas (naturalFx.ts): erupciones, meteoritos, deshielo, bombardeo. */
  private eruptions: Array<{ tile: number; at: number }> = [];
  private ashAt = -Infinity;
  private strikes: Array<{ tile: number; at: number; wave: boolean }> = [];
  private flood: { flood: Flood; at: number } | null = null;
  private bombarding = false;

  /** Empieza a mirar otro planeta: lo que ya pasó no se anuncia. */
  private reset(p: Planet, scene: SurfaceScene): void {
    this.planetId = p.id;
    this.scene = scene;
    this.last = p.history.at(-1);
    this.ruins = [];
    this.rubble = [];
    this.blasts = [];
    this.eruptions = [];
    this.ashAt = -Infinity;
    this.strikes = [];
    this.flood = null;
    this.bombarding = p.bombardment === 'on' && !scene.map.banded;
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
    let lost: City[] = [];
    if (prev !== scene) {
      lost = lostCities(prev.layer.cities, scene.layer.cities);
      for (const c of lost) {
        this.ruins.push({
          tile: c.tile,
          color: prev.civs.get(c.civId)?.color ?? '#c8c8c8',
          at: clock,
        });
        this.rubble.push({ scene: prev, index: prev.layer.cities.indexOf(c), at: clock });
      }
      big = prev.map === scene.map ? changedShare(prev.colors, scene.colors) >= BIG_CHANGE : true;
      this.scene = scene;
    }
    const fresh = newEntries(p.history, this.last);
    this.last = p.history.at(-1);
    // De varias a la vez se anuncia la peor (o la última).
    const pick =
      fresh.find((h) => h.kind === 'nuclear') ??
      [...fresh].reverse().find(isCatastrophe) ??
      fresh.at(-1);
    if (pick) this.announce(historyText(pick), isCatastrophe(pick), clock);
    // Guerra nuclear: una explosión en cada ciudad perdida, una tras otra, y destello blanco.
    if (fresh.some((h) => h.kind === 'nuclear')) {
      lost.forEach((c, i) => this.blasts.push({ tile: c.tile, at: clock + i * BLAST_GAP }));
      this.flashColor = '255, 250, 230';
      this.shakeFor = NUKE_SHAKE_SECONDS + lost.length * BLAST_GAP;
    } else if (pick && isCatastrophe(pick)) {
      this.flashColor = '255, 70, 40';
      this.shakeFor = SHAKE_SECONDS;
    }
    this.natural(fresh, prev, scene, clock);
    this.bombarding = p.bombardment === 'on' && !scene.map.banded;
    this.ruins = this.ruins.filter((r) => clock - r.at < RUIN_SECONDS);
    this.rubble = this.rubble.filter((r) => clock - r.at < RUBBLE_SECONDS);
    this.blasts = this.blasts.filter((b) => clock - b.at < BLAST_SECONDS);
    this.eruptions = this.eruptions.filter((e) => clock - e.at < ERUPT_SECONDS);
    this.strikes = this.strikes.filter((s) => clock - s.at < FALL_SECONDS + WAVE_SECONDS);
    if (this.flood && clock - this.flood.at >= TIDE_SECONDS + FOAM_SECONDS) this.flood = null;
    return big;
  }

  /** Lo que se ve de las catástrofes nuevas que pasan en una casilla o en la costa. */
  private natural(
    fresh: readonly PlanetHistory[],
    prev: SurfaceScene,
    scene: SurfaceScene,
    clock: number,
  ): void {
    for (const h of fresh) {
      if (h.tile === undefined) continue;
      if (h.kind === 'supervolcano') {
        this.eruptions.push({ tile: h.tile, at: clock });
        this.ashAt = clock;
      } else if (h.kind === 'meteor') {
        // Ola si la casilla era mar antes del golpe.
        this.strikes.push({ tile: h.tile, at: clock, wave: (prev.map.rel[h.tile] ?? 0) < 0 });
      }
    }
    if (fresh.some((h) => h.kind === 'flash_melt') && prev.map !== scene.map) {
      const { cols, rows } = scene.map;
      const flood = floodOrder(prev.map.rel, scene.map.rel, cols, rows);
      if (flood.tiles.length > 0) this.flood = { flood, at: clock };
    }
  }

  /** ¿Se está viendo alguna catástrofe de las que pasan solas? */
  naturalActive(clock: number): boolean {
    return (
      this.bombarding ||
      this.eruptions.length > 0 ||
      this.strikes.length > 0 ||
      this.flood !== null ||
      clock - this.ashAt < ASH_SECONDS
    );
  }

  /** Erupciones, meteoritos, olas, la marea del deshielo, el bombardeo y la ceniza encima. */
  drawNatural(ctx: PixelCtx, f: FxFrame, clock: number): void {
    const scene = this.scene;
    if (!scene || scene.map.banded) return;
    const rows = scene.map.rows;
    const frame = { ...f, rows };
    if (this.bombarding) drawBombardment(ctx, frame, rows, this.planetId ?? 0, clock);
    if (this.flood) drawFlood(ctx, frame, this.flood.flood, clock - this.flood.at);
    for (const s of this.strikes) {
      drawStrike(ctx, frame, rows, s.tile, clock - s.at, s.wave, scene.map.rel);
    }
    for (const e of this.eruptions) {
      drawEruption(ctx, frame, e.tile, (clock - e.at) / ERUPT_SECONDS, clock);
    }
    drawAsh(ctx, frame, (clock - this.ashAt) / ASH_SECONDS);
  }

  /** Un aviso (y, si es malo, destello y sacudida). También para cuando se pierde el planeta. */
  announce(text: string, bad: boolean, clock: number): void {
    this.banner = { text: text.charAt(0).toUpperCase() + text.slice(1), bad, at: clock };
    if (bad) this.flashAt = clock;
  }

  /** Desplazamiento de la sacudida en este momento. */
  shake(clock: number): [number, number] {
    const t = clock - this.flashAt;
    if (t < 0 || t >= this.shakeFor) return [0, 0];
    const a = 3 * (1 - t / this.shakeFor);
    return [Math.round(Math.sin(clock * 70) * a), Math.round(Math.cos(clock * 53) * a)];
  }

  /** Fuego y humo sobre las ciudades perdidas. */
  /** Las ciudades perdidas que aún se ven en escombros y cuánto llevan (0..1). */
  rubbleNow(clock: number): Rubble[] {
    return this.rubble.map((r) => ({
      scene: r.scene,
      index: r.index,
      t: Math.min(1, Math.max(0, (clock - r.at) / RUBBLE_SECONDS)),
    }));
  }

  drawRuins(ctx: PixelCtx, f: FxFrame, clock: number): void {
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

  /**
   * Explosiones nucleares: destello blanco, bola de fuego que crece y un hongo de humo que sube y
   * se abre, en cada ciudad (una tras otra).
   */
  drawBlasts(ctx: PixelCtx, f: FxFrame, clock: number): void {
    // Tamaño de la explosión: nunca menor que 6 píxeles por casilla, para que se vea a ×1.
    const c = Math.max(f.cell, 6);
    for (const b of this.blasts) {
      const t = (clock - b.at) / BLAST_SECONDS;
      if (t < 0 || t >= 1) continue;
      const i = b.tile % f.cols;
      const j = Math.floor(b.tile / f.cols);
      const cy = f.top + j * f.cell + f.cell / 2;
      const x0 = ((((i - f.scroll) % f.cols) + f.cols) % f.cols) * f.cell + f.cell / 2;
      for (let cx = x0; cx < VIEW_W + f.mapW; cx += f.mapW) {
        if (cx > VIEW_W + 4 * c) break;
        // Destello: un círculo blanco que se abre.
        if (t < 0.12) {
          ctx.globalAlpha = 1 - t / 0.12;
          disc(ctx, cx, cy, c * (0.5 + (t / 0.12) * 2.5), '#ffffff');
        }
        // Bola de fuego: amarilla por dentro, naranja y roja por fuera, que se apaga.
        if (t < 0.55) {
          const k = Math.min(1, t / 0.3);
          ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 0.3) / 0.25);
          disc(ctx, cx, cy, c * (0.6 + 1.2 * k), '#ff4a1a');
          disc(ctx, cx, cy, c * (0.4 + 0.9 * k), '#ff9a3a');
          disc(ctx, cx, cy, c * (0.2 + 0.5 * k), '#fff0a0');
        }
        // El hongo: un tallo de humo que sube y una nube que se abre arriba.
        if (t > 0.2) {
          const k = (t - 0.2) / 0.8;
          const rise = c * (1 + 3 * Math.min(1, k * 1.5));
          ctx.globalAlpha = Math.max(0, 0.9 * (1 - k));
          ctx.fillStyle = '#8a8478';
          ctx.fillRect(
            Math.round(cx - c * 0.25),
            Math.round(cy - rise),
            Math.max(1, Math.round(c * 0.5)),
            Math.round(rise),
          );
          disc(ctx, cx, cy - rise, c * (0.8 + 0.8 * Math.min(1, k * 2)), '#a89c88');
          disc(ctx, cx, cy - rise - c * 0.2, c * (0.5 + 0.5 * Math.min(1, k * 2)), '#c8b8a0');
          ctx.globalAlpha = Math.max(0, 0.6 * (1 - k * 2));
          disc(ctx, cx, cy - rise + c * 0.3, c * 0.5, '#ff8a3a');
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /** El destello rojo de una catástrofe, encima de todo el mapa. */
  drawFlash(ctx: PixelCtx, w: number, h: number, clock: number): void {
    const t = clock - this.flashAt;
    if (t < 0 || t >= FLASH_SECONDS) return;
    ctx.fillStyle = `rgba(${this.flashColor}, ${(0.45 * (1 - t / FLASH_SECONDS)).toFixed(3)})`;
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
