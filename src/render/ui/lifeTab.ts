// Pestaña «Vida» de la ficha de planeta (fase 5): población (cada civilización con su retrato,
// bandera, etapa, ciudades, territorio y su población en todos sus planetas; animales, plantas y
// microbios), el planeta (tierra y mar, biomas, temperaturas, cráteres, radiación) y la vida en
// el tiempo (origen, etapa, máximo, lo vivido, la gráfica de población y la de clima). Si no cabe, va por páginas.
import type { Rules } from '../../rules/config';
import { stageAt } from '../../rules/life';
import { MOONS } from '../../rules/moons';
import {
  HISTORY_COUNTS,
  historyCounts,
  lifeOrigin,
  surfaceStats,
  type SurfaceStats,
} from '../../rules/lifeStats';
import { shortCount, type PopulationSample } from '../../rules/population';
import { raceOf } from '../../rules/races';
import { longevityNote } from '../../rules/civs';
import { findCiv, planetCivIds } from '../../sim/civ';
import { civPopulation, hasLived, populationOf } from '../../sim/population';
import { hasBigMoon } from '../../sim/moons';
import { inFallout, planetName, type Planet } from '../../sim/planets';
import type { World } from '../../sim/state';
import { drawFlag } from '../flags';
import { drawText, measureText, wrapText } from '../font';
import { formatAge, formatTemp, formatYear } from '../format';
import { drawPortrait } from '../portrait/portrait';
import type { SurfaceScene } from '../surfaceScene';
import { SHEET, sheetFrame, sheetMaxH } from './hud';
import { lifeOriginText, PAGER_H } from './planetHistory';
import { DROP_COLOR, POP_COUNTER } from './popCounter';
import { populationLossNote } from './hazardText';
import { shipText } from './shipText';
import { climateGraphRow } from './climateGraph';
import { THEME, drawButton, fitLabel, type UiFrame } from './widgets';

/** Color de la línea de la nave (el de las rutas interestelares). */
const SHIP_COLOR = '#5ad8ff';

const LINE = 8;
const CIV_H = 35;
const GRAPH_H = 30;
const BIOMES_SHOWN = 5;

/** Una fila de la pestaña: su alto y cómo se dibuja en (x, y) con `w` de ancho. */
export interface LifeRow {
  h: number;
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void;
}

/** Página elegida de la pestaña (se recoloca si cambia el número de páginas). */
export interface LifeView {
  page: number;
}

/** Reparte las filas en páginas de `h` píxeles; una fila nunca se parte. */
export function pageRows<T extends { h: number }>(rows: readonly T[], h: number): T[][] {
  const pages: T[][] = [[]];
  let used = 0;
  for (const r of rows) {
    if (used + r.h > h && pages[pages.length - 1]!.length > 0) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1]!.push(r);
    used += r.h;
  }
  return pages;
}

const statsCache = new WeakMap<SurfaceScene, SurfaceStats>();

function statsOf(scene: SurfaceScene, rules: Rules): SurfaceStats {
  let s = statsCache.get(scene);
  if (!s) {
    s = surfaceStats(scene.map, scene.layer, rules.surface);
    statsCache.set(scene, s);
  }
  return s;
}

const pct = (f: number) => `${Math.round(f * 100)} %`;

/** Columna de los valores y sangría de los que bajan a la línea siguiente. */
const VALUE_X = 70;
const INDENT = 6;
/** Ancho de las filas: el de la ficha menos sus márgenes (igual en la ficha y en la superficie). */
const ROW_W = SHEET.w - 12;

/**
 * Las líneas de una fila «etiqueta  valor»: si el valor no cabe junto a la etiqueta (o la
 * etiqueta invade su columna), baja a las líneas siguientes, partido y con sangría.
 */
export function textLines(
  label: string,
  value: string,
  w: number = ROW_W,
): { inline: boolean; below: string[] } {
  if (!value) return { inline: true, below: [] };
  const fits = measureText(label) < VALUE_X - 2 && measureText(value) <= w - VALUE_X;
  return fits ? { inline: true, below: [] } : { inline: false, below: wrapText(value, w - INDENT) };
}

/** Fila «etiqueta  valor» (si el valor no cabe, baja a las líneas siguientes). */
export function textRow(label: string, value = '', color: string = THEME.text): LifeRow {
  const { inline, below } = textLines(label, value);
  return {
    h: LINE * (1 + below.length),
    draw(ctx, x, y) {
      drawText(ctx, label, x, y, value ? THEME.dim : color);
      if (value && inline) drawText(ctx, value, x + VALUE_X, y, color);
      below.forEach((line, i) => drawText(ctx, line, x + INDENT, y + LINE * (i + 1), color));
    },
  };
}

