// Ficha del sistema (se abre tocando los datos de la pareja en la vista de sistema): cada estrella
// con su tipo y masa; de la pareja central, su separación y si se pasan gas (y, si no, por qué);
// las novas; y de cada enana blanca, cuánto se ha enfriado y lo cerca que está del límite de
// Chandrasekhar (una barra que se llena hasta la supernova Ia). Si no cabe, va por páginas.
import type { Rules } from '../../rules/config';
import { coolingProgress } from '../../rules/planets';
import { systemLabel } from '../../rules/multiples';
import { displayName, type Body } from '../../sim/bodies';
import { gasFlow } from '../../sim/multipleInteractions';
import { findBody, type World } from '../../sim/state';
import { coreOf, systemOf, type StarSystem } from '../../sim/starSystems';
import { drawText } from '../font';
import { formatAU, formatMass } from '../format';
import { phaseLabel, starLook } from '../starLayer';
import { SHEET, sheetFrame, sheetMaxH } from './hud';
import { drawLifeTab, headerRow, textRow, type LifeRow, type LifeView } from './lifeTab';
import { THEME, type UiFrame } from './widgets';

const pct = (f: number) => `${Math.round(f * 100)} %`;

/** Cómo está el gas de la pareja central. */
export type PairGas = 'flowing' | 'close' | 'far';

export interface PairState {
  sepAU: number;
  gas: PairGas;
  /** Mientras se pasan gas: quién lo da y quién lo recibe. */
  donor?: Body;
  receiver?: Body;
}

/** La pareja central del sistema (si hay dos) y si se pasan gas. */
export function pairState(world: World, rules: Rules, sys: StarSystem): PairState | null {
  const core = coreOf(sys);
  const a = findBody(world, core[0]?.id ?? -1);
  const b = findBody(world, core[1]?.id ?? -1);
  if (!a || !b) return null;
  const sepAU = core[0]!.sepAU;
  const flow = gasFlow(a, b, sepAU, rules);
  if (flow) return { sepAU, gas: 'flowing', donor: flow[0], receiver: flow[1] };
  return { sepAU, gas: sepAU <= rules.multiples.transferAU ? 'close' : 'far' };
}

/** En palabras: «Le pasa gas a X», «Cerca: se pasarían gas...», «Lejos: ...». */
export function pairGasText(state: PairState, rules: Rules): string {
  switch (state.gas) {
    case 'flowing':
      return `${displayName(state.donor!)} le pasa gas a ${displayName(state.receiver!)}`;
    case 'close':
      return 'Bastante cerca: se pasarán gas cuando una sea gigante roja o enana blanca';
    case 'far':
      return `Demasiado lejos para pasarse gas: hace falta ${formatAU(rules.multiples.transferAU)} o menos`;
  }
}

/** La línea corta de la columna izquierda de la vista de sistema. */
export function pairShortText(state: PairState): string {
  return state.gas === 'flowing'
    ? 'se pasan gas'
    : state.gas === 'close'
      ? 'cerca: gas posible'
      : 'lejos: sin gas';
}

/** Cuánto le falta a una enana blanca para la supernova Ia (0..1 del límite). */
export function chandrasekharShare(body: Body, rules: Rules): number {
  return Math.min(1, body.mass / rules.stars.chandrasekhar);
}

/** Datos de una enana blanca en pocas palabras: «Fría al 34 %», «Límite Ia: 44 %». */
export function whiteDwarfLines(body: Body, rules: Rules): string[] {
  if (body.phase !== 'white_dwarf') return [];
  return [
    `Fría al ${pct(coolingProgress(body.phaseYears, rules))}`,
    `Límite Ia: ${pct(chandrasekharShare(body, rules))}`,
  ];
}

/** Barra «etiqueta [■■■■□□]»: en rojo cuando pasa de `warnAt`. */
function barRow(label: string, share: number, warnAt: number): LifeRow {
  return {
    h: 9,
    draw(ctx, x, y, w) {
      drawText(ctx, label, x, y, THEME.dim);
      const bx = x + 70;
      const bw = w - 70;
      ctx.fillStyle = '#1a1e3a';
      ctx.fillRect(bx, y, bw, 5);
      ctx.fillStyle = share >= warnAt ? THEME.warn : THEME.gold;
      ctx.fillRect(bx, y, Math.round(bw * Math.min(1, share)), 5);
    },
  };
}

/** Tipo (en secuencia principal) o fase, como en la vista de sistema. */
function kindLabel(body: Body): string {
  return body.phase === 'main_sequence' ? starLook(body.type).label : phaseLabel(body.phase);
}

/** Las filas de una estrella del sistema. */
function starRows(body: Body, rules: Rules, orbitAU: number | null): LifeRow[] {
  const rows = [textRow(displayName(body), `${kindLabel(body)}, ${formatMass(body.mass)}`)];
  if (orbitAU !== null) rows.push(textRow('Órbita', formatAU(orbitAU)));
  if (body.phase === 'white_dwarf') {
    rows.push(textRow('Enfriada', pct(coolingProgress(body.phaseYears, rules))));
    rows.push(barRow('Hasta la Ia', chandrasekharShare(body, rules), 0.9));
    if (body.novas) rows.push(textRow('Novas sola', String(body.novas)));
  }
  return rows;
}

/** Las filas de la ficha, de arriba abajo. */
export function systemSheetRows(world: World, rules: Rules, host: Body): LifeRow[] {
  const sys = systemOf(world, host);
  if (!sys) return starRows(host, rules, null);
  const rows: LifeRow[] = [headerRow('Estrellas')];
  for (const m of [...sys.members].sort((a, b) => a.level - b.level)) {
    const body = findBody(world, m.id);
    if (body) rows.push(...starRows(body, rules, m.level > 0 ? m.sepAU : null));
  }
  const pair = pairState(world, rules, sys);
  if (pair) {
    rows.push(headerRow('La pareja'));
    rows.push(textRow('Separación', formatAU(pair.sepAU)));
    const color = pair.gas === 'far' ? THEME.dim : '#ffb07a';
    rows.push(textRow('Gas', pairGasText(pair, rules), color));
    if (sys.novas > 0) rows.push(textRow('Novas', String(sys.novas)));
  }
  return rows;
}

/** La ficha del sistema de `host`. */
export function drawSystemSheet(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  world: World,
  rules: Rules,
  host: Body,
  view: LifeView,
  onClose: () => void,
): void {
  const sys = systemOf(world, host);
  const title = sys ? systemLabel(sys.members.length) : displayName(host);
  const h = sheetMaxH();
  const { x, y } = sheetFrame(ctx, ui, title, h, onClose);
  const top = y + 2;
  const rows = systemSheetRows(world, rules, host);
  drawLifeTab(ctx, ui, rows, view, x, top, SHEET.w - 12, SHEET.y + h - 4 - top);
}
