// Lo que cuenta la ficha de una persona (fase 11, hito 5; anexo 2 §4): ánimo y relaciones. Puro
// sobre la multitud: la familia es quien comparte su casa; amigos y rivales salen de su semilla,
// así que son siempre los mismos. Algunos rasgos dan amigos o rivales de más (traits.json).
import { hashSeed } from '../../rules/names';
import { extraRelations } from '../../rules/traits';
import type { Crowd, Person } from './crowd';

/** El ánimo de 0 a 1: lo que le faltan sus necesidades, más lo que le sumaron. */
export function moodOf(p: Pick<Person, 'needs' | 'mood'>): number {
  const values = Object.values(p.needs);
  const want = values.length > 0 ? values.reduce((a, v) => a + v, 0) / values.length : 0;
  return Math.max(0, Math.min(1, 1 - want + p.mood));
}

export type RelationKind = 'family' | 'friend' | 'rival';

export interface Relation {
  kind: RelationKind;
  person: Person;
}

/** Familia (su casa), amigos y rivales de `p` entre la gente del pueblo. */
export function relationsOf(crowd: Crowd, p: Person): Relation[] {
  const { family, friends, rivals } = crowd.rules.relations;
  const out: Relation[] = [];
  const taken = new Set<number>([p.index]);
  if (p.home >= 0) {
    for (const o of crowd.people) {
      if (out.length >= family) break;
      if (o.index !== p.index && o.home === p.home) {
        out.push({ kind: 'family', person: o });
        taken.add(o.index);
      }
    }
  }
  const pickOthers = (kind: RelationKind, n: number, salt: number) => {
    const pool = crowd.people.filter((o) => !taken.has(o.index));
    for (let k = 0; k < n && pool.length > 0; k++) {
      const at = hashSeed(p.seed, salt, k) % pool.length;
      const o = pool.splice(at, 1)[0]!;
      taken.add(o.index);
      out.push({ kind, person: o });
    }
  };
  pickOthers('friend', friends + extraRelations(p.traits, 'friends'), 0xf41e);
  pickOthers('rival', rivals + extraRelations(p.traits, 'rivals'), 0x417a);
  return out;
}
