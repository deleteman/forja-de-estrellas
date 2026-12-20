// Ficha de planeta: nombre, tipo, distancia, temperatura, cinco barras de composición, elementos
// presentes y, en su propia pestaña, el historial completo (sección 6 del GDD).
import { moonOrbitOf, moonsOf } from '../../sim/moons';
import { moonColor } from '../moonView';
import type { Rules } from '../../rules/config';
import { elementByZ } from '../../rules/elements';
import { BAR_KEYS } from '../../rules/planets';
import type { Body } from '../../sim/bodies';
import type { LifeStatus } from '../../sim/life';
import {
  findPlanet,
  planetClimate,
  planetName,
  type Planet,
  type PlanetHistory,
} from '../../sim/planets';
import { drawText, measureText, wrapText } from '../font';
import { formatAU, formatKm, formatMoonOrbit, formatOrbit, formatTemp } from '../format';
import { planetYear } from '../../sim/orbits';
import { barLook, planetLook } from '../planetLook';
import { drawFlag } from '../flags';
import { MAP_CELL, drawPlanetMap } from '../planetMap';
import type { SurfaceScene } from '../surfaceScene';
import { drawIcon } from './icons';
import { row, sheetFrame, sheetMaxH, SHEET } from './hud';
import { THEME, drawButton, fitLabel, type UiFrame } from './widgets';
import { HISTORY_LINE, drawPlanetHistory, historyPages, type HistoryView } from './planetHistory';
import { drawLifeTab, lifeRows, type LifeView } from './lifeTab';
import { POP_COUNTER } from './popCounter';
import { stuckReason } from './stuckText';
import { hazardNotes } from './hazardText';
import { sizeNote, sizeRowText } from './sizeText';
import { climateLine } from './climateText';
import { findCiv } from '../../sim/civ';
import { shortCount } from '../../rules/population';
import { populationOf } from '../../sim/population';
import type { World } from '../../sim/state';

const LINE = 7;
const BAR_W = 70;
/** Cada elemento es una casilla tocable de ELEM_W × ELEM_LINE píxeles. */
const ELEM_W = 12;
const ELEM_LINE = 9;
/** Segundos que se ve el nombre de un elemento tocado. */
const TIP_SECONDS = 3;

/** Una casilla de la lista de elementos (z = null: el «+N» de los que no caben). */
export interface ElementChip {
  z: number | null;
  symbol: string;
  col: number;
  row: number;
}

/**
 * Coloca los elementos en filas de casillas de ELEM_W. Si no caben en maxRows filas, la última
 * casilla dice cuántos faltan («+5»).
 */
/**
 * «0,39 UA · año: 88 días»: la distancia y lo que tarda en dar una vuelta, de más largo a más
 * corto (la fila enseña el primero que cabe). En una luna, «420.000 km · vuelta: 1,8 días»: la
 * distancia a su planeta y lo que tarda en rodearlo.
 */
export function distanceText(
  world: World | undefined,
  rules: Rules,
  planet: Planet,
  host: Body,
): string[] {
  // Una luna dice lo de su órbita alrededor de su planeta, no el año de él (moonOrbitOf).
  const moon = world ? moonOrbitOf(world, rules, planet) : null;
  if (moon) {
    const km = formatKm(moon.km);
    const turn = formatMoonOrbit(moon.days);
    return [`${km} · vuelta: ${turn}`, `${km} · ${turn}`, turn];
  }
  const year = formatOrbit(planetYear(world, rules, planet, host), rules.planets.orbit.daysPerYear);
  const au = formatAU(planet.distance);
  return [`${au} · año: ${year}`, `${au} · ${year}`, au];
}

export function elementGrid(zs: readonly number[], width: number, maxRows: number): ElementChip[] {
  const perRow = Math.max(1, Math.floor(width / ELEM_W));
  const room = perRow * Math.max(0, maxRows);
  const chips = zs.slice(0, room).map((z, i) => ({
    z: z as number | null,
    symbol: elementByZ(z)?.symbol ?? String(z),
    col: i % perRow,
    row: Math.floor(i / perRow),
  }));
  if (zs.length > room && chips.length > 0) {
    const last = chips[chips.length - 1]!;
    chips[chips.length - 1] = { ...last, z: null, symbol: `+${zs.length - room + 1}` };
  }
  return chips;
}