/** Título de sección con una raya debajo. */
export function headerRow(label: string): LifeRow {
  return {
    h: LINE + 3,
    draw(ctx, x, y, w) {
      drawText(ctx, label, x, y + 2, THEME.gold);
      ctx.fillStyle = THEME.dim;
      ctx.fillRect(x, y + 9, w, 1);
    },
  };
}

/** Las filas de la pestaña, de arriba abajo. */
export function lifeRows(
  world: World,
  rules: Rules,
  p: Planet,
  scene: SurfaceScene | null,
  time: number,
): LifeRow[] {
  if (!hasLived(p)) {
    // Sin vida, la gráfica de clima sigue saliendo si el clima se ha movido.
    const noLife = textRow('Este planeta no tiene vida', '', THEME.dim);
    const climate = climateGraphRow(p.stats?.samples ?? []);
    const tide = tideRow(world, p);
    return [noLife, ...(tide ? [tide] : []), ...(climate ? [climate] : [])];
  }
  const pop = populationOf(world, rules, p, scene && !scene.map.banded ? scene.layer : undefined);
  const stats = scene && !scene.map.banded ? statsOf(scene, rules) : null;
  const rows: LifeRow[] = [headerRow('Población')];
  const counted = POP_COUNTER.read(`life:${p.id}`, pop.intelligent, time, rules);
  // Mientras el clima o un supervolcán le quiten gente, la población se ve en rojo y dice por qué.
  const loss = populationLossNote(world, p);
  rows.push(textRow('Inteligentes', counted.text, loss ? DROP_COLOR : counted.color));
  if (loss) rows.push(textRow('Baja', loss, DROP_COLOR));
  for (const id of planetCivIds(p)) {
    const civ = findCiv(world, id);
    if (!civ) continue;
    const stage = stageAt(civ.stage, rules)?.label ?? '';
    const cities = stats?.cities[civ.id] ?? 0;
    const land = stats ? pct(stats.territory[civ.id] ?? 0) : '-';
    const total = shortCount(civPopulation(world, rules, civ));
    rows.push({
      h: CIV_H,
      draw(ctx, x, y, w) {
        drawPortrait(ctx, civ, x, y);
        const tx = x + 35;
        const tw = w - 35;
        drawText(ctx, fitLabel([civ.name], tw - 12), tx, y + 1, THEME.gold);
        drawFlag(ctx, civ.flag, x + w - 8, y);
        drawText(
          ctx,
          fitLabel([`${stage} · ${raceOf(civ.race).label}`, stage], tw),
          tx,
          y + 9,
          THEME.text,
        );
        drawText(
          ctx,
          fitLabel([`${cities} ciudades · ${land} tierra`, `${cities} ciud. · ${land}`], tw),
          tx,
          y + 17,
          THEME.text,
        );
        drawText(ctx, fitLabel([`En total ${total}`, total], tw), tx, y + 25, THEME.dim);
      },
    });
    // Lo que le hace la esperanza de vida de su raza a sus ritmos (rules/civs.ts).
    const longevity = longevityNote(civ.race);
    if (longevity) rows.push(textRow('Vida', longevity));
    // La nave interestelar en camino (sim/ships.ts).
    const ship = shipText(world, civ);
    if (ship) rows.push(textRow('Nave', ship, SHIP_COLOR));
  }
  rows.push(textRow('Animales', shortCount(pop.animals)));
  if (stats) rows.push(textRow('Plantas', `${pct(stats.plants)} tierra`));
  rows.push(
    textRow('Microbios', stats ? `${pct(stats.microbes)} del mar` : shortCount(pop.microbes)),
  );

  if (stats) {
    rows.push(headerRow('El planeta'));
    rows.push(textRow('Tierra / mar', `${pct(stats.land)} / ${pct(stats.sea)}`));
    rows.push(textRow('Temperatura', `${formatTemp(stats.minK)} a ${formatTemp(stats.maxK)}`));
    if (stats.craters > 0) rows.push(textRow('Cráteres', `${stats.craters} casillas`));
    if (p.radioactive || inFallout(world, p)) {
      rows.push(textRow('Radiación', inFallout(world, p) ? 'lluvia radiactiva' : 'radiactivo'));
    }
    for (const b of stats.biomes.slice(0, BIOMES_SHOWN)) {
      rows.push({
        h: LINE,
        draw(ctx, x, y) {
          ctx.fillStyle = b.color;
          ctx.fillRect(x, y, 5, 5);
          drawText(ctx, b.label, x + 8, y, THEME.text);
          drawText(ctx, pct(b.share), x + VALUE_X, y, THEME.dim);
        },
      });
    }
  }

  rows.push(headerRow('La vida en el tiempo'));
  const tide = tideRow(world, p);
  if (tide) rows.push(tide);
  const origin = lifeOrigin(p.history);
  if (p.life) {
    rows.push(textRow('Desde', formatYear(p.life.since).replace('Año ', '')));
    if (origin) rows.push(textRow('Origen', lifeOriginText(origin)));
    const civ = findCiv(world, p.life.civId);
    const stage = stageAt(civ?.stage ?? p.life.stage, rules)?.label ?? '';
    rows.push(textRow('Etapa', stage));
    rows.push(textRow('Lleva', formatAge(civ?.stageYears ?? p.life.stageYears)));
  }
  rows.push(textRow('Máximo', shortCount(p.stats?.max ?? pop.intelligent)));
  const counts = historyCounts(p.history);
  for (const c of HISTORY_COUNTS) {
    if (counts[c.id]) rows.push(textRow(c.label, String(counts[c.id])));
  }
  const samples = p.stats?.samples ?? [];
  if (samples.length > 1) rows.push(graphRow(samples));
  const climate = climateGraphRow(samples);
  if (climate) rows.push(climate);
  return rows;
}

