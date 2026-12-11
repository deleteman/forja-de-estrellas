// Textos de la terraformación (anexo 1 § 4): la línea de la ficha («Terraformando: paso 2 de 4,
// Agua, 40 %»), la historia del planeta y los avisos generales. Funciones puras.
import type { Rules } from '../../rules/config';
import { elementByZ } from '../../rules/elements';
import { findCiv } from '../../sim/civ';
import type { SimEvent } from '../../sim/events';
import type { Planet, PlanetHistory } from '../../sim/planets';
import type { World } from '../../sim/state';
import { projectOn, terraformProgress } from '../../sim/terraform';
import { planetLook } from '../planetLook';

const CAUSES: Record<string, string> = {
  star_phase: 'su estrella ha cambiado',
  climate: 'el clima se ha disparado',
  lost: 'ha perdido el sistema',
  abandoned: 'su civilización ya no existe',
  curse: 'el dios la ha maldecido',
  swallowed: 'el mundo ha caído a un agujero negro',
  pushed: 'el mundo ha salido despedido del sistema',
  impact: 'un choque ha arrasado la colonia',
};

/** Lo que hizo un poder del dios a la obra (historia y aviso). */
const HELPS: Record<string, string> = {
  halved: 'el dios la bendice: el paso en curso irá el doble de rápido',
  temperature: 'el dios lo templa de golpe: la temperatura ya está',
  water: 'un cometa del dios adelanta el agua un nivel',
  element: 'un asteroide del dios trae lo que le faltaba al suelo',
  air: 'los microbios del dios le dan aire de golpe',
};

function helpText(effect: unknown): string {
  return HELPS[String(effect)] ?? 'el dios ayuda a la obra';
}

function causeText(cause: unknown): string {
  return CAUSES[String(cause)] ?? 'se ha abandonado';
}

/** La línea de la ficha: la obra en curso o la bandera de quien la terminó. */
export function terraformNote(world: World, rules: Rules, p: Planet): string | null {
  const t = projectOn(world, p.id);
  if (!t) {
    if (p.terraformedBy === undefined) return null;
    const who = findCiv(world, p.terraformedBy)?.name;
    return who ? `Terraformado por ${who}` : 'Terraformado';
  }
  const g = terraformProgress(world, rules, t);
  if (!g) return null;
  const head = `Terraformando: paso ${g.index} de ${g.of}`;
  if (g.paused) return `${head}, parada: su civilización bajó de etapa`;
  if (g.stuck !== null) {
    const name = elementByZ(g.stuck)?.name ?? `el elemento ${g.stuck}`;
    return `${head}, atascada: no hay ${name.toLowerCase()} en el sistema`;
  }
  return `${head} (${g.label}), ${Math.floor(g.share * 100)} %`;
}

/** Una entrada `terraform` de la historia en palabras. */
export function terraformHistoryText(h: PlanetHistory): string {
  const who = h.who || 'una civilización';
  switch (h.from) {
    case 'started':
      return `${who} empieza a terraformarlo (${String(h.value)} pasos)`;
    case 'step':
      return `${who} termina la obra: ${String(h.value).toLowerCase()}`;
    case 'done':
      return `${who} acaba de terraformarlo: ${planetLook(String(h.value)).label.toLowerCase()}`;
    case 'failed':
      return `se abandona la terraformación: ${causeText(h.cause)}`;
    case 'paused':
      return `${who} baja de etapa: la terraformación se para`;
    case 'resumed':
      return `${who} retoma la terraformación`;
    case 'taken':
      return `${who} se queda con la terraformación`;
    case 'setback':
      return 'una supernova deshace lo avanzado de la terraformación';
    case 'helped':
      return `terraformación de ${who}: ${helpText(h.value)}`;
    default:
      return 'terraformación';
  }
}

/** Avisos generales: empieza, termina, el dios la ayuda o se abandona una obra. */
export function terraformNotice(e: SimEvent): string | null {
  const what = `${e.moon ? 'la luna' : 'el planeta'} ${String(e.planet)}`;
  if (e.type === 'terraform_started') return `${String(e.civ)} empieza a terraformar ${what}`;
  if (e.type === 'terraform_done') return `${String(e.civ)} ha terraformado ${what}`;
  if (e.type === 'terraform_helped') {
    const text = helpText(e.effect);
    return `Terraformación de ${what}: ${text}`;
  }
  if (e.type === 'terraform_failed') {
    return `Se abandona la terraformación de ${what}: ${causeText(e.cause)}`;
  }
  return null;
}
