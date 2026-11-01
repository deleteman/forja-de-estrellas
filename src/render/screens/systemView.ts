// Vista de sistema (Lupa): la estrella en el centro, sus planetas en órbitas circulares, el anillo
// verde de la zona templada y la línea de hielo punteada. Los planetas se tocan (ficha o poder)
// y, con Empujar, se arrastran a otra órbita. El tiempo sigue corriendo.
import type { Rules } from '../../rules/config';
import { habitableZone, iceLineAU, luminosityForPhase } from '../../rules/planets';
import { currentRadius, displayName, lifeInfo, type Body } from '../../sim/bodies';
import { planetsOf, type Planet } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';
import type { Camera } from '../camera';
import { drawText, wrapText } from '../font';
import { formatAgeShort, formatAU, formatMass } from '../format';
import { drawBelts, drawImpact, drawRings, isTravelling } from '../impactLayer';
import { drawLifeMarks } from '../lifeMarks';
import { drawPlanet, planetRadiusPx } from '../planetLook';
import { VIEW_H, VIEW_W } from '../screen';
import { drawRing, drawStar, phaseLabel, starLook } from '../starLayer';
import {
  EJECT_MARGIN_PX,
  distanceForRadius,
  planetPosition,
  radiusForDistance,
  type SystemFrame,
} from '../systemGeometry';
import { drawIcon } from '../ui/icons';
import { milestoneText } from '../ui/hud';
import { MIN_BUTTON, THEME, drawButton, fitLabel, type UiFrame } from '../ui/widgets';

/** Lo que la vista necesita del juego para reaccionar a los toques. */
export interface SystemActions {
  tapPlanet(p: Planet): void;
  /** Tocar la estrella del centro: abre su ficha. */
  tapStar(host: Body): void;
  /** Soltar un planeta arrastrado a `distanceAU` (Infinity = fuera del sistema). */
  dropPlanet(p: Planet, distanceAU: number): void;
  /** ¿Arrastra planetas el poder activo? */
  canDrag(): boolean;
  close(): void;
}

const STAR_PX = 6;
const HIT = 8;
/** Segundos que la línea de la fase brilla tras un cambio. */
const PHASE_FLASH_S = 4;
const INFO_W = 78;

/** Fase o tipo de la estrella como se lee en la vista: el tipo en secuencia principal. */
export function starKindLabel(host: Body): string {
  return host.phase === 'main_sequence' ? starLook(host.type).label : phaseLabel(host.phase);
}

/**
 * Datos de la estrella que se ven siempre a la izquierda de la vista de sistema: tipo o fase,
 * masa, edad y lo próximo que le pasará (en varias líneas si no cabe).
 */
export function starInfoLines(host: Body, rules: Rules, maxW = INFO_W): string[] {
  const lines = [starKindLabel(host), formatMass(host.mass), `Edad ${formatAgeShort(host.age)}`];
  const next = milestoneText(lifeInfo(host, rules), formatAgeShort);
  if (next) lines.push(...wrapText(next, maxW));
  return lines;
}

export class SystemView {
  hostId: number | null = null;
  selectedPlanet: number | null = null;
  /** Última fase vista de la estrella y cuándo cambió (reloj real), para resaltarla. */
  private seenPhase: string | null = null;
  private phaseChangedAt = -Infinity;
  private drag: { id: number; sx: number; sy: number } | null = null;

  get open(): boolean {
    return this.hostId !== null;
  }

  enter(host: Body): void {
    this.hostId = host.id;
    this.selectedPlanet = null;
    this.drag = null;
    this.seenPhase = host.phase;
    this.phaseChangedAt = -Infinity;
  }

  leave(): void {
    this.hostId = null;
    this.selectedPlanet = null;
    this.drag = null;
  }