/** Con una luna grande, sus mareas aceleran la vida del planeta: la ficha lo dice. */
export function tideRow(world: World, p: Planet): LifeRow | null {
  if (!hasBigMoon(world, p.id)) return null;
  return textRow('Mareas', `vida +${Math.round(MOONS.bigMoonLifeBoost * 100)} % (luna grande)`);
}

/** Gráfica pequeña de la población: inteligentes si los hay; si no, animales. */
function graphRow(samples: readonly PopulationSample[]): LifeRow {
  const intelligent = samples.some((s) => s[1] > 0);
  const values = samples.map((s) => (intelligent ? s[1] : s[2]));
  return {
    h: GRAPH_H + LINE + 2,
    draw(ctx, x, y, w) {
      drawText(ctx, intelligent ? 'Población' : 'Animales', x, y, THEME.dim);
      const gy = y + LINE;
      ctx.fillStyle = '#1a1e3a';
      ctx.fillRect(x, gy, w, GRAPH_H);
      // Escala logarítmica: si no, todo lo que no sea el máximo queda pegado al suelo.
      const top = Math.log1p(Math.max(...values));
      if (top <= 0) return;
      ctx.fillStyle = '#7aff9a';
      for (let i = 0; i < w; i++) {
        const v = values[Math.min(values.length - 1, Math.floor((i / w) * values.length))]!;
        const bh = Math.round((Math.log1p(v) / top) * (GRAPH_H - 2));
        if (bh > 0) ctx.fillRect(x + i, gy + GRAPH_H - 1 - bh, 1, bh);
      }
    },
  };
}

/** Dibuja la pestaña en (x, y) con `h` de alto y, si hace falta, las flechas de página al pie. */
export function drawLifeTab(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  rows: readonly LifeRow[],
  view: LifeView,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const all = pageRows(rows, h);
  const pages = all.length > 1 ? pageRows(rows, h - PAGER_H) : all;
  view.page = Math.min(Math.max(0, view.page), pages.length - 1);
  let cy = y;
  for (const r of pages[view.page]!) {
    r.draw(ctx, x, cy, w);
    cy += r.h;
  }
  if (pages.length <= 1) return;
  const py = y + h - PAGER_H + 1;
  const bw = 24;
  const prev = { x, y: py, w: bw, h: PAGER_H - 1 };
  const next = { x: x + w - bw, y: py, w: bw, h: PAGER_H - 1 };
  drawButton(ctx, prev, { label: '<', disabled: view.page === 0 });
  drawButton(ctx, next, { label: '>', disabled: view.page === pages.length - 1 });
  drawText(ctx, `${view.page + 1}/${pages.length}`, x + w / 2, py + 3, THEME.text, 1, 'center');
  const hit = (r: typeof prev) => ({ ...r, y: r.y - 6, h: r.h + 8 });
  ui.button({
    ...hit(prev),
    id: 'sheet:life:prev',
    onPress: () => (view.page = Math.max(0, view.page - 1)),
  });
  ui.button({
    ...hit(next),
    id: 'sheet:life:next',
    onPress: () => (view.page = Math.min(pages.length - 1, view.page + 1)),
  });
}

/** La pestaña sola, en una ficha (desde la vista de superficie). */
export function drawLifeSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  world: World,
  rules: Rules,
  planet: Planet,
  scene: SurfaceScene | null,
  view: LifeView,
  time: number,
  onClose: () => void,
): void {
  const h = sheetMaxH();
  const { x, y } = sheetFrame(ctx, ui, `Vida · ${planetName(planet)}`, h, onClose);
  const top = y + 2;
  const rows = lifeRows(world, rules, planet, scene, time);
  drawLifeTab(ctx, ui, rows, view, x, top, SHEET.w - 12, SHEET.y + h - 4 - top);
}
