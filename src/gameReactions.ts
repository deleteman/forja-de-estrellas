// Sonido, vibración y avisos que dependen de los eventos de la simulación (aparte de game.ts para
// que no crezca). Se suscribe al bus como cualquier otro observador.
import type { Rules } from './rules/config';
import { findCiv } from './sim/civ';
import type { SimEvent } from './sim/events';
import type { World } from './sim/state';
import { drawPortrait } from './render/portrait/portrait';
import type { PeriodicTableScreen } from './render/screens/periodicTable';
import { vibrate, type Sound } from './render/sound';
import { chaosNotice } from './render/ui/chaosNotices';
import { climateNotice } from './render/ui/climateText';
import { mergeNotice } from './render/ui/mergeText';
import type { DiscoveryBanner } from './render/ui/discoveries';
import {
  COLONY_NOTICE_SECONDS,
  birthNotice,
  colonyNotice,
  exodusNotice,
  nuclearNotice,
  secessionNotice,
} from './render/ui/lifeNotices';
import type { Notices } from './render/ui/notices';
import { terraformNotice } from './render/ui/terraformText';

export interface ReactionHost {
  world: World;
  rules: Rules;
  sound: Sound;
  notices: Notices;
  banner: DiscoveryBanner;
  table: PeriodicTableScreen;
  clock(): number;
}

export function reactToEvent(h: ReactionHost, e: SimEvent): void {
  switch (e.type) {
    case 'element_discovered':
      h.banner.add(Number(e.z));
      h.table.markFresh(Number(e.z), h.clock());
      break;
    case 'star_born':
      h.sound.play('ignite');
      break;
    case 'supernova':
    case 'supernova_ia':
      h.sound.play('supernova');
      vibrate([80, 40, 160]);
      break;
    case 'kilonova':
      h.sound.play('kilonova');
      vibrate([60, 30, 60, 30, 200]);
      break;
    case 'black_hole_merge':
      vibrate(400);
      break;
    case 'civ_born': {
      // Aviso con el retrato de la nueva civilización.
      const text = birthNotice(h.world, h.rules, e);
      const civ = findCiv(h.world, Number(e.id));
      if (text && civ) {
        h.notices.say(text, COLONY_NOTICE_SECONDS, (c, x, y) => drawPortrait(c, civ, x, y));
      }
      break;
    }
    case 'civ_claimed': {
      // Aviso general, en cualquier pantalla.
      const text = colonyNotice(h.world, e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'nuclear_war':
    case 'nuclear_survived': {
      const text = nuclearNotice(e, h.rules);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'civ_seceded': {
      const text = secessionNotice(e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'climate_changed': {
      // A +2 °C con civilización: el dios aún puede hacer algo (anexo 1 § 3).
      const text = climateNotice(e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'merge': {
      const text = mergeNotice(e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'chaos_event': {
      const text = chaosNotice(e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'terraform_started':
    case 'terraform_done':
    case 'terraform_helped':
    case 'terraform_failed': {
      const text = terraformNotice(e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
    case 'planet_steered':
    case 'civ_exodus': {
      const text = exodusNotice(e);
      if (text) h.notices.say(text, COLONY_NOTICE_SECONDS);
      break;
    }
  }
}
