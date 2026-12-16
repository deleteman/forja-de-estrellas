// El suscriptor del diario para la gente de los pueblos (fase 11, hito 6; anexo 2 §6): apunta cada
// evento que es una reacción de data/reactions.json con a quién llega y cuándo llegó (reloj de la
// vista), y la reparte a cada pueblo a la vista la primera vez que se mueve después
// (`deliver`, desde render/surface/people.ts). Un pueblo que aparece después no la revive. La
// noche no es un evento: llega al caer en el pueblo; lo que dura (el calor) llega al amanecer
// mientras su planeta lo cumpla. También dice qué se ve en el cielo (aurora). Los animales leen
// lo mismo (`after`, sim/fauna/scares.ts).
// La simulación no sabe de él: se suscribe al EventBus como los logros o el sonido.
import type { Rules } from '../../rules/config';
import type { SimEvent } from '../events';
import { findPlanet } from '../planets';
import type { World } from '../state';
import type { Crowd } from './crowd';
import {
  applyReaction,
  reachesCrowd,
  reachOf,
  meets,
  reactionFor,
  reactionOfScope,
  REACTIONS,
  type ReactionDef,
  type ReactionReach,
  type ReactionsData,
  type SkyDef,
} from './reactions';

export interface FeedEntry {
  seq: number;
  r: ReactionDef;
  reach: ReactionReach;
  /** Cuándo llegó (segundos del reloj de la vista). */
  at: number;
}

/** Cuántas reacciones recientes se recuerdan como mucho. */
const KEEP = 32;

export class ReactionFeed {
  private entries: FeedEntry[] = [];
  private seq = 0;
  /** Reloj de la vista (lo pone la vista en cada fotograma). */
  now = 0;
  world: World | null = null;
  rules: Rules | null = null;

  constructor(private readonly data: ReactionsData = REACTIONS) {}

  /** Lo llama el EventBus con cada evento. */
  onEvent(e: SimEvent): void {
    const r = reactionFor(e, this.data);
    if (!r || !this.world) return;
    this.entries.push({ seq: ++this.seq, r, reach: reachOf(r, e, this.world), at: this.now });
    if (this.entries.length > KEEP) this.entries.splice(0, this.entries.length - KEEP);
  }

  /** El número de la última reacción apuntada. */
  get last(): number {
    return this.seq;
  }

  /** Lo apuntado después del número `seq`. */
  after(seq: number): readonly FeedEntry[] {
    return this.entries.filter((e) => e.seq > seq);
  }

  /**
   * Reparte a un pueblo lo que llegó desde la última vez, la noche si acaba de caer y, al amanecer,
   * lo que dura en su planeta. `rows` (filas del mapa) dice hacia qué polo se va quien migra.
   */
  deliver(crowd: Crowd, cols: number, t: number, night: boolean, rows = 0): void {
    const { world, rules } = this;
    if (!world || !rules) return;
    const ctx = { world, rules, data: this.data };
    if (crowd.reactionSeq < 0) crowd.reactionSeq = this.seq;
    for (const e of this.after(crowd.reactionSeq)) {
      if (reachesCrowd(e.r, e.reach, crowd, cols))
        applyReaction(ctx, crowd, e.r, t, e.at, { from: e.reach.tile, cols, rows });
    }
    crowd.reactionSeq = this.seq;
    if (crowd.wasNight === false && night) {
      const r = reactionOfScope('night', this.data);
      if (r) applyReaction(ctx, crowd, r, t);
    }
    if (crowd.wasNight === true && !night) {
      const planet = findPlanet(world, crowd.planetId) as unknown as
        Record<string, unknown> | undefined;
      for (const r of this.data.reactions) {
        if (r.scope !== 'dawn' || !planet || !meets(planet, r.planetWhen)) continue;
        applyReaction(ctx, crowd, r, t, t, { from: null, cols, rows });
      }
    }
    crowd.wasNight = night;
  }

  /**
   * Lo que se ve en el cielo de un planeta en `t`: la aurora de un fogonazo, desde que llega el
   * golpe y durante `sky.seconds`, con su fuerza (0..1: entra y se va suave).
   */
  skyAt(planetId: number, t: number): { sky: SkyDef; strength: number; since: number } | null {
    let best: { sky: SkyDef; strength: number; since: number } | null = null;
    for (const e of this.entries) {
      const sky = e.r.sky;
      if (!sky || !e.reach.planets?.includes(planetId)) continue;
      const since = t - (e.at + (e.r.hit?.seconds ?? 0));
      if (since < 0 || since >= sky.seconds) continue;
      const fade = Math.min(1, since / sky.fadeIn, (sky.seconds - since) / sky.fadeOut);
      if (!best || fade > best.strength) best = { sky, strength: fade, since };
    }
    return best;
  }
}
