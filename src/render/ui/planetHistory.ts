// La pestaña «Historia» de la ficha de planeta: todo lo que le ha pasado, lo más reciente
// primero, en páginas que caben en la ficha. Solo dibuja.
import { elementByZ } from '../../rules/elements';
import type { SeedCheck } from '../../sim/lifePowers';
import { planetName, type Planet, type PlanetHistory } from '../../sim/planets';
import { drawText, measureText, wrapText } from '../font';
import { formatAU, formatYear } from '../format';
import { planetLook } from '../planetLook';
import { terraformHistoryText } from './terraformText';
import { SHEET, sheetFrame, sheetMaxH } from './hud';
import { THEME, drawButton, type UiFrame } from './widgets';

/** Alto de cada línea de la historia. */
export const HISTORY_LINE = 7;
/** Alto de la fila de páginas (‹ 1/3 ›) al pie de la pestaña. */
export const PAGER_H = 12;

/** Lo que cuenta el historial de cada resultado de choque. */
const IMPACT_TEXT: Record<string, string> = {
  moon: 'choque: gana una luna',
  merge: 'se une con otro planeta',
  water: 'le cae una bola de nieve',
  rings: 'gana anillos',
  swallow: 'se traga un planeta',
  strip: 'un golpe le arranca la roca',
  eject: 'un golpe rasante lanza fuera a otro',
  giant_merge: 'se funde con otro gigante',
  moon_crash: 'su luna cae sobre él',
};

/** Por qué se acabó algo, en pocas palabras (sin entrada: no se dice). */
const CAUSE_TEXT: Record<string, string> = {
  self_destruct: 'se autodestruye',
  nuclear: 'una guerra nuclear',
  war: 'perdió una guerra',
  neighbors: 'perdió una guerra',
  interstellar: 'perdió una guerra',
  plague: 'una plaga',
  pandemic: 'una pandemia',
  flood: 'se ahogó',
  climate: 'el planeta dejó de ser habitable',
  runaway_greenhouse: 'el invernadero lo convirtió en un mundo de lava',
  supervolcano: 'un supervolcán',
  star_died: 'murió su estrella',
  supernova: 'una supernova',
  flare: 'un fogonazo de su estrella',
  nova: 'una nova de su estrella',
  scorched: 'la gigante roja lo abrasó',
  exodus: 'se fueron todos huyendo del calor',
  grb: 'un estallido de rayos gamma',
  impact: 'un choque',
  hostile: 'no pudo vivir aquí',
  curse: 'una maldición',
  collapse: 'colapso',
  meteor: 'un meteorito',
  no_planets: 'se quedó sin planetas',
  recycled: 'una civilización galáctica lo deshizo en polvo',
};

/** « (motivo)» si se sabe el motivo. */
export function causeText(cause: unknown): string {
  const text = typeof cause === 'string' ? CAUSE_TEXT[cause] : undefined;
  return text ? `: ${text}` : '';
}

/** Por qué no pudo vivir la vida sembrada: «falta fósforo, azufre», «le falta agua»... */
export function unfitText(c: SeedCheck): string {
  const parts: string[] = [];
  if (!c.type) parts.push('este tipo de planeta no admite vida');
  else if (!c.temperate) parts.push('está fuera de la zona templada');
  if (!c.water) parts.push('le falta agua');
  if (c.clean === false) parts.push('la radiación lo hace inhabitable');
  if (c.missing.length > 0) {
    const names = c.missing.map((z) => elementByZ(z)?.name.toLowerCase() ?? String(z));
    parts.push(`falta ${names.join(', ')}`);
  }
  return parts.join(' · ') || 'no pudo vivir aquí';
}

/** Lo que cuenta el historial cuando algo malo le pasa al planeta (para el aviso y el destello). */
export function isCatastrophe(h: PlanetHistory): boolean {
  return (
    h.kind === 'extinct' ||
    h.kind === 'civ_end' ||
    h.kind === 'conquered' ||
    (h.kind === 'civ_stage' && h.from === 'down') ||
    (h.kind === 'mutation' && h.from === 'down') ||
    h.kind === 'nuclear' ||
    h.kind === 'meteor' ||
    h.kind === 'blight' ||
    h.kind === 'flooded' ||
    h.kind === 'climate_extinction' ||
    h.kind === 'supervolcano' ||
    h.kind === 'flash_melt' ||
    h.kind === 'greenhouse' ||
    (h.kind === 'snowball' && h.from === 'up') ||
    (h.kind === 'impact' && h.value !== 'moon' && h.value !== 'rings')
  );
}

/** «1 ciudad», «3 ciudades». */
function citiesText(n: number): string {
  return n === 1 ? '1 ciudad' : `${n} ciudades`;
}

