// Escenarios y códigos (FE2-, y FE1- de antes): ida y vuelta, lectura tolerante y tamaño razonable.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rules } from '../src/rules/config';
import { copyLaws, withLaws } from '../src/rules/laws';
import { addGasAt, cellKey, densityAt, forEachInCircle, totalGas } from '../src/sim/gas';
import { addStar, createWorld } from '../src/sim/world';
import {
  CODE_PREFIX,
  OLD_PREFIX,
  decodeScenario,
  encodeOldScenario,
  encodeScenario,
  fromBase64Url,
  toBase64Url,
} from '../src/share/code';
import { BASE44 } from '../src/share/packed';
import {
  GAS_BLOCK,
  MAX_BODIES,
  scenarioFromWorld,
  worldFromScenario,
  type Scenario,
} from '../src/share/scenario';
import { openCode, shareWorld } from '../src/share/menuActions';

function sampleWorld(laws = copyLaws(rules.laws)) {
  const world = createWorld(withLaws(rules, laws), 5);
  const r = withLaws(rules, world.laws, world.gas);
  forEachInCircle(world.gas, 30, 20, 6, (i) => addGasAt(world.gas, i, 1.2, rules.gas.primordial));
  const sun = addStar(world, { mass: 1, x: 12.345, y: 8.5, vx: 0.01, name: 'Sol' }, r);
  sun.age = 1.5e9;
  sun.composition = sun.composition.map((_, g) => (g === 0 ? 70 : g === 1 ? 28 : g === 3 ? 2 : 0));
  addStar(world, { mass: 1.4, x: 50, y: 40, phase: 'neutron_star' }, r);
  world.discovered[6] = { year: 1e9, factory: 'planetary_nebula', names: ['X'] };
  return world;
}

const meta = { name: 'Prueba', description: 'Una nebulosa y dos estrellas' };

describe('escenario ↔ mundo', () => {
  it('un estado codificado y decodificado es idéntico, salvo el gas, que vuelve casi igual', async () => {
    const s = scenarioFromWorld(sampleWorld(), rules.laws, meta);
    const res = await decodeScenario(await encodeScenario(s), rules);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { gas, ...rest } = res.scenario;
    const { gas: before, ...restBefore } = s;
    expect(rest).toEqual(restBefore);
    expect(Object.keys(gas)).toEqual(Object.keys(before));
    for (const [k, values] of Object.entries(before)) {
      values.forEach((v, i) => {
        // El gas va en un byte por bloque, en escala logarítmica: cada paso, un ~4,5 %.
        expect(Math.abs(gas[k]![i]! - v), `${k}[${i}]`).toBeLessThanOrEqual(Math.max(1, v * 0.03));
      });
    }
  });

  it('un código FE1- (de antes) se sigue abriendo idéntico', async () => {
    const s = scenarioFromWorld(sampleWorld(), rules.laws, meta);
    const res = await decodeScenario(await encodeOldScenario(s), rules);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.scenario).toEqual(s);
  });

  it('el mundo que sale lleva los mismos cuerpos, elementos y casi el mismo gas', () => {
    const world = sampleWorld();
    const back = worldFromScenario(scenarioFromWorld(world, rules.laws, meta), rules, 9);
    expect(back.bodies).toHaveLength(2);
    const [sun, ns] = back.bodies;
    expect(sun).toMatchObject({
      mass: 1,
      x: 12.35,
      y: 8.5,
      vx: 0.01,
      name: 'Sol',
      phase: 'main_sequence',
    });
    expect(sun!.age).toBe(1.5e9);
    expect(sun!.composition[3]! / sun!.composition[0]!).toBeCloseTo(2 / 70, 3);
    expect(ns!.phase).toBe('neutron_star');
    expect(back.discovered[6]).toBeDefined();
    expect(totalGas(back.gas)).toBeCloseTo(totalGas(world.gas), 1);
  });

  it('el gas se guarda por bloques: cada bloque guarda la media de sus celdas', () => {
    const world = createWorld(rules, 1);
    addGasAt(world.gas, cellKey(0, 0), 4, rules.gas.primordial); // celda (0, 0) del primer bloque
    const s = scenarioFromWorld(world, rules.laws, meta);
    const back = worldFromScenario(s, rules, 1);
    const per = 4 / (GAS_BLOCK * GAS_BLOCK);
    expect(densityAt(back.gas, cellKey(0, 0))).toBeCloseTo(per, 4);
    expect(densityAt(back.gas, cellKey(GAS_BLOCK - 1, 0))).toBeCloseTo(per, 4);
    expect(densityAt(back.gas, cellKey(GAS_BLOCK, 0))).toBe(0);
  });

  it('solo viajan las leyes cambiadas, y el tamaño del mapa', () => {
    const laws = { ...copyLaws(rules.laws), gravity: 1.5, chaos: true, mapSize: 1 };
    const s = scenarioFromWorld(sampleWorld(laws), rules.laws, meta);
    expect(s.laws).toEqual({ gravity: 1.5, chaos: true, mapSize: 1 });
    const back = worldFromScenario(s, rules, 1);
    expect(back.laws.gravity).toBe(1.5);
    expect([back.gas.cols, back.gas.rows]).toEqual([128, 96]);
  });

  it('las fases de unos segundos (nebulosa, destello) no se escriben', () => {
    const world = sampleWorld();
    world.bodies[0]!.phase = 'nebula';
    expect(scenarioFromWorld(world, rules.laws, meta).bodies).toHaveLength(1);
  });
});