/** Filas que necesita la lista completa. */
export function elementRows(count: number, width: number): number {
  return Math.ceil(count / Math.max(1, Math.floor(width / ELEM_W)));
}

/** El texto del globo de un elemento: «Fe · Hierro (26)». */
export function elementTip(z: number): string {
  const el = elementByZ(z);
  return el ? `${el.symbol} · ${el.name} (${z})` : String(z);
}

/** El elemento tocado y cuándo (reloj real); se borra solo tras TIP_SECONDS. */
let tip: { planetId: number; z: number; at: number } | null = null;

export { historyText } from './planetHistory';

/** Las líneas de vida de la ficha: etapa, civilización y, si está atascada, qué le falta. */
export function lifeLines(status: LifeStatus | null): {
  value: string;
  civ: string | null;
  stuck: string | null;
} {
  if (!status) return { value: 'no', civ: null, stuck: null };
  const base = { value: status.label, civ: status.civName };
  const reason = stuckReason(status);
  return { ...base, stuck: reason ? `atascada: ${reason}` : null };
}

/** Cuántas filas de elementos caben y la altura de la ficha. */
export interface PlanetSheetFit {
  elements: number;
  mapRows: number;
  h: number;
}

const SECTION_GAP = 3;
/** Filas del mini mapa del planeta (cada una de MAP_CELL píxeles); encoge si no cabe. */
const MAP_ROWS = 10;
const MIN_MAP_ROWS = 4;
const mapH = (mapRows: number) => mapRows * MAP_CELL + SECTION_GAP;
/** Fila de pestañas (Ficha / Historia) bajo el título. */
const TAB_H = 11;
const TAB_ROW = TAB_H + 4;
/** Filas de elementos como mucho (el resto va en «+N»). */
const MAX_ELEMENT_ROWS = 4;

/**
 * Reparte el alto de la pestaña Ficha (hasta maxH): primero lo fijo (pestañas, datos, aviso de
 * atasco, mapa, barras); luego las filas de elementos que quepan.
 */
export function planetSheetFit(
  rows: number,
  stuckLines: number,
  elementLines: number,
  maxH: number,
): PlanetSheetFit {
  const fixed = 20 + TAB_ROW + rows * 9 + stuckLines * LINE + BAR_KEYS.length * LINE + 4;
  const section = (n: number) => (n > 0 ? SECTION_GAP + LINE + n * ELEM_LINE : 0);
  let e = Math.min(elementLines, MAX_ELEMENT_ROWS);
  let m = MAP_ROWS;
  const total = () => fixed + mapH(m) + section(e);
  // Primero menos filas de elementos, luego un mapa más bajo y, en último caso, sin elementos.
  while (total() > maxH && e > 1) e--;
  while (total() > maxH && m > MIN_MAP_ROWS) m--;
  if (total() > maxH) e = 0;
  return { elements: e, mapRows: m, h: total() };
}

/** Alto de la pestaña Historia: el de la ficha, o el máximo si así no cabe todo en una página. */
export function historySheetH(
  history: readonly PlanetHistory[],
  dataH: number,
  maxH: number,
): number {
  const area = (h: number) => h - 20 - TAB_ROW - 4;
  const fits = historyPages(history, SHEET.w - 12, Math.floor(area(dataH) / HISTORY_LINE));
  return fits.length > 1 ? Math.max(dataH, maxH) : dataH;
}

/** Pestaña abierta en la ficha de planeta (vuelve a «Ficha» al cambiar de planeta). */
export type PlanetTab = 'data' | 'history' | 'life';
let tabs: { planetId: number; tab: PlanetTab; history: HistoryView; life: LifeView } | null = null;

function tabsFor(planetId: number) {
  if (tabs?.planetId !== planetId)
    tabs = { planetId, tab: 'data', history: { page: 0 }, life: { page: 0 } };
  return tabs;
}

/** Cambia de pestaña (también la usan las pruebas). */
export function setPlanetTab(planetId: number, tab: PlanetTab): void {
  const t = tabsFor(planetId);
  t.tab = tab;
  t.history.page = 0;
  t.life.page = 0;
}

export function planetTab(planetId: number): PlanetTab {
  return tabsFor(planetId).tab;
}

