// Giro de cada planeta en la vista de sistema, sin saltos. El ángulo «puro» es velocidad × reloj,
// así que si la velocidad cambia (el planeta migra, Órbita lo mueve, la estrella pierde masa) todo
// el giro acumulado se recalcula y el planeta salta media órbita. Aquí se recuerda la velocidad de
// cada uno y, al cambiar, se ajusta un desfase para que siga desde donde estaba.
// Es estado de la vista (no se guarda): sale del reloj de las órbitas, que tampoco se guarda.

interface Phase {
  speed: number;
  /** Vueltas que hay que sumar para que el ángulo siga donde estaba (solo importa la parte < 1). */
  offset: number;
}

export class OrbitPhases {
  private readonly seen = new Map<number, Phase>();

  /** Vueltas dadas por el planeta `id` a `speed` vueltas por segundo en el instante `clock`. */
  turns(id: number, speed: number, clock: number): number {
    const e = this.seen.get(id);
    if (!e) {
      this.seen.set(id, { speed, offset: 0 });
      return clock * speed;
    }
    if (e.speed !== speed) {
      e.offset = (e.offset + clock * (e.speed - speed)) % 1;
      e.speed = speed;
    }
    return e.offset + clock * speed;
  }

  /** Olvida los planetas que ya no están (para que el mapa no crezca sin fin). */
  keep(ids: Iterable<number>): void {
    const alive = new Set(ids);
    for (const id of this.seen.keys()) if (!alive.has(id)) this.seen.delete(id);
  }
}