/** Lo que dejó un meteorito: ciudades arrasadas y, a veces, el fin de la vida compleja. */
function meteorText(h: PlanetHistory): string {
  const cities = Number(h.value) > 0 ? `: arrasa ${citiesText(Number(h.value))}` : '';
  const end = h.cause === 'extinction' ? '; la vida compleja no sobrevive' : '';
  const what =
    h.from === 'belt'
      ? 'cae un asteroide del cinturón'
      : h.from === 'moon'
        ? 'su luna deja un cráter'
        : 'cae un meteorito';
  return `${what}${cities}${end}`;
}

/** Una línea del historial en palabras. */
export function historyText(h: PlanetHistory): string {
  const label = (t: unknown) => planetLook(String(t)).label.toLowerCase();
  switch (h.kind) {
    case 'born':
      return `nace: ${label(h.value)}`;
    case 'type':
      return h.from === 'snowball' ? `deshelado: ${label(h.value)}` : `pasa a ${label(h.value)}`;
    case 'comet':
      return 'le cae un cometa';
    case 'asteroid':
      return `asteroide de ${elementByZ(Number(h.value))?.name.toLowerCase() ?? h.value}`;
    case 'moon':
      return 'gana una luna';
    case 'decay':
      return 'se vuelve radiactivo';
    case 'orbit':
      return `nueva órbita: ${formatAU(Number(h.value))}`;
    case 'heat':
      return `temperatura ${Number(h.value) > 0 ? '+' : ''}${h.value}`;
    case 'life':
      return lifeOriginText(h);
    case 'extinct':
      return h.unfit
        ? `se extingue la vida: ${unfitText(h.unfit)}`
        : `se extingue la vida${causeText(h.cause ?? h.value)}`;
    case 'civ':
      return `nace la civilización ${h.value}`;
    case 'civ_stage':
      if (h.from === 'down') {
        if (h.cause === 'collapse') return `colapso: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'curse') return `maldición: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'nuclear')
          return `la guerra nuclear la hunde: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'meteor')
          return `el meteorito la hunde: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'supervolcano')
          return `el supervolcán la hunde: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'climate')
          return `el clima la hunde: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'plague')
          return `la plaga la hunde: vuelve a ${String(h.value).toLowerCase()}`;
        if (h.cause === 'pandemic')
          return `la pandemia la hunde: vuelve a ${String(h.value).toLowerCase()}`;
        return `retrocede a ${String(h.value).toLowerCase()}`;
      }
      return `llega a ${String(h.value).toLowerCase()}`;
    case 'civ_end':
      return `desaparece ${h.value}${causeText(h.cause)}`;
    case 'mutation': {
      const stage = String(h.value).toLowerCase();
      const by = causeText(h.cause).replace(/^: /, '') || 'algo';
      return h.from === 'down'
        ? `${by} daña la vida: vuelve a ${stage}`
        : `${by} provoca mutaciones: llega a ${stage}`;
    }
    case 'nuclear': {
      const war = h.who ? `${h.who} desata una guerra nuclear` : 'guerra nuclear';
      return Number(h.value) > 0
        ? `${war}: ${h.value} ciudades arrasadas, queda radiactivo`
        : `${war}: queda radiactivo`;
    }
    case 'nuclear_survivor':
      return h.from
        ? `${h.value} sobrevive a la guerra nuclear de ${h.from} y queda al mando`
        : `${h.value} sobrevive a la guerra nuclear y queda al mando`;
    case 'fallout_end':
      return 'la radiación se disipa';
    case 'survived':
      return h.from === 'under_ice'
        ? `la vida resiste bajo el hielo${causeText(h.cause)}`
        : `la vida resiste${causeText(h.cause)}`;
    case 'ocean_found':
      if (h.from === 'glow') return 'la vida brilla por las grietas: hay un océano bajo el hielo';
      if (h.from === 'opened') return 'el hielo se abre: debajo hay un océano';
      return `${h.who || 'una civilización'} la sondea: hay un océano bajo el hielo`;
    case 'freed':
      return h.from ? `deja de girar alrededor de ${h.from}` : 'deja de ser una luna';
    case 'thawed':
      return 'se deshiela';
    case 'base':
      return `${h.who || 'una civilización'} pone una base sobre el hielo`;
    case 'probed':
      return h.value
        ? `${h.who || 'la base'} sondea el océano: hay ${String(h.value).toLowerCase()}`
        : `${h.who || 'la base'} sondea el océano: no hay vida`;
    case 'base_lost':
      return 'se abandona la base del hielo';
    case 'terraform':
      return terraformHistoryText(h);
    case 'ice_opened':
      return h.from === 'killed'
        ? 'se abre el hielo: el agua hierve en el vacío y la vida de alrededor muere'
        : 'se abre el hielo';
    case 'conquered':
      return h.from ? `${h.value} conquista a ${h.from}` : `lo conquista ${h.value}`;
    case 'seceded':
      return h.from ? `se independiza de ${h.from}: nace ${h.value}` : `nace ${h.value}`;
    case 'captured':
      return `lo captura ${h.value}`;
    case 'impact':
      return IMPACT_TEXT[String(h.value)] ?? 'sufre un choque';
    case 'steered':
      return h.who
        ? `${h.who} lo lleva a ${formatAU(Number(h.value))}`
        : `lo llevan a ${formatAU(Number(h.value))}`;
    case 'exodus':
      return h.from
        ? `llegan huyendo de ${h.from}: se perdió el ${h.value} %`
        : `llegan huyendo: se perdió el ${h.value} %`;
    case 'meteor':
      return meteorText(h);
    case 'blight':
      return Number(h.value) > 0
        ? `una plaga vacía ${citiesText(Number(h.value))}`
        : 'una plaga vacía una región';
    case 'drought':
      return 'una sequía seca bosques y pastos';
    case 'flare':
      return 'su estrella le lanza un fogonazo';
    case 'climate':
      return climateHistoryText(Number(h.value), h.from === 'up');
    case 'sea_level':
      return h.from === 'up' ? 'el mar sube y se traga la costa' : 'el mar baja y deja costa nueva';
    case 'flooded':
      return `el mar inunda ${citiesText(Number(h.value) || 0)} de la costa`;
    case 'climate_extinction':
      return h.who
        ? `el calor acaba con ${h.who}: solo quedan microbios`
        : 'el calor acaba con la vida compleja: solo quedan microbios';
    case 'greenhouse':
      return `el invernadero se dispara: mundo de lava en ${h.value} M años`;
    case 'snowball':
      return snowballText(h);
    case 'bombardment':
      return h.from === 'down'
        ? 'acaba el bombardeo temprano'
        : `bombardeo temprano: impactos durante ${h.value} M años`;
    case 'supervolcano':
      if (h.from === 'evacuated') return 'estalla un supervolcán: la zona ya estaba evacuada';
      return Number(h.value) > 0
        ? `estalla un supervolcán: arrasa ${citiesText(Number(h.value))}`
        : 'estalla un supervolcán';
    case 'belt_gathered':
      return Number(h.value) > 0
        ? `se le junta el cinturón de asteroides (elementos nuevos: ${h.value})`
        : 'se le junta el cinturón de asteroides';
    case 'defended':
      return h.value === 'supervolcano'
        ? `${h.who || 'su civilización'} ve venir un supervolcán y evacúa la zona`
        : `${h.who || 'su civilización'} desvía un asteroide del cinturón`;
    case 'flash_melt':
      return 'deshielo brusco: el mar sube de golpe';
  }
}