export function drawPlanetSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  planet: Planet,
  host: Body,
  rules: Rules,
  life: LifeStatus | null,
  scene: SurfaceScene | null,
  time: number,
  actions: {
    onClose(): void;
    onName(): void;
    onNameCiv(): void;
    onSurface?(): void;
    /** Tocar el icono de una luna: la vista de sistema se acerca a ella. */
    onMoon?(moon: Planet): void;
  },
  /** Con el mundo, la ficha enseña la población y la pestaña Vida. */
  world?: World,
): void {
  const textW = SHEET.w - 12;
  const lifeText = lifeLines(life);
  const pop = world && planet.life ? populationLine(world, rules, planet, scene, time) : null;
  const climate = climateLine(world, rules, planet);
  const rows = (lifeText.civ ? 7 : 6) + (pop ? 1 : 0) + (climate ? 1 : 0);
  const isHome = !!world && !!life?.civId && findCiv(world, life.civId)?.homeId === planet.id;
  const note = sizeNote(planet, rules, life, isHome);
  const hazards = world ? hazardNotes(world, rules, planet) : [];
  const stuckLines = [
    ...(lifeText.stuck ? wrapText(lifeText.stuck, textW).slice(0, 2) : []),
    ...(note ? wrapText(note, textW).slice(0, 2) : []),
    ...hazards.flatMap((h) => wrapText(h, textW).slice(0, 2)),
  ];
  const elementCount = Math.max(1, elementRows(planet.elements.length, textW));
  const fit = planetSheetFit(rows, stuckLines.length, elementCount, sheetMaxH());
  const state = tabsFor(planet.id);
  const showHistory = state.tab === 'history';
  const showLife = state.tab === 'life' && !!world;
  const h = showHistory
    ? historySheetH(planet.history, fit.h, sheetMaxH())
    : showLife
      ? sheetMaxH()
      : fit.h;
  const chips = elementGrid(planet.elements, textW, fit.elements);
  const frame = sheetFrame(ctx, ui, planetName(planet), h, actions.onClose, {
    icon: 'name',
    id: 'sheet:planet-name',
    onPress: actions.onName,
  });
  const x = frame.x;
  drawTabs(ctx, ui, planet, x, frame.y, textW, !!world);
  const y = frame.y + TAB_ROW;
  if (showHistory) {
    const bottom = SHEET.y + Math.min(h, sheetMaxH()) - 4;
    drawPlanetHistory(ctx, ui, planet.history, state.history, x, y, textW, bottom - y);
    return;
  }
  if (showLife && world) {
    const bottom = SHEET.y + Math.min(h, sheetMaxH()) - 4;
    const rows = lifeRows(world, rules, planet, scene, time);
    drawLifeTab(ctx, ui, rows, state.life, x, y, textW, bottom - y);
    return;
  }
  const look = planetLook(planet.type);
  const { tempK, temperate } = planetClimate(planet, host, rules);

  ctx.fillStyle = look.color;
  ctx.fillRect(x, y, 3, 5 * 9 - 4);
  const tx = x + 6;
  row(ctx, tx, y, 'Tipo', look.label);
  row(ctx, tx, y + 9, 'Tam.', sizeRowText(planet, rules));
  row(ctx, tx, y + 18, 'Dist.', distanceText(world, rules, planet, host));
  row(ctx, tx, y + 27, 'Temp.', formatTemp(tempK));
  drawText(ctx, temperate ? 'templado' : '', tx + 24 + 44, y + 27, '#7aff9a');
  drawMoonRow(ctx, ui, world, planet, tx, y + 36, actions.onMoon);
  if (planet.radioactive || planet.fallout !== undefined)
    drawIcon(ctx, 'radiation', SHEET.x + SHEET.w - 14, y + 35, '#ffe04a');
  row(ctx, tx, y + 45, 'Vida', lifeText.value);
  if (lifeText.civ) {
    const kind = life?.civPersonality ? ` (${life.civPersonality})` : '';
    // Si sus linajes la empujan hacia otra personalidad, se dice (hito 8).
    const lean =
      life?.civPersonality && life.civLean
        ? ` (${life.civPersonality}, tira a ${life.civLean})`
        : '';
    const civText = fitLabel(
      [...(lean ? [`${lifeText.civ}${lean}`] : []), `${lifeText.civ}${kind}`, lifeText.civ],
      SHEET.w - 50,
    );
    row(ctx, tx, y + 54, 'Civ.', civText);
    if (life?.civFlag) drawFlag(ctx, life.civFlag, SHEET.x + SHEET.w - 14, y + 53);
    // Tocar la línea de la civilización la renombra.
    ui.button({
      x: SHEET.x + 2,
      y: y + 51,
      w: SHEET.w - 4,
      h: 12,
      id: 'sheet:civ-name',
      onPress: actions.onNameCiv,
    });
  }
  let ry = y + (lifeText.civ ? 63 : 54);
  if (pop) {
    drawText(ctx, 'Pobl.', tx, ry, THEME.dim);
    drawText(ctx, fitLabel([pop.text], SHEET.w - 50), tx + 24, ry, pop.color);
    ry += 9;
  }
  if (climate) {
    drawText(ctx, 'Clima', tx, ry, THEME.dim);
    drawText(ctx, climate.text, tx + 24, ry, climate.color);
  }

  let cy = y + rows * 9;
  for (const line of stuckLines) {
    drawText(ctx, line, x, cy, '#ffb04a');
    cy += LINE;
  }
  const mapCols = Math.floor(textW / MAP_CELL);
  drawPlanetMap(ctx, scene, x, cy, mapCols, fit.mapRows, time);
  if (actions.onSurface) {
    drawSurfaceButton(ctx, ui, x, cy, mapCols * MAP_CELL, fit.mapRows, actions.onSurface);
  }
  cy += mapH(fit.mapRows);
  for (const key of BAR_KEYS) {
    const bar = barLook(key);
    drawText(ctx, bar.label, x, cy, THEME.dim);
    ctx.fillStyle = '#1a1e3a';
    ctx.fillRect(x + 40, cy, BAR_W, 5);
    ctx.fillStyle = bar.color;
    ctx.fillRect(x + 40, cy, Math.round(BAR_W * planet.bars[key]), 5);
    cy += LINE;
  }
  if (fit.elements > 0) {
    cy += SECTION_GAP;
    drawText(ctx, 'Elementos', x, cy, THEME.dim);
    cy += LINE;
    drawElements(ctx, ui, planet, chips, x, cy, time);
  }
  drawTip(ctx, planet, chips, x, time);
}

