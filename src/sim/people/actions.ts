// Lo que el jugador cambia de una persona desde su ficha (fase 11, hito 5; anexo 2 §4): un rasgo,
// el oficio, hacerla líder, inspirarla, bendecirla o maldecirla. Cada acción es una entrada de
// PERSON_ACTIONS y se ejecuta como un comando con apply/undo: al aplicar se guarda cómo estaba todo
// lo que puede tocar (la gente del pueblo y sus notables) y deshacer lo deja igual. Quien recibe
// una acción pasa a ser notable (se guarda en world.notables) y su historia lo cuenta.
// Inspirar adelanta (más ganas de trabajar), nunca regala una etapa.
import { traitOf, withTrait } from '../../rules/traits';
import type { World } from '../state';
import type { Crowd, Person } from './crowd';
import { addHistory, copyNotable, findNotable, type Notable } from './notables';

export interface PersonTarget {
  world: World;
  crowd: Crowd;
  person: Person;
}

export interface ActionDef {
  id: string;
  label: string;
  /** Qué elige el jugador antes (un rasgo o un oficio); sin `arg`, se aplica directamente. */
  arg?: 'trait' | 'job';
  /** ¿Se puede ahora? (ya es líder, ya tiene ese rasgo...). */
  can?(t: PersonTarget, arg?: string): boolean;
  /** Hace el cambio y devuelve la línea de su historia. */
  run(t: PersonTarget, arg?: string): string;
}

/** Multiplica las necesidades (y se queda entre 0 y 1). */
function scaleNeeds(p: Person, by: number | undefined): void {
  if (by === undefined) return;
  for (const k in p.needs) p.needs[k] = Math.max(0, Math.min(1, p.needs[k]! * by));
}

function moodAction(id: 'bless' | 'curse', label: string, text: string): ActionDef {
  return {
    id,
    label,
    run({ crowd, person }) {
      const a = crowd.rules.actions[id];
      person.mood += a.mood;
      scaleNeeds(person, a.needs);
      return text;
    },
  };
}

export const PERSON_ACTIONS: ActionDef[] = [
  {
    id: 'trait',
    label: 'Rasgo',
    arg: 'trait',
    can: ({ person }, arg) => !!arg && !!traitOf(arg) && !person.traits.includes(arg),
    run({ person }, arg) {
      person.traits = withTrait(person.traits, arg!);
      return `Un dios le dio el rasgo ${traitOf(arg!)!.label}`;
    },
  },
  {
    id: 'job',
    label: 'Oficio',
    arg: 'job',
    can: ({ crowd, person }, arg) => arg !== person.job.id && crowd.jobs.some((j) => j.id === arg),
    run({ crowd, person }, arg) {
      person.job = crowd.jobs.find((j) => j.id === arg)!;
      return `Pasó a ser ${person.job.label}`;
    },
  },
  {
    id: 'leader',
    label: 'Líder',
    can: ({ person }) => !person.leader,
    run({ world, crowd, person }) {
      // Un pueblo tiene una líder: la de antes (viva, a la vista o no) pierde el mando y lo que le
      // daba, queda como exlíder y su historia lo cuenta. Las que murieron siendo líderes no se tocan.
      const { mood } = crowd.rules.actions.leader;
      const lost = {
        year: crowd.year,
        text: `Perdió el mando: un dios se lo dio a ${person.name}`,
      };
      const depose = (o: {
        leader: boolean;
        exLeader: boolean;
        mood: number;
        history: Person['history'];
      }) => {
        o.leader = false;
        o.exLeader = true;
        o.mood -= mood;
        addHistory(o.history, { ...lost }, crowd.rules.historyMax);
      };
      for (const o of crowd.people) if (o !== person && o.leader) depose(o);
      for (const n of world.notables) {
        if (n.planetId !== crowd.planetId || n.tile !== crowd.tile || !n.leader) continue;
        if (n.died !== undefined || n.gen !== crowd.genOf(n.index)) continue;
        const shown = crowd.people[n.index];
        if (shown?.gen === n.gen && shown.heir === (n.heir ?? 0)) continue; // a la vista: ya está hecho
        depose(n);
      }
      person.leader = true;
      person.exLeader = false;
      person.mood += mood;
      return 'Un dios le dio el mando del pueblo';
    },
  },
  {
    id: 'inspire',
    label: 'Inspirar',
    can: ({ person }) => !person.inspired,
    run({ crowd, person }) {
      person.inspired = true;
      person.mood += crowd.rules.actions.inspire.mood;
      return 'Recibió la inspiración de un dios';
    },
  },
  moodAction('bless', 'Bendecir', 'Recibió la bendición de un dios'),
  moodAction('curse', 'Maldecir', 'Recibió la maldición de un dios'),
];

