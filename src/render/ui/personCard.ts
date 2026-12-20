// La ficha de una persona de la superficie (fase 11, hito 5; anexo 2 §4): se abre tocándola con
// Mover. Retrato, nombre, raza, edad, oficio y lo que hace; rasgos; ánimo y necesidades; familia,
// amigos y rivales; su historia; y las acciones de sim/people/actions.ts (PERSON_ACTIONS), cada una
// un comando que se puede deshacer. Rasgo y Oficio piden antes cuál, en una rejilla de botones.
import { raceOf } from '../../rules/races';
import { TRAITS, traitOf } from '../../rules/traits';
import { findCiv } from '../../sim/civ';
import {
  canDo,
  personCommand,
  PERSON_ACTIONS,
  type ActionDef,
  type PersonCommand,
  type PersonTarget,
} from '../../sim/people/actions';
import type { Crowd, Person } from '../../sim/people/crowd';
import { PEOPLE } from '../../sim/people/peopleData';
import { moodOf, relationsOf, type RelationKind } from '../../sim/people/profile';
import type { World } from '../../sim/state';
import { drawText, measureText } from '../font';
import { formatAgeShort } from '../format';
import { drawPersonPortrait } from '../portrait/portrait';
import { VIEW_H } from '../screen';
import { belowTimeBar, sideButtonsX } from './hud';
import {
  drawButton,
  drawPanel,
  fitLabel,
  MIN_BUTTON,
  THEME,
  type Rect,
  type UiFrame,
} from './widgets';

export const CARD_W = 236;
const PAD = 4;
const LINE = 8;
/** Alto de los botones de elegir rasgo u oficio (como los de la barra de poderes). */
const PICK_H = 26;
/** Segundos que brilla la línea nueva de la historia. */
const NEW_LINE_SECONDS = 3;

const RELATION_LABEL: Record<RelationKind, string> = {
  family: 'Familia',
  friend: 'Amigos',
  rival: 'Rivales',
};

/** La ficha abierta: de quién es, qué se está eligiendo y lo hecho (para deshacer). */
export class PersonCard {
  picking: 'trait' | 'job' | null = null;
  readonly done: PersonCommand[] = [];
  /** Cuándo se hizo el último cambio (reloj real) y con qué botón: su línea y su botón brillan. */
  changedAt = -Infinity;
  lastId = '';

  constructor(
    readonly crowd: Crowd,
    readonly person: Person,
    readonly civId: number,
  ) {}

  /** Hace `action` (con su rasgo u oficio) si se puede; queda para deshacer. */
  run(world: World, action: ActionDef, clock: number, arg?: string): boolean {
    const t: PersonTarget = { world, crowd: this.crowd, person: this.person };
    if (!this.alive || !canDo(action, t, arg)) return false;
    const cmd = personCommand(action, t, arg);
    cmd.apply();
    this.done.push(cmd);
    this.picking = null;
    this.changedAt = clock;
    this.lastId = action.id;
    return true;
  }

  undo(clock = 0): boolean {
    const cmd = this.done.pop();
    if (!cmd) return false;
    cmd.undo();
    this.picking = null;
    this.changedAt = clock;
    this.lastId = 'undo';
    return true;
  }

  /** ¿Sigue viva? Al pasar su vida (rules/lifespan.ts) la sustituye la generación siguiente. */
  get alive(): boolean {
    return this.crowd.alive(this.person);
  }

  /** ¿Brilla todavía el botón `id` (el último que cambió algo)? */
  glowing(id: string, clock: number): boolean {
    return this.lastId === id && clock - this.changedAt < NEW_LINE_SECONDS;
  }
}

/**
 * Dónde va la ficha: pegada a la izquierda de la columna de botones de la derecha (que game.ts
 * dibuja después y la taparía), de debajo de la barra de tiempo hasta abajo.
 */
export function personCardRect(): Rect {
  const y = belowTimeBar();
  return { x: sideButtonsX() - 2 - CARD_W, y, w: CARD_W, h: VIEW_H - y - PAD };
}