  /** Marco de la vista: se aparta a la izquierda si hay una ficha abierta a la derecha. */
  frame(host: Body, rules: Rules, sheetOpen: boolean, planets: Planet[]): SystemFrame {
    const baseL =
      planets[0]?.baseLuminosity ?? luminosityForPhase('main_sequence', host.mass, rules);
    return {
      cx: sheetOpen ? 104 : 186,
      cy: 134,
      rMin: STAR_PX + 6,
      rMax: 82,
      scale: Math.sqrt(Math.max(baseL, 1e-9)),
    };
  }

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    rules: Rules,
    clock: number,
    orbitClock: number,
    sheetOpen: boolean,
    actions: SystemActions,
  ): void {
    const host = this.hostId === null ? undefined : findBody(world, this.hostId);
    if (!host) {
      actions.close();
      return;
    }
    const planets = planetsOf(world, host.id);
    const f = this.frame(host, rules, sheetOpen, planets);

    ctx.fillStyle = '#04050c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ui.panel({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });

    this.drawZones(ctx, host, rules, f);
    for (const p of planets) {
      drawRing(ctx, f.cx, f.cy, radiusForDistance(p.distance, f, rules), '#1c2244', 40);
    }
    this.drawHost(ctx, host, rules, f, clock);
    const hit = HIT + 4;
    ui.draggable({
      x: f.cx - hit,
      y: f.cy - hit,
      w: hit * 2,
      h: hit * 2,
      id: 'system:star',
      onTap: () => actions.tapStar(host),
    });
    this.drawDisk(ctx, world, host, rules, f, clock);
    drawBelts(
      ctx,
      world.belts.filter((b) => b.hostId === host.id),
      orbitClock,
      f,
      rules,
    );

    for (const p of planets) {
      // El que va de camino a chocar se dibuja en su viaje (abajo), no en su órbita.
      if (isTravelling(world, p)) continue;
      const [sx, sy] = planetPosition(p, orbitClock, f, rules);
      const r = planetRadiusPx(p);
      drawPlanet(ctx, p, sx, sy, r, clock);
      if (p.rings) drawRings(ctx, sx, sy, r);
      drawLifeMarks(ctx, world, rules, p, sx, sy, r, f.cx, f.cy, clock);
      for (let m = 0; m < p.moons; m++) {
        const a = clock * 2 + m * 2.1;
        ctx.fillStyle = '#d0d0d0';
        ctx.fillRect(
          Math.round(sx + Math.cos(a) * (r + 2)),
          Math.round(sy + Math.sin(a) * (r + 2)),
          1,
          1,
        );
      }
      if (p.radioactive)
        drawIcon(ctx, 'radiation', Math.round(sx + r + 1), Math.round(sy - r - 7), '#ffe04a');
      if (p.id === this.selectedPlanet) drawRing(ctx, sx, sy, r + 3, THEME.gold, 12);
      ui.draggable({
        x: sx - HIT,
        y: sy - HIT,
        w: HIT * 2,
        h: HIT * 2,
        id: `planet:${p.id}`,
        onTap: () => actions.tapPlanet(p),
        onDrag: (dx, dy) => {
          if (actions.canDrag()) this.drag = { id: p.id, sx: dx, sy: dy };
        },
        onDrop: (dx, dy) => {
          this.drag = null;
          if (!actions.canDrag()) return;
          actions.dropPlanet(p, distanceForRadius(Math.hypot(dx - f.cx, dy - f.cy), f, rules));
        },
      });
    }
    for (const impact of world.impacts) {
      if (impact.hostId === host.id) drawImpact(ctx, world, impact, orbitClock, clock, f, rules);
    }
    this.drawDrag(ctx, rules, f);
    if (this.seenPhase !== host.phase) {
      this.seenPhase = host.phase;
      this.phaseChangedAt = clock;
    }
    this.drawTitle(ctx, host, rules, planets.length, sheetOpen, clock - this.phaseChangedAt);

    // Abajo a la izquierda: arriba a la derecha lo tapan los avisos de medalla.
    const back = { x: 2, y: VIEW_H - 2 * MIN_BUTTON - 6, w: 50, h: MIN_BUTTON };
    drawButton(ctx, back, { icon: 'back', label: 'Atrás' });
    ui.button({ ...back, id: 'system:back', onPress: () => actions.close() });
  }

  private drawZones(ctx: CanvasRenderingContext2D, host: Body, rules: Rules, f: SystemFrame) {
    const L = luminosityForPhase(host.phase, host.mass, rules);
    if (L <= 0) return;
    const [inner, outer] = habitableZone(L, rules);
    const r0 = radiusForDistance(inner, f, rules);
    const r1 = radiusForDistance(outer, f, rules);
    if (r1 > f.rMin) {
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#3aff6a';
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, Math.max(r1, r0 + 2), 0, Math.PI * 2);
      ctx.arc(f.cx, f.cy, r0, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.globalAlpha = 1;
      drawRing(ctx, f.cx, f.cy, r0, '#3aff6a', 48);
      drawRing(ctx, f.cx, f.cy, r1, '#3aff6a', 48);
    }
    const ice = radiusForDistance(iceLineAU(L, rules), f, rules);
    if (ice > f.rMin) drawRing(ctx, f.cx, f.cy, ice, '#7ab8ff', 20);
  }

  private drawHost(
    ctx: CanvasRenderingContext2D,
    host: Body,
    rules: Rules,
    f: SystemFrame,
    t: number,
  ) {
    const px = host.phase === 'red_giant' ? STAR_PX * 1.6 : STAR_PX;
    // Una cámara fija que pone la estrella en el centro con el tamaño de la vista.
    const camera = {
      toScreen: () => [f.cx, f.cy] as [number, number],
      cellPx: px / Math.max(currentRadius(host, rules), 1e-3),
    } as unknown as Camera;
    drawStar(ctx, camera, host, rules, t);
  }

  private drawDisk(
    ctx: CanvasRenderingContext2D,
    world: World,
    host: Body,
    rules: Rules,
    f: SystemFrame,
    t: number,
  ) {
    const disk = world.disks.find((d) => d.hostId === host.id);
    if (!disk) return;
    const k = Math.min(1, disk.seconds / rules.planets.diskSeconds);
    const n = 160;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * (1 + (i % 3));
      const r = f.rMin + (((i * 37) % 100) / 100) * (f.rMax - f.rMin);
      ctx.globalAlpha = 0.8 - 0.5 * k;
      ctx.fillStyle = i % 4 ? '#c8a070' : '#fff0c0';
      ctx.fillRect(
        Math.round(f.cx + Math.cos(a) * r),
        Math.round(f.cy + Math.sin(a) * r * 0.9),
        1,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }

  private drawDrag(ctx: CanvasRenderingContext2D, rules: Rules, f: SystemFrame) {
    if (!this.drag) return;
    const r = Math.hypot(this.drag.sx - f.cx, this.drag.sy - f.cy);
    const d = distanceForRadius(r, f, rules);
    if (d === Infinity) {
      drawText(
        ctx,
        '¡Fuera del sistema!',
        this.drag.sx,
        this.drag.sy - 10,
        THEME.warn,
        1,
        'center',
      );
      drawRing(ctx, f.cx, f.cy, f.rMax + EJECT_MARGIN_PX, THEME.warn, 60);
      return;
    }
    drawRing(ctx, f.cx, f.cy, radiusForDistance(d, f, rules), THEME.gold, 60);
    drawText(ctx, formatAU(d), this.drag.sx, this.drag.sy - 10, THEME.gold, 1, 'center');
  }

  private drawTitle(
    ctx: CanvasRenderingContext2D,
    host: Body,
    rules: Rules,
    count: number,
    compact: boolean,
    sincePhase: number,
  ) {
    const x = 4;
    let y = 50;
    drawText(ctx, fitLabel([displayName(host)], INFO_W), x, y, THEME.gold);
    const flash = sincePhase < PHASE_FLASH_S && Math.floor(sincePhase * 4) % 2 === 0;
    starInfoLines(host, rules).forEach((line, i) => {
      y += 8;
      const color = i === 0 ? (flash ? THEME.gold : THEME.text) : THEME.dim;
      drawText(ctx, line, x, y, color);
    });
    if (compact) return;
    y += 10;
    drawText(ctx, count === 1 ? '1 planeta' : `${count} planetas`, x, y, THEME.text);
    if (count === 0) {
      drawText(ctx, 'Sin planetas: nacen de gas', x, y + 10, THEME.dim);
      drawText(ctx, 'con restos de otras estrellas', x, y + 18, THEME.dim);
      y += 18;
    }
    y += 14;
    ctx.fillStyle = '#3aff6a';
    ctx.fillRect(x, y + 1, 6, 2);
    drawText(ctx, 'zona templada', x + 9, y, THEME.dim);
    ctx.fillStyle = '#7ab8ff';
    ctx.fillRect(x, y + 9, 2, 2);
    ctx.fillRect(x + 4, y + 9, 2, 2);
    drawText(ctx, 'línea de hielo', x + 9, y + 8, THEME.dim);
  }
}
