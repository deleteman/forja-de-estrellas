// Lo que asusta a los animales (fase 11, anexo 2 §7): leen el mismo diario de reacciones que la
// gente (sim/people/reactionFeed.ts) y, si la reacción está en data/fauna.json `reactions` y les
// llega (su planeta, y el sitio del evento a `reachTiles` o menos), se asustan: huyen lejos del
// sitio (volcán, meteorito) o se agazapan (fogonazo). Un susto nuevo es una entrada en esa tabla.
import { FAUNA, type FaunaData } from '../../rules/fauna';
import type { ReactionFeed } from '../people/reactionFeed';
import type { Wildlife } from './wildlife';

/** Reparte a los animales de un planeta los sustos llegados desde la última vez. */
export function deliverScares(feed: ReactionFeed, wild: Wildlife, data: FaunaData = FAUNA): void {
  // Los animales que aparecen ahora no reviven lo de antes.
  if (wild.reactionSeq < 0) wild.reactionSeq = feed.last;
  for (const e of feed.after(wild.reactionSeq)) {
    const how = data.reactions[e.r.id];
    if (!how) continue;
    if (e.reach.planets && !e.reach.planets.includes(wild.planetId)) continue;
    wild.scareTile(how.state, e.at + how.seconds, e.reach.tile, e.r.reachTiles);
  }
  wild.reactionSeq = feed.last;
}