/** Las opciones de lo que se elige: rasgos que se pueden dar o los oficios de su etapa. */
export function pickOptions(card: PersonCard): Array<{ id: string; label: string }> {
  if (card.picking === 'trait')
    return TRAITS.traits
      .filter((t) => t.weight > 0 && !card.person.traits.includes(t.id))
      .map((t) => ({ id: t.id, label: t.label }));
  if (card.picking === 'job')
    return card.crowd.jobs
      .filter((j) => j.id !== card.person.job.id)
      .map((j) => ({ id: j.id, label: j.label }));
  return [];
}

function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  v: number,
  color: string,
) {
  ctx.fillStyle = THEME.panelBorder;
  ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, v))), 5);
}

export function drawPersonCard(
  ctx: CanvasRenderingContext2D,
  ui: UiFrame,
  world: World,
  card: PersonCard,
  clock: number,
  onClose: () => void,
): void {
  const r = personCardRect();
  drawPanel(ctx, r);
  ui.panel(r);
  const p = card.person;
  const x = r.x + PAD;
  const w = r.w - 2 * PAD;
  const civ = findCiv(world, card.civId);
  if (civ) drawPersonPortrait(ctx, p, civ, x, r.y + PAD);
  const tx = x + 36;
  const tw = r.x + r.w - PAD - tx - MIN_BUTTON;
  let y = r.y + PAD;
  drawText(ctx, fitLabel([p.name], tw), tx, y, THEME.gold);
  const race = civ ? raceOf(civ.race).label : '';
  drawText(ctx, fitLabel([`${race} · ${p.age} años`], tw), tx, (y += LINE), THEME.text);
  const rank = p.leader ? ' · líder' : p.exLeader ? ' · exlíder' : '';
  // Si desciende de un notable, de qué linaje (hito 8), si cabe.
  const line = p.lineage ? ` · linaje de ${p.lineage.founder}` : '';
  drawText(
    ctx,
    fitLabel([p.job.label + rank + line, p.job.label + rank], tw),
    tx,
    (y += LINE),
    THEME.text,
  );
  const dead = !card.alive;
  const doing = dead ? `Murió a los ${p.age} años` : p.inside ? 'en casa' : (p.state?.label ?? '');
  drawText(ctx, fitLabel([doing], tw), tx, (y += LINE), dead ? THEME.warn : THEME.dim);
  const close = { x: r.x + r.w - MIN_BUTTON - 1, y: r.y + 1, w: MIN_BUTTON, h: MIN_BUTTON };
  drawButton(ctx, close, { icon: 'close' });
  ui.button({ ...close, id: 'person:close', onPress: onClose });

  y = r.y + PAD + 36;
  const traits = p.traits.map((id) => traitOf(id)?.label ?? id).join(', ');
  drawText(ctx, fitLabel([`Rasgos: ${traits || '-'}`], w), x, y, THEME.text);
  if (p.inspired) drawText(ctx, 'inspirada', x + w - measureText('inspirada'), y, THEME.gold);

  // Botones de las acciones, abajo: dos filas.
  const cols = 4;
  const bw = Math.floor((w - (cols - 1) * 2) / cols);
  const buttonsY = r.y + r.h - PAD - 2 * MIN_BUTTON - 2;
  const target: PersonTarget = { world, crowd: card.crowd, person: p };
  const slots: Array<{
    id: string;
    label: string;
    active?: boolean;
    disabled?: boolean;
    press: () => void;
  }> = [
    ...PERSON_ACTIONS.map((a) => ({
      id: a.id,
      // Lo que abre opciones lleva «...»; lo que aplica al tocar, no (y brilla al aplicarse).
      label: a.arg ? `${a.label}...` : a.label,
      active: (card.picking === a.arg && !!a.arg) || card.glowing(a.id, clock),
      disabled: dead || (a.arg ? false : !canDo(a, target)),
      press: () => {
        if (a.arg) card.picking = card.picking === a.arg ? null : a.arg;
        else card.run(world, a, clock);
      },
    })),
    {
      id: 'undo',
      label: 'Deshacer',
      active: card.glowing('undo', clock),
      disabled: card.done.length === 0,
      press: () => card.undo(clock),
    },
  ];
  slots.forEach((s, i) => {
    const b = {
      x: x + (i % cols) * (bw + 2),
      y: buttonsY + Math.floor(i / cols) * (MIN_BUTTON + 2),
      w: bw,
      h: MIN_BUTTON,
    };
    drawButton(ctx, b, {
      label: fitLabel([s.label], bw - 4),
      ...(s.active ? { active: true } : {}),
      ...(s.disabled ? { disabled: true } : {}),
    });
    if (!s.disabled) ui.button({ ...b, id: `person:${s.id}`, onPress: s.press });
  });

  y += LINE + 2;
  if (card.picking && !dead) {
    // Elegir rasgo u oficio: rejilla de botones en lugar de lo de debajo.
    const action = PERSON_ACTIONS.find((a) => a.arg === card.picking)!;
    drawText(
      ctx,
      card.picking === 'trait' ? 'Elige un rasgo:' : 'Elige un oficio:',
      x,
      y,
      THEME.gold,
    );
    y += LINE;
    const pc = 3;
    const pw = Math.floor((w - (pc - 1) * 2) / pc);
    pickOptions(card).forEach((o, i) => {
      const b = {
        x: x + (i % pc) * (pw + 2),
        y: y + Math.floor(i / pc) * (PICK_H + 2),
        w: pw,
        h: PICK_H,
      };
      if (b.y + b.h > buttonsY - 2) return;
      drawButton(ctx, b, { label: fitLabel([o.label], pw - 4) });
      ui.button({
        ...b,
        id: `person:pick:${o.id}`,
        onPress: () => card.run(world, action, clock, o.id),
      });
    });
    return;
  }

  // Ánimo y necesidades.
  drawText(ctx, 'ánimo', x, y, THEME.dim);
  bar(ctx, x + 40, y, w - 40, moodOf(p), THEME.gold);
  y += LINE;
  const needs = Object.keys(p.needs);
  const half = Math.floor(w / 2);
  needs.forEach((k, i) => {
    const nx = x + (i % 2) * half;
    const ny = y + Math.floor(i / 2) * LINE;
    drawText(ctx, PEOPLE.needLabels[k] ?? k, nx, ny, THEME.dim);
    bar(ctx, nx + 40, ny, half - 44, p.needs[k]!, THEME.warn);
  });
  y += Math.ceil(needs.length / 2) * LINE + 2;

  // Relaciones.
  const rel = relationsOf(card.crowd, p);
  // Familia en una fila; amigos y rivales juntos en otra (si no caben, cada uno se recorta).
  const part = (kind: RelationKind) => {
    const names = rel.filter((q) => q.kind === kind).map((q) => q.person.name);
    return names.length > 0 ? `${RELATION_LABEL[kind]}: ${names.join(', ')}` : '';
  };
  for (const line of [[part('family')], [part('friend'), part('rival')]]) {
    const text = line.filter(Boolean).join(' · ');
    if (!text) continue;
    drawText(ctx, fitLabel([text, ...line.filter(Boolean).slice(0, 1)], w), x, y, THEME.text);
    y += LINE;
  }

  // Historia: lo último que cabe, lo más nuevo abajo.
  y += 2;
  drawText(ctx, 'Historia', x, y, THEME.gold);
  y += LINE;
  const room = Math.max(0, Math.floor((buttonsY - 2 - y) / LINE));
  const lines = p.history.slice(-room);
  if (lines.length === 0) drawText(ctx, 'Aún nada que contar', x, y, THEME.dim);
  lines.forEach((h, i) => {
    const fresh = i === lines.length - 1 && clock - card.changedAt < NEW_LINE_SECONDS;
    // El año, si cabe (en años del universo: «4.500 M años»).
    const text = fitLabel([`${h.text} · año ${formatAgeShort(h.year)}`, h.text], w);
    drawText(ctx, text, x, y + i * LINE, fresh ? THEME.gold : THEME.text);
  });
}