/** Las pestañas Ficha / Historia (con cuántas entradas tiene la historia). */
function drawTabs(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  planet: Planet,
  x: number,
  y: number,
  w: number,
  withLife: boolean,
): void {
  const n = planet.history.length;
  const list: Array<{ id: PlanetTab; label: string; short: string }> = [
    { id: 'data', label: 'Ficha', short: 'Ficha' },
    { id: 'history', label: n > 0 ? `Historia (${n})` : 'Historia', short: 'Historia' },
  ];
  if (withLife) list.push({ id: 'life', label: 'Vida', short: 'Vida' });
  const tw = Math.floor((w - 2) / list.length);
  list.forEach((t, i) => {
    const r = { x: x + i * (tw + 2), y, w: tw, h: TAB_H };
    const active = planetTab(planet.id) === t.id;
    drawButton(ctx, r, { label: t.label, short: t.short, active });
    // Zona de toque algo más alta que la pestaña dibujada.
    ui.button({
      ...r,
      y: r.y - 2,
      h: r.h + 4,
      id: `sheet:tab:${t.id}`,
      onPress: () => setPlanetTab(planet.id, t.id),
    });
  });
}

/** La línea de población de la ficha: inteligentes si hay, si no animales o microbios. */
function populationLine(
  world: World,
  rules: Rules,
  planet: Planet,
  scene: SurfaceScene | null,
  time: number,
): { text: string; color: string } {
  const layer = scene && !scene.map.banded ? scene.layer : undefined;
  const pop = populationOf(world, rules, planet, layer);
  if (pop.intelligent > 0)
    return POP_COUNTER.read(`sheet:${planet.id}`, pop.intelligent, time, rules);
  if (pop.animals > 0) {
    const n = POP_COUNTER.read(`sheet:${planet.id}`, pop.animals, time, rules);
    return { ...n, text: `${n.text} animales` };
  }
  return { text: `${shortCount(pop.microbes)} microbios`, color: THEME.text };
}

/** El mini mapa entero es el botón Superficie, con su etiqueta en la esquina. */
function drawSurfaceButton(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  x: number,
  y: number,
  w: number,
  mapRows: number,
  onPress: () => void,
): void {
  const label = 'Superficie';
  const lw = measureText(label) + 4;
  ctx.fillStyle = 'rgba(4, 5, 12, 0.75)';
  ctx.fillRect(x + w - lw, y, lw, 8);
  drawText(ctx, label, x + w - lw + 2, y + 1, THEME.gold);
  ui.button({ x, y: y - 4, w, h: mapRows * MAP_CELL + 8, id: 'sheet:surface', onPress });
}

