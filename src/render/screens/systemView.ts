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
import { drawBolides } from '../bolideLayer';
import { PlanetAlarms } from '../planetAlarms';
import { FlareFx } from '../flareLayer';
import type { SimEvent } from '../../sim/events';
import { drawLifeMarks, lifeLegend, type LifeLegendEntry } from '../lifeMarks';
import { drawPlanet } from '../planetLook';
import { VIEW_H, VIEW_W } from '../screen';
import { CanvasPainter } from '../canvas/CanvasPainter';
import { drawRing, drawStar, phaseLabel, starLook } from '../starLayer';
import {
  EJECT_MARGIN_PX,
  distanceForRadius,
  planetPx,
  planetPosition,
  radiusForDistance,
  type SystemFrame,
} from '../systemGeometry';
import { drawIcon } from '../ui/icons';
import { SystemZoom } from '../systemZoom';
import { orbitAllowed, type OrbitLimits } from '../../rules/multiples';
import { companionView, drawFarCompanions, drawForbidden, pairOffsets } from './systemCompanions';
import { milestoneText } from '../ui/hud';
import { whiteDwarfLines } from '../ui/systemSheet';
import { MIN_BUTTON, THEME, drawButton, fitLabel, type UiFrame } from '../ui/widgets';

/** Lo que la vista necesita del juego para reaccionar a los toques. */
export interface SystemActions {
  tapPlanet(p: Planet): void;
  /** Doble toque sobre un planeta: entra en su superficie. */
  openSurface?(p: Planet): void;
  /** Tocar la estrella del centro (o su pareja cerrada): abre su ficha. */
  tapStar(host: Body): void;
  /** Tocar una compañera lejana: su vista de sistema. */
  openStar(body: Body): void;
  /** Tocar los datos del sistema (la pareja): abre la ficha del sistema. */
  openSystemSheet?(host: Body): void;
  /** Soltar un planeta arrastrado a `distanceAU` (Infinity = fuera del sistema). */
  dropPlanet(p: Planet, distanceAU: number): void;
  /** ¿Arrastra planetas el poder activo? */
  canDrag(): boolean;
  close(): void;
}

const STAR_PX = 6;
const HIT = 8;
/** Dos toques al mismo planeta en menos de esto (segundos) son un doble toque. */
const DOUBLE_TAP_S = 0.35;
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
  // Una enana blanca: cuánto se ha enfriado y lo cerca que está de la supernova Ia.
  lines.push(...whiteDwarfLines(host, rules));
  return lines;
}

export class SystemView {
  private alarms = new PlanetAlarms();
  private flares = new FlareFx();
  /** Zoom de la vista (pellizco o rueda; arrastrar el fondo la mueve). */
  readonly zoom = new SystemZoom();

  /** Eventos que se ven en esta vista (los fogonazos). */
  onEvent(e: SimEvent, clock: number): void {
    this.flares.onEvent(e, clock);
  }
  hostId: number | null = null;
  selectedPlanet: number | null = null;
  /** Última fase vista de la estrella y cuándo cambió (reloj real), para resaltarla. */
  private seenPhase: string | null = null;
  private phaseChangedAt = -Infinity;
  private drag: { id: number; sx: number; sy: number } | null = null;
  private lastTap = { id: -1, at: -Infinity };

  get open(): boolean {
    return this.hostId !== null;
  }

  enter(host: Body): void {
    this.hostId = host.id;
    this.selectedPlanet = null;
    this.drag = null;
    this.seenPhase = host.phase;
    this.phaseChangedAt = -Infinity;
    this.zoom.reset();
  }

  leave(): void {
    this.hostId = null;
    this.selectedPlanet = null;
    this.drag = null;
    this.zoom.reset();
  }