/** La bola de nieve: empieza (con lo que pierde la vida) o se deshiela. */
function snowballText(h: PlanetHistory): string {
  if (h.from === 'down') return 'se deshiela la bola de nieve';
  const lost = Number(h.value) > 0 ? `: se pierden ${citiesText(Number(h.value))}` : '';
  const microbes = h.cause === 'microbes' ? ': la vida vuelve a microbios' : '';
  return `el planeta se hiela entero${lost}${microbes}`;
}

/** «el clima llega a +2 °C» / «el clima baja de +2 °C» (textos provisionales del diseñador). */
export function climateHistoryText(at: number, up: boolean): string {
  const deg = `${at > 0 ? '+' : '-'}${Math.abs(at)} °C`;
  return up ? `el clima llega a ${deg}` : `el clima vuelve de ${deg}`;
}

/** Una línea ya partida: el año (solo en la primera de cada entrada) y el texto. */
export interface HistoryLine {
  year: string | null;
  text: string;
}

/** Sangría de las líneas que siguen a la primera de una entrada. */
const INDENT = 6;

/**
 * Parte el historial (lo más reciente primero) en páginas de `perPage` líneas. Una entrada no se
 * corta entre dos páginas si cabe entera en una. Siempre hay al menos una página.
 */
export function historyPages(
  history: readonly PlanetHistory[],
  width: number,
  perPage: number,
): HistoryLine[][] {
  // La ficha pide las páginas varias veces por fotograma: se guardan mientras la historia no
  // cambie (misma longitud y misma última entrada).
  const last = history[history.length - 1];
  let memo = PAGES.get(history);
  if (!memo || memo.length !== history.length || memo.last !== last) {
    memo = { length: history.length, last, byLayout: new Map() };
    PAGES.set(history, memo);
  }
  const key = `${width}|${perPage}`;
  let pages = memo.byLayout.get(key);
  if (!pages) {
    pages = buildHistoryPages(history, width, perPage);
    memo.byLayout.set(key, pages);
  }
  return pages;
}