/** Primera fila de la lista de elementos de la ficha dibujada (para el globo). */
let elementsTop = 0;

/** Las casillas de elementos; tocar una enseña su nombre. Devuelve la y de debajo. */
function drawElements(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  planet: Planet,
  chips: ElementChip[],
  x: number,
  top: number,
  time: number,
): number {
  elementsTop = top;
  if (chips.length === 0) {
    drawText(ctx, '-', x, top + 1, THEME.text);
    return top + ELEM_LINE;
  }
  const active = tip && tip.planetId === planet.id && time - tip.at < TIP_SECONDS ? tip.z : null;
  for (const c of chips) {
    const cx = x + c.col * ELEM_W;
    const cy = top + c.row * ELEM_LINE;
    if (c.z !== null && c.z === active) {
      ctx.fillStyle = '#3a3270';
      ctx.fillRect(cx - 1, cy - 1, ELEM_W - 1, ELEM_LINE - 1);
    }
    drawText(ctx, c.symbol, cx, cy + 1, c.z === null ? THEME.dim : THEME.text);
    const z = c.z;
    if (z === null) continue;
    ui.button({
      x: cx - 1,
      y: cy - 1,
      w: ELEM_W,
      h: ELEM_LINE,
      id: `sheet:element:${z}`,
      onPress: () => {
        const same = tip?.planetId === planet.id && tip.z === z && time - tip.at < TIP_SECONDS;
        tip = same ? null : { planetId: planet.id, z, at: time };
      },
    });
  }
  return top + (chips[chips.length - 1]!.row + 1) * ELEM_LINE;
}

/** El globo con el nombre del elemento tocado, encima de su casilla y dentro de la ficha. */
function drawTip(
  ctx: CanvasRenderingContext2D,
  planet: Planet,
  chips: ElementChip[],
  x: number,
  time: number,
): void {
  if (!tip || tip.planetId !== planet.id || time - tip.at >= TIP_SECONDS) return;
  const z = tip.z;
  const chip = chips.find((c) => c.z === z);
  if (!chip) return;
  const text = elementTip(z);
  const w = measureText(text) + 6;
  const h = 9;
  const cx = x + chip.col * ELEM_W;
  const bx = Math.max(SHEET.x + 2, Math.min(cx - 2, SHEET.x + SHEET.w - 2 - w));
  const by = elementsTop + chip.row * ELEM_LINE - h - 1;
  ctx.fillStyle = THEME.panelBorder;
  ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
  ctx.fillStyle = '#0a0c1c';
  ctx.fillRect(bx, by, w, h);
  drawText(ctx, text, bx + 3, by + 2, THEME.gold);
}

/** Lado y paso de los iconos de luna de la ficha (cada uno se toca). */
const MOON_ICON = 4;
const MOON_ICON_STEP = 7;

/**
 * Fila «Lunas»: cuántas, con un icono del color de su tipo por cada una que se toca para acercarse
 * a ella. En la ficha de una luna, «Gira» y el nombre de su planeta.
 */
function drawMoonRow(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  world: World | undefined,
  planet: Planet,
  x: number,
  y: number,
  onMoon?: (moon: Planet) => void,
): void {
  if (planet.hostPlanetId !== undefined) {
    const host = world ? findPlanet(world, planet.hostPlanetId) : undefined;
    row(ctx, x, y, 'Gira', host ? planetName(host) : '?');
    return;
  }
  const moons = world ? moonsOf(world, planet.id) : [];
  const text = `${moons.length}${planet.rings ? ' + anillos' : ''}`;
  row(ctx, x, y, 'Lunas', text);
  let ix = x + 24 + measureText(text) + 4;
  for (const m of moons) {
    if (ix + MOON_ICON > SHEET.x + SHEET.w - 16) break;
    ctx.fillStyle = moonColor(m.type);
    ctx.fillRect(ix, y, MOON_ICON, MOON_ICON);
    if (onMoon) {
      ui.button({
        x: ix - 2,
        y: y - 3,
        w: MOON_ICON_STEP,
        h: 11,
        id: `sheet:moon:${m.id}`,
        onPress: () => onMoon(m),
      });
    }
    ix += MOON_ICON_STEP;
  }
}
