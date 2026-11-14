// Modo editor: masas de la paleta leídas de rules.json, colocar estrellas y restos, elegir los
// elementos descubiertos, la pestaña que solo sale en el editor y Guardar como código FE1-.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POWERS, categoriesFor, powerById, powersIn } from '../src/input/powers/registry';
import { powerOptionRects } from '../src/render/ui/powerOptions';
import { LABEL_PAD, MIN_BUTTON, fitLabel } from '../src/render/ui/widgets';
import { barTop } from '../src/render/ui/hud';
import { editorStarMass } from '../src/input/powers/editorStar';
import { editorBarButtons } from '../src/render/ui/editorBar';
import { menuItems } from '../src/render/screens/mainMenu';
import { rules } from '../src/rules/config';
import { remnantMass, starTypeFor } from '../src/rules/stars';
import {
  EDITOR_BODIES,
  editorBodyById,
  editorStarMasses,
  isFixedElement,
  placeEditorBody,
  placeEditorStar,
  toggleDiscovered,
} from '../src/sim/editor';
import { createWorld, drainEvents } from '../src/sim/world';
import { decodeScenario } from '../src/share/code';
import { DEFAULT_TITLE, EditorSession, MAX_TITLE, oneLine } from '../src/share/editor';

describe('paleta del editor', () => {
  it('ofrece una masa de estrella por banda, dentro de su banda', () => {
    const masses = editorStarMasses(rules);
    expect(masses).toHaveLength(rules.stars.bands.length);
    masses.forEach((m, i) => expect(starTypeFor(m, rules)).toBe(rules.stars.bands[i]!.type));
    // La de la banda del Sol es justo un sol; la de arriba, la del colapso directo.
    expect(masses[2]).toBeCloseTo(1, 3);
    expect(masses.at(-1)).toBe(rules.stars.directCollapse);
  });

  it('las masas de los restos salen de rules.json', () => {
    expect(editorBodyById('white_dwarf')!.mass(rules)).toBeCloseTo(remnantMass(1, rules), 6);
    expect(editorBodyById('neutron_star')!.mass(rules)).toBe(rules.remnants.neutronStarMass);
    expect(editorBodyById('black_hole')!.mass(rules)).toBe(rules.powers.blackHoleMass);
  });

  it('colocar un resto lo deja en su fase y lo anuncia', () => {
    const world = createWorld(rules, 3);
    for (const kind of EDITOR_BODIES) {
      const b = placeEditorBody(world, rules, kind, 10, 12);
      expect(b.phase).toBe(kind.phase);
      expect(b.mass).toBe(kind.mass(rules));
    }
    const events = drainEvents(world).filter((e) => e.type === 'body_placed');
    expect(events.map((e) => e.phase)).toEqual(EDITOR_BODIES.map((k) => k.phase));
  });

  it('una estrella colocada nace en secuencia principal (o enana marrón si es pequeña)', () => {
    const world = createWorld(rules, 3);
    const [brown, red] = editorStarMasses(rules);
    expect(placeEditorStar(world, rules, red!, 5, 5).phase).toBe('main_sequence');
    expect(placeEditorStar(world, rules, brown!, 6, 6).phase).toBe('brown_dwarf');
  });
});

describe('elementos del escenario', () => {
  it('se ponen y se quitan, salvo el hidrógeno y el helio', () => {
    const world = createWorld(rules, 3);
    expect(toggleDiscovered(world, 79)).toBe(true);
    expect(world.discovered[79]?.factory).toBe('bigbang');
    expect(toggleDiscovered(world, 79)).toBe(false);
    expect(world.discovered[79]).toBeUndefined();
    world.discovered[1] = { year: 0, factory: 'bigbang', names: [] };
    expect(isFixedElement(1)).toBe(true);
    expect(toggleDiscovered(world, 1)).toBe(true);
    expect(world.discovered[1]).toBeDefined();
    expect(toggleDiscovered(world, 200)).toBe(false);
  });
});

describe('poderes del editor', () => {
  it('la pestaña Editor solo sale en el editor y tiene la estrella y los tres restos', () => {
    expect(categoriesFor(false).some((c) => c.id === 'editor')).toBe(false);
    expect(categoriesFor(true).some((c) => c.id === 'editor')).toBe(true);
    const ids = powersIn('editor').map((p) => p.id);
    expect(ids).toEqual(['editor_star', ...EDITOR_BODIES.map((k) => `editor_${k.id}`)]);
    for (const p of powersIn('editor')) expect(p.requires).toBeUndefined();
  });

  it('tocar otra vez Estrella pasa a la masa siguiente', () => {
    const world = createWorld(rules, 3);
    const notes: string[] = [];
    const env = { world, rules, notify: (t: string) => notes.push(t) } as never;
    const star = powerById('editor_star')!;
    const before = editorStarMass(env);
    star.onReselect!(env);
    expect(editorStarMass(env)).not.toBe(before);
    star.tapEmpty!(env, 20, 20);
    expect(world.bodies.at(-1)!.mass).toBe(editorStarMass(env));
  });
});