const PAGES = new WeakMap<
  readonly PlanetHistory[],
  { length: number; last: PlanetHistory | undefined; byLayout: Map<string, HistoryLine[][]> }
>();

function buildHistoryPages(
  history: readonly PlanetHistory[],
  width: number,
  perPage: number,
): HistoryLine[][] {
  const per = Math.max(1, perPage);
  const pages: HistoryLine[][] = [[]];
  for (const h of [...history].reverse()) {
    const year = formatYear(h.year).replace('Año ', '');
    const [first = '', ...rest] = wrapText(`${year}: ${historyText(h)}`, width);
    const lines: HistoryLine[] = [
      { year, text: first.slice(year.length + 1).trimStart() },
      ...wrapText(rest.join(' '), width - INDENT).map((text) => ({ year: null, text })),
    ];
    let page = pages[pages.length - 1]!;
    if (page.length > 0 && page.length + lines.length > per && lines.length <= per) {
      page = [];
      pages.push(page);
    }
    for (const line of lines) {
      if (page.length >= per) {
        page = [];
        pages.push(page);
      }
      page.push(line);
    }
  }
  return pages;
}

/** Lo que se ve de la pestaña: página elegida (se recoloca si el historial encoge). */
export interface HistoryView {
  page: number;
}

/**
 * Dibuja la página de historia en (x, y) con `h` píxeles de alto y, si hace falta, las flechas
 * para pasar de página al pie.
 */
export function drawPlanetHistory(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  history: readonly PlanetHistory[],
  view: HistoryView,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (history.length === 0) {
    drawText(ctx, 'Todavía no le ha pasado nada', x, y + 2, THEME.dim);
    return;
  }
  const all = historyPages(history, w, Math.floor(h / HISTORY_LINE));
  const paged = all.length > 1;
  const pages = paged ? historyPages(history, w, Math.floor((h - PAGER_H) / HISTORY_LINE)) : all;
  view.page = Math.min(Math.max(0, view.page), pages.length - 1);
  let cy = y;
  for (const line of pages[view.page]!) {
    if (line.year !== null) {
      drawText(ctx, `${line.year}:`, x, cy, THEME.dim);
      drawText(ctx, line.text, x + measureText(`${line.year}: `) + 1, cy, THEME.text);
    } else {
      drawText(ctx, line.text, x + INDENT, cy, THEME.text);
    }
    cy += HISTORY_LINE;
  }
  if (!paged) return;
  const py = y + h - PAGER_H + 1;
  const bw = 24;
  const prev = { x, y: py, w: bw, h: PAGER_H - 1 };
  const next = { x: x + w - bw, y: py, w: bw, h: PAGER_H - 1 };
  drawButton(ctx, prev, { label: '<', disabled: view.page === 0 });
  drawButton(ctx, next, { label: '>', disabled: view.page === pages.length - 1 });
  drawText(ctx, `${view.page + 1}/${pages.length}`, x + w / 2, py + 3, THEME.text, 1, 'center');
  // Zona de toque más alta que el botón dibujado, sin salirse de la ficha por arriba.
  const hit = (r: typeof prev) => ({ ...r, y: r.y - 6, h: r.h + 8 });
  ui.button({
    ...hit(prev),
    id: 'sheet:history:prev',
    onPress: () => (view.page = Math.max(0, view.page - 1)),
  });
  ui.button({
    ...hit(next),
    id: 'sheet:history:next',
    onPress: () => (view.page = Math.min(pages.length - 1, view.page + 1)),
  });
}

/** La historia sola, en una ficha (desde la vista de superficie). */
export function drawHistorySheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  planet: Planet,
  view: HistoryView,
  onClose: () => void,
): void {
  const h = sheetMaxH();
  const { x, y } = sheetFrame(ctx, ui, `Historia · ${planetName(planet)}`, h, onClose);
  const top = y + 2;
  drawPlanetHistory(ctx, ui, planet.history, view, x, top, SHEET.w - 12, SHEET.y + h - 4 - top);
}

/** Cómo llegó la vida al planeta, según su origen (`life` en la historia). */
export function lifeOriginText(h: PlanetHistory): string {
  switch (h.value) {
    case 'natural':
      return 'aparece la vida';
    case 'seeded':
      return 'le siembran vida';
    case 'colony':
      return h.who ? `llega una colonia de ${h.who}` : 'llega una colonia';
    case 'terraformed':
      return h.who ? `${h.who} lo hace habitable` : 'lo hacen habitable';
    case 'settlers':
      return h.who ? `se asientan colonos de ${h.who}` : 'se asientan colonos';
    case 'panspermia':
      return 'llega vida de otro planeta (panspermia)';
    case 'debris':
      return 'vida en los escombros de un choque';
    case 'scenario':
      return 'tenía vida al empezar el escenario';
    default:
      return 'llega la vida';
  }
}
