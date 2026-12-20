// Lo que hacen los pinceles de la vista de superficie (terreno, vida, desastres y el supervolcán
// del pincel Volcán) y lo que se le dice al jugador después. Separado de game.ts para que no pase
// de 1.000 líneas; game.ts solo lo conecta con la vista.
import type { Rules } from './rules/config';
import { planetLook } from './render/planetLook';
import type { SurfaceActions } from './render/screens/surfaceView';
import { placeLifeText, strikeText } from './render/ui/lifeNotices';
import { godEruption } from './sim/natural/supervolcano';
import { placeLife } from './sim/placeLife';
import { planetSurface } from './sim/surface';
import { strikeSurface } from './sim/surfaceDisasters';
import { paintSurface } from './sim/surfaceEdit';
import { findBody, type World } from './sim/world';

type Edits = Required<
  Pick<SurfaceActions, 'paint' | 'placeLife' | 'strike' | 'supervolcano' | 'eclipseSeen' | 'extra'>
>;

/** Lo que se apunta fuera de la simulación (logros de lo que ve el jugador). */
type ExtraEvent = (type: string, data: Record<string, unknown>) => void;

/**
 * Los pinceles de la superficie sobre `world`, con `say` para el aviso de lo que pasó, y el eclipse
 * del gigante visto desde su luna (`eclipse_seen` por `event`) y lo demás que solo sabe la vista
 * (`extra`: `person_opened`, `tame_seen`).
 */
export function surfaceEdits(
  world: World,
  rules: Rules,
  say: (text: string) => void,
  event: ExtraEvent = () => {},
): Edits {
  return {
    paint(planet, tool, tiles) {
      const result = paintSurface(world, rules, planet, tool, tiles);
      if (result.flooded) say('¡Sin tierra! La civilización se ahoga');
      else if (result.typeChanged) say(`Ahora es ${planetLook(planet.type).label}`);
    },
    placeLife(planet, kind, tile, opts) {
      const host = findBody(world, planet.hostId);
      if (!host) return;
      const map = planetSurface(world, rules, planet, host);
      say(placeLifeText(kind, placeLife(world, rules, planet, map, kind, tile, opts)));
    },
    strike(planet, kind, tile) {
      say(strikeText(kind, strikeSurface(world, rules, planet, kind, tile)));
    },
    supervolcano(planet, tile) {
      const host = findBody(world, planet.hostId);
      if (host && godEruption(world, rules, planet, host, tile)) say('¡Estalla un supervolcán!');
    },
    eclipseSeen(planet) {
      say('Eclipse: el gigante tapa el sol');
      event('eclipse_seen', {
        id: planet.id,
        planetType: planet.type,
        hasLife: planet.life !== null,
      });
    },
    // Lo que solo sabe la vista (abrir la ficha de alguien, tocar un animal domesticado).
    extra(type, data = {}) {
      event(type, data);
    },
  };
}