describe('sesión del editor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('el título y la descripción son de una línea, con un título por defecto', () => {
    const s = new EditorSession();
    s.setTitle('   ');
    expect(s.title).toBe(DEFAULT_TITLE);
    s.setTitle('Mi\nnebulosa   grande');
    expect(s.title).toBe('Mi nebulosa grande');
    expect(oneLine('x'.repeat(100), MAX_TITLE)).toHaveLength(MAX_TITLE);
  });

  it('Guardar enseña el QR de un código que se abre con el título y los restos colocados', async () => {
    const world = createWorld(rules, 3);
    for (const kind of EDITOR_BODIES) placeEditorBody(world, rules, kind, 30, 20);
    toggleDiscovered(world, 26);
    const s = new EditorSession();
    s.setTitle('Cementerio');
    s.setDescription('Restos para chocar');
    const notes: string[] = [];
    const shown: Array<[string, string]> = [];
    const ui = { show: (c: string, t: string) => shown.push([c, t]), ask: async () => null };
    const code = await s.save(world, rules.laws, (t) => notes.push(t), ui);
    expect(shown).toEqual([[code, 'Cementerio']]);
    expect(notes).toEqual([]);
    const res = await decodeScenario(code!, rules);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.scenario.name).toBe('Cementerio');
    expect(res.scenario.description).toBe('Restos para chocar');
    expect(res.scenario.bodies.map((b) => b.p)).toEqual(EDITOR_BODIES.map((k) => k.phase));
    expect(res.scenario.discovered).toContain(26);
  });
});

describe('interfaz del editor', () => {
  it('la barra del editor cabe en la pantalla más estrecha sin tocar los botones laterales', () => {
    const rects = editorBarButtons(5);
    const last = rects.at(-1)!;
    expect(last.x + last.w).toBeLessThanOrEqual(384 - 32 - 4);
  });

  it('el menú con el editor (seis opciones) cabe en 384 × 256', () => {
    const items = menuItems(6, 384, 256);
    expect(items.at(-1)!.y + items.at(-1)!.h).toBeLessThanOrEqual(256);
  });
});

describe('opciones de la Estrella del editor', () => {
  it('una opción por masa, con su tipo y su color, y la elegida es la que se pone', () => {
    const world = createWorld(rules, 3);
    const env = { world, rules } as never;
    const star = powerById('editor_star')!;
    const options = star.options!(env);
    expect(options).toHaveLength(editorStarMasses(rules).length);
    expect(options.map((o) => o.label)).toContain('Enana roja');
    for (const o of options) expect(o.color).toMatch(/^#/);
    star.choose!(env, '1');
    expect(star.chosen!(env)).toBe('1');
    expect(editorStarMass(env)).toBe(editorStarMasses(rules)[1]);
    expect(star.detail!(env)).toContain('Enana roja');
    star.choose!(env, '99');
    expect(star.chosen!(env)).toBe('1');
  });

  it('todo poder con opciones dice cuál está elegida y deja elegir', () => {
    for (const p of POWERS) {
      if (!p.options) continue;
      expect(p.chosen, p.id).toBeDefined();
      expect(p.choose, p.id).toBeDefined();
    }
  });

  it.each([
    [384, 256],
    [640, 256],
  ])('la fila de opciones cabe encima de la barra en %i × %i', (w, h) => {
    const rects = powerOptionRects(editorStarMasses(rules).length, w, h);
    const last = rects.at(-1)!;
    expect(last.x + last.w).toBeLessThanOrEqual(w);
    for (const r of rects) {
      expect(r.w).toBeGreaterThanOrEqual(MIN_BUTTON);
      expect(r.y + r.h).toBeLessThanOrEqual(barTop(h) - 2);
    }
    // La etiqueta (larga o corta) cabe entera en cada botón.
    for (const o of powerById('editor_star')!.options!({ rules } as never)) {
      const shown = fitLabel([o.label, o.short ?? o.label], rects[0]!.w - 2 * LABEL_PAD);
      expect([o.label, o.short]).toContain(shown);
    }
  });
});
