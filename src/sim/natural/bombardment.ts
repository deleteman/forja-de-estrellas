// Bombardeo temprano: los primeros `bombardment.my` millones de años de un planeta rocoso (más
// `beltExtraMy` si su sistema tiene cinturón) le caen impactos sin parar: el clima baja
// `deltaC` mientras dure y la vida no puede empezar (el contador de estabilidad de sim/life.ts no
// arranca, con `inBombardment`). Eventos `bombardment_started` y `bombardment_ended`. El final se
// deriva del año en que nació el planeta; solo se guarda si ya se avisó (`planet.bombardment`).
import { addOffset } from '../../rules/climate';
import { DISASTERS } from '../../rules/naturalDisasters';
import { planetName, rememberPlanet } from '../planets';
import { emit } from '../state';
import { bombardmentEndOf } from './common';
import type { NaturalDisaster } from './types';

export const bombardment: NaturalDisaster = {
  id: 'bombardment',
  update({ world, p, host }) {
    if (p.cls === 'giant' || p.bombardment === 'done') return;
    const end = bombardmentEndOf(world, p);
    const at = { id: p.id, hostId: p.hostId, planet: planetName(p), x: host.x, y: host.y };
    if (world.year < end) {
      // El cinturón puede llegar después: el desvío del clima se renueva hasta el final de ahora.
      p.climateOffsets = addOffset(
        p.climateOffsets ?? [],
        'bombardment',
        DISASTERS.bombardment.deltaC,
        end,
      );
      if (p.bombardment === 'on') return;
      p.bombardment = 'on';
      const leftMy = Math.ceil((end - world.year) / 1e6);
      rememberPlanet(p, { year: world.year, kind: 'bombardment', from: 'up', value: leftMy });
      emit(world, { type: 'bombardment_started', ...at, leftMy });
      return;
    }
    if (p.bombardment !== 'on') return;
    p.bombardment = 'done';
    rememberPlanet(p, { year: world.year, kind: 'bombardment', from: 'down' });
    emit(world, { type: 'bombardment_ended', ...at });
  },
};