export function actionOf(id: string): ActionDef | undefined {
  return PERSON_ACTIONS.find((a) => a.id === id);
}

/** Un cambio hecho que se puede deshacer. */
export interface PersonCommand {
  action: ActionDef;
  apply(): void;
  undo(): void;
}

/** Lo que se puede cambiar de una persona, copiado. */
function snapshotPerson(p: Person) {
  return {
    p,
    traits: [...p.traits],
    job: p.job,
    leader: p.leader,
    exLeader: p.exLeader,
    mood: p.mood,
    inspired: p.inspired,
    needs: { ...p.needs },
    history: p.history.map((h) => ({ ...h })),
    notable: p.notable,
  };
}

/** Lo de una persona en su notable (lo crea si no lo era). */
export function keepNotable(world: World, crowd: Crowd, p: Person): Notable {
  let n = findNotable(world.notables, crowd.planetId, crowd.tile, p.index, p.gen, p.heir);
  if (!n) {
    n = {
      planetId: crowd.planetId,
      tile: crowd.tile,
      index: p.index,
      gen: p.gen,
      ...(p.heir > 0 ? { heir: p.heir } : {}),
      // Su reloj y su civilización: para saber cuándo muere y a quién empuja su linaje (hito 8).
      life: { ...crowd.slot(p.index) },
      ...(crowd.civId !== undefined ? { civId: crowd.civId } : {}),
      name: p.name,
      traits: [],
      job: '',
      leader: false,
      exLeader: false,
      mood: 0,
      inspired: false,
      history: [],
    };
    world.notables.push(n);
  }
  n.traits = [...p.traits];
  n.job = p.job.id;
  n.leader = p.leader;
  n.exLeader = p.exLeader;
  n.mood = p.mood;
  n.inspired = p.inspired;
  n.history = p.history.map((h) => ({ ...h }));
  p.notable = true;
  return n;
}

/**
 * El comando de una acción sobre una persona. `apply` guarda cómo estaba todo, hace el cambio,
 * lo apunta en su historia y la guarda como notable; `undo` lo deja todo como estaba.
 */
export function personCommand(action: ActionDef, t: PersonTarget, arg?: string): PersonCommand {
  let before: { people: ReturnType<typeof snapshotPerson>[]; notables: Notable[] } | null = null;
  return {
    action,
    apply() {
      const { world, crowd, person } = t;
      before = {
        people: crowd.people.map(snapshotPerson),
        notables: world.notables.map(copyNotable),
      };
      const text = action.run(t, arg);
      // El año de la multitud: world.year va a saltos de stepYears.
      addHistory(person.history, { year: crowd.year, text }, crowd.rules.historyMax);
      // Las demás que eran notables (la líder de antes) guardan su cambio.
      for (const o of crowd.people)
        if (
          o !== person &&
          findNotable(world.notables, crowd.planetId, crowd.tile, o.index, o.gen, o.heir)
        )
          keepNotable(world, crowd, o);
      keepNotable(world, crowd, person);
    },
    undo() {
      if (!before) return;
      for (const s of before.people) {
        s.p.traits = s.traits;
        s.p.job = s.job;
        s.p.leader = s.leader;
        s.p.exLeader = s.exLeader;
        s.p.mood = s.mood;
        s.p.inspired = s.inspired;
        s.p.needs = s.needs;
        s.p.history = s.history;
        s.p.notable = s.notable;
      }
      t.world.notables = before.notables;
      before = null;
    },
  };
}

/** ¿Se puede hacer `action` a esta persona (con ese rasgo u oficio)? */
export function canDo(action: ActionDef, t: PersonTarget, arg?: string): boolean {
  if (action.arg && !arg) return false;
  return action.can ? action.can(t, arg) : true;
}