  /** Marco de la vista: se aparta a la izquierda si hay una ficha abierta a la derecha. */
  frame(host: Body, rules: Rules, sheetOpen: boolean, planets: Planet[]): SystemFrame {
    const baseL =
      planets[0]?.baseLuminosity ??
      luminosityForPhase('main_sequence', host.mass, rules) + (host.companionL ?? 0);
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
    const f = this.zoom.apply(this.frame(host, rules, sheetOpen, planets));

    ctx.fillStyle = '#04050c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Arrastrar el fondo mueve la vista (solo con zoom).
    ui.panel({ x: 0, y: 0, w: VIEW_W, h: VIEW_H, onPan: (dx, dy) => this.zoom.panBy(dx, dy) });

    const view = companionView(world, rules, host);
    this.drawZones(ctx, host, rules, f, view.partner !== null);
    drawForbidden(ctx, view.limits, f, rules);
    for (const p of planets) {
      drawRing(ctx, f.cx, f.cy, radiusForDistance(p.distance, f, rules), '#1c2244', 40);
    }
    // Con pareja cerrada, las dos bailan en el centro; cada una se toca para ver su ficha.
    const [hx, hy, px, py] = view.partner ? pairOffsets(host, view.partner) : [0, 0, 0, 0];
    const stars: Array<[Body, number, number, string]> = [[host, hx, hy, 'system:star']];
    if (view.partner) stars.push([view.partner, px, py, 'system:partner']);
    const starPx = STAR_PX * (f.bodyScale ?? 1);
    for (const [star, ox, oy, id] of stars) {
      this.drawHost(ctx, star, rules, f, clock, ox, oy);
      const flare = this.flares.current(star.id, clock);
      if (flare) {
        const reach = radiusForDistance(flare.reachAU, f, rules);
        this.flares.draw(ctx, star.id, f.cx + ox, f.cy + oy, starPx, reach, clock);
        this.flares.drawWarning(ctx, star.id, f.cx + ox, f.cy + oy + starPx + 4, clock);
      }
      const hit = Math.max(view.partner ? HIT : HIT + 4, starPx + 2);
      ui.draggable({
        x: f.cx + ox - hit,
        y: f.cy + oy - hit,
        w: hit * 2,
        h: hit * 2,
        id,
        onTap: () => actions.tapStar(star),
      });
    }
    drawFarCompanions(ctx, ui, view, f, clock, (b) => actions.openStar(b));
    this.drawDisk(ctx, world, host, rules, f, clock);
    drawBelts(
      ctx,
      world.belts.filter((b) => b.hostId === host.id),
      orbitClock,
      f,
      rules,
    );

    this.alarms.observe(planets, clock);
    for (const p of planets) {
      // El que va de camino a chocar se dibuja en su viaje (abajo), no en su órbita.
      if (isTravelling(world, p)) continue;
      const [sx, sy] = planetPosition(p, orbitClock, f, rules);
      const r = planetPx(p, f);
      const hit = Math.max(HIT, r + 2);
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
      if (p.fallout !== undefined) this.alarms.drawFallout(ctx, sx, sy, r, clock);
      const nuke = this.alarms.nuke(p.id, clock);
      if (nuke !== null) this.alarms.drawNuke(ctx, sx, sy, r, nuke);
      if (p.radioactive || p.fallout !== undefined)
        drawIcon(ctx, 'radiation', Math.round(sx + r + 1), Math.round(sy - r - 7), '#ffe04a');
      if (p.id === this.selectedPlanet) drawRing(ctx, sx, sy, r + 3, THEME.gold, 12);
      const alarm = this.alarms.alarm(p.id, clock);
      if (alarm !== null) this.alarms.draw(ctx, sx, sy, r, alarm, clock);
      ui.draggable({
        x: sx - hit,
        y: sy - hit,
        w: hit * 2,
        h: hit * 2,
        id: `planet:${p.id}`,
        onTap: () => {
          const double = this.lastTap.id === p.id && clock - this.lastTap.at < DOUBLE_TAP_S;
          this.lastTap = double ? { id: -1, at: -Infinity } : { id: p.id, at: clock };
          if (double && actions.openSurface) actions.openSurface(p);
          else actions.tapPlanet(p);
        },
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
    drawBolides(ctx, world, host.id, orbitClock, clock, f, rules);
    this.drawDrag(ctx, rules, f, view.limits);
    if (this.seenPhase !== host.phase) {
      this.seenPhase = host.phase;
      this.phaseChangedAt = clock;
    }
    this.drawTitle(
      ctx,
      host,
      rules,
      planets.length,
      sheetOpen,
      clock - this.phaseChangedAt,
      view.lines,
      lifeLegend(world, rules, planets),
      clock,
      ui,
      actions.openSystemSheet && (() => actions.openSystemSheet!(host)),
    );

    // Abajo a la izquierda: arriba a la derecha lo tapan los avisos de medalla.
    const back = { x: 2, y: VIEW_H - 2 * MIN_BUTTON - 6, w: 50, h: MIN_BUTTON };
    drawButton(ctx, back, { icon: 'back', label: 'Atrás' });
    ui.button({ ...back, id: 'system:back', onPress: () => actions.close() });
    if (this.zoom.zoom > 1.01) {
      // Con zoom: un botón para volver a verlo entero, con el aumento actual.
      const reset = { x: back.x + back.w + 2, y: back.y, w: 40, h: MIN_BUTTON };
      const label = `×${this.zoom.zoom.toFixed(1).replace('.', ',')}`;
      drawButton(ctx, reset, { icon: 'lens', label });
      ui.button({ ...reset, id: 'system:zoom', onPress: () => this.zoom.reset() });
    }
  }

  private drawZones(
    ctx: CanvasRenderingContext2D,
    host: Body,
    rules: Rules,
    f: SystemFrame,
    twoSuns: boolean,
  ) {
    // Con pareja cerrada la zona templada sale del brillo de las dos.
    const L =
      luminosityForPhase(host.phase, host.mass, rules, host.phaseYears) +
      (twoSuns ? (host.companionL ?? 0) : 0);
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
    ox = 0,
    oy = 0,
  ) {
    const base = STAR_PX * (f.bodyScale ?? 1);
    const px = host.phase === 'red_giant' ? base * 1.6 : base;
    // Una cámara fija que pone la estrella en el centro con el tamaño de la vista.
    const camera = {
      toScreen: () => [f.cx + ox, f.cy + oy] as [number, number],
      cellPx: px / Math.max(currentRadius(host, rules), 1e-3),
    } as unknown as Camera;
    drawStar(new CanvasPainter(ctx), camera, host, rules, t);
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

  private drawDrag(
    ctx: CanvasRenderingContext2D,
    rules: Rules,
    f: SystemFrame,
    limits: OrbitLimits,
  ) {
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
    // En un sistema múltiple, fuera de las órbitas estables sale despedido.
    const ok = orbitAllowed(d, limits);
    const color = ok ? THEME.gold : THEME.warn;
    drawRing(ctx, f.cx, f.cy, radiusForDistance(d, f, rules), color, 60);
    const label = ok ? formatAU(d) : `${formatAU(d)}: inestable`;
    drawText(ctx, label, this.drag.sx, this.drag.sy - 10, color, 1, 'center');
  }

  private drawTitle(
    ctx: CanvasRenderingContext2D,
    host: Body,
    rules: Rules,
    count: number,
    compact: boolean,
    sincePhase: number,
    systemLines: string[] = [],
    legend: LifeLegendEntry[] = [],
    clock = 0,
    ui?: UiFrame,
    onSystem?: () => void,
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
    const sysTop = y + 8;
    for (const line of systemLines) {
      for (const part of wrapText(line, INFO_W)) {
        y += 8;
        drawText(ctx, part, x, y, '#9affb0');
      }
    }
    // Los datos del sistema se tocan para abrir su ficha.
    if (systemLines.length > 0 && ui && onSystem) {
      y += 8;
      drawText(ctx, 'ver ficha >', x, y, THEME.gold);
      const h = Math.max(MIN_BUTTON, y + 8 - sysTop);
      ui.button({ x: 0, y: sysTop - 2, w: INFO_W + 6, h, id: 'system:sheet', onPress: onSystem });
    }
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
    // Las marcas de vida de los planetas, solo las que hay en este sistema.
    y += 8;
    for (const e of legend) {
      y += 8;
      ctx.fillStyle = e.color;
      if (e.kind === 'ship') {
        // La nave da vueltas a un planetita, como en el mapa.
        ctx.fillStyle = '#5a6080';
        ctx.fillRect(x + 2, y + 1, 2, 2);
        const a = clock * 1.5;
        ctx.fillStyle = e.color;
        ctx.fillRect(
          Math.round(x + 3 + Math.cos(a) * 3),
          Math.round(y + 2 + Math.sin(a) * 3),
          1,
          1,
        );
      } else {
        ctx.fillRect(x + 2, y + 1, 2, 2);
      }
      drawText(ctx, e.label, x + 9, y, THEME.dim);
    }
  }
}