describe('códigos FE2-', () => {
  it('empiezan por FE2- y solo llevan caracteres del modo alfanumérico del QR (sin espacio)', async () => {
    const code = await encodeScenario(scenarioFromWorld(sampleWorld(), rules.laws, meta));
    expect(code.startsWith(CODE_PREFIX)).toBe(true);
    for (const ch of code.slice(CODE_PREFIX.length)) expect(BASE44).toContain(ch);
    expect(BASE44).not.toContain(' ');
  });

  it('los de antes empiezan por FE1- y llevan base64url', async () => {
    const code = await encodeOldScenario(scenarioFromWorld(sampleWorld(), rules.laws, meta));
    expect(code.startsWith(OLD_PREFIX)).toBe(true);
    expect(code.slice(OLD_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('un escenario sencillo cabe en un mensaje', async () => {
    const code = await encodeScenario(scenarioFromWorld(sampleWorld(), rules.laws, meta));
    expect(code.length).toBeLessThan(600);
  });

  it('aguanta espacios y saltos de línea alrededor (como llega por WhatsApp)', async () => {
    const code = await encodeScenario(scenarioFromWorld(sampleWorld(), rules.laws, meta));
    const res = await decodeScenario(`  ${code.slice(0, 20)}\n${code.slice(20)}  `, rules);
    expect(res.ok).toBe(true);
  });

  it('se encuentra dentro del mensaje entero de WhatsApp', async () => {
    const code = await encodeScenario(scenarioFromWorld(sampleWorld(), rules.laws, meta));
    const res = await decodeScenario(`Prueba · Forja de Estrellas\n${code}`, rules);
    expect(res.ok).toBe(true);
  });

  it('base64url ida y vuelta', () => {
    const bytes = new Uint8Array([0, 255, 62, 63, 1, 2, 3]);
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
  });
});

describe('códigos rotos: un mensaje, nunca una excepción', () => {
  const valid = () => scenarioFromWorld(sampleWorld(), rules.laws, meta);
  // Contenidos rotos a propósito: van en FE1-, que guarda el JSON tal cual (FE2- reempaqueta el gas).
  const encodeRaw = async (obj: unknown) => encodeOldScenario(obj as Scenario);

  it.each([
    ['', /no parece/],
    ['hola', /no parece/],
    ['FE9-abc', /más nueva/],
    ['FE2-abc', /roto|incompleto/],
    ['FE2-', /roto|incompleto/],
    ['FE2-AAAAAA', /roto|incompleto/],
    ['FE1-', /roto|incompleto/],
    ['FE1-!!!!', /roto|incompleto/],
    ['FE1-AAAAAAAAAAAA', /roto|incompleto/],
  ])('«%s»', async (code, reason) => {
    const res = await decodeScenario(code, rules);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(reason);
  });

  it('un código cortado a la mitad', async () => {
    const code = await encodeScenario(valid());
    const res = await decodeScenario(code.slice(0, Math.floor(code.length / 2)), rules);
    expect(res.ok).toBe(false);
  });

  it.each([['...'], ['…']])(
    'un código FE1- recortado con «%s» en medio dice que llegó cortado',
    async (dots) => {
      const code = await encodeOldScenario(valid());
      const cut = `${code.slice(0, 40)}${dots}${code.slice(-40)}`;
      const res = await decodeScenario(cut, rules);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.reason).toMatch(/cortado/);
    },
  );

  it('un código FE2- recortado con «…» dice que llegó cortado', async () => {
    const code = await encodeScenario(valid());
    const res = await decodeScenario(`${code.slice(0, 40)}…${code.slice(-40)}`, rules);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/cortado/);
  });

  it.each([
    ['otra versión', (s: Scenario) => ({ ...s, v: 99 })],
    ['mapa raro', (s: Scenario) => ({ ...s, cols: 100 })],
    ['ley desconocida', (s: Scenario) => ({ ...s, laws: { magia: 3 } })],
    ['ley con otro tipo', (s: Scenario) => ({ ...s, laws: { gravity: 'mucha' } })],
    ['gas corto', (s: Scenario) => ({ ...s, gas: { 0: [1, 2] } })],
    ['gas negativo', (s: Scenario) => ({ ...s, gas: { 0: s.gas[0]!.map(() => -1) } })],
    ['capa inexistente', (s: Scenario) => ({ ...s, gas: { 40: s.gas[0] } })],
    [
      'cuerpo fuera',
      (s: Scenario) => ({ ...s, bodies: [{ p: 'main_sequence', m: 1, x: 999, y: 1 }] }),
    ],
    ['fase inventada', (s: Scenario) => ({ ...s, bodies: [{ p: 'quasar', m: 1, x: 1, y: 1 }] })],
    ['masa cero', (s: Scenario) => ({ ...s, bodies: [{ p: 'main_sequence', m: 0, x: 1, y: 1 }] })],
    [
      'demasiados cuerpos',
      (s: Scenario) => ({
        ...s,
        bodies: Array.from({ length: MAX_BODIES + 1 }, () => s.bodies[0]),
      }),
    ],
    ['elemento 200', (s: Scenario) => ({ ...s, discovered: [200] })],
  ])('%s', async (_, break_) => {
    const res = await decodeScenario(await encodeRaw(break_(valid())), rules);
    expect(res.ok).toBe(false);
  });

  it('un JSON que no es un escenario', async () => {
    for (const obj of [null, 3, 'texto', []]) {
      expect((await decodeScenario(await encodeRaw(obj), rules)).ok).toBe(false);
    }
  });
});

describe('enseñar y pedir códigos (QR, sin window.prompt para el código)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('compartir enseña el QR del código con su título (sin texto que copiar)', async () => {
    const shown: Array<[string, string]> = [];
    vi.stubGlobal('window', { prompt: () => 'Mi rincón' });
    await shareWorld({
      world: sampleWorld(),
      baseRules: rules,
      codeUi: { show: (c, t) => shown.push([c, t]), ask: async () => null },
      notify: () => {},
      replaceWorld: () => {},
    });
    expect(shown).toHaveLength(1);
    expect(shown[0]![1]).toBe('Mi rincón');
    expect(shown[0]![0].startsWith(CODE_PREFIX)).toBe(true);
    expect((await decodeScenario(shown[0]![0], rules)).ok).toBe(true);
  });

  it('Abrir código lee lo que se pega en el diálogo', async () => {
    const code = await encodeScenario(scenarioFromWorld(sampleWorld(), rules.laws, meta));
    const asked: string[] = [];
    await openCode({
      world: sampleWorld(),
      baseRules: rules,
      codeUi: { show: () => {}, ask: async () => code },
      notify: (t) => asked.push(`aviso: ${t}`),
      replaceWorld: (_w, q) => asked.push(q),
    });
    expect(asked).toEqual(['¿Abrir «Prueba» (Una nebulosa y dos estrellas)?']);
  });
});
