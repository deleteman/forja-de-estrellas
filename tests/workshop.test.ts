// Taller del editor: el diseño va guardado aparte de la partida; Probar lo arranca desde el
// principio sin cambiarlo; Volver al editor abre otra vez el diseño; Salir vuelve a la partida;
// y mientras tanto la partida guardada solo recibe el progreso (logros, tienda, medallas).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rules } from '../src/rules/config';
import { EditorMode, type EditorHost } from '../src/gameEditor';
import { mainMenuItems, type MenuActions, type MenuState } from '../src/render/screens/mainMenu';
import { TIME_BAR_RIGHT } from '../src/render/ui/challengeStrip';
import { testStripLayout } from '../src/render/ui/editorBar';
import { scenarioFromWorld } from '../src/share/scenario';
import {
  WORKSHOP_KEY,
  isWorkshop,
  progressInto,
  readWorkshop,
  writeWorkshop,
  type Workshop,
} from '../src/share/workshop';
import { placeEditorStar } from '../src/sim/editor';
import { createWorld } from '../src/sim/world';

/** localStorage de mentira (en las pruebas no hay navegador). */
function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

let storage: ReturnType<typeof fakeStorage>;
beforeEach(() => {
  storage = fakeStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

/** Un editor con un juego de mentira: apunta guardados y recargas. */
function setup(answer = true) {
  const world = createWorld(rules, 1);
  const log: string[] = [];
  const host: EditorHost = {
    world,
    normalLaws: rules.laws,
    codeUi: { show: () => {}, ask: async () => null },
    notify: () => {},
    pause: () => log.push('pausa'),
    setTool: () => {},
    leaveEditorTools: () => {},
    openModal: () => {},
    closeModals: () => {},
    shared: () => {},
    saveGame: () => log.push('guarda la partida'),
    reload: (prepare) => {
      log.push('recarga');
      prepare();
    },
    confirm: () => answer,
  };
  return { world, log, editor: new EditorMode(host) };
}

const stars = (w: Workshop | null) => w?.design.bodies.length ?? -1;

describe('el taller', () => {
  it('entrar guarda la partida y el diseño empieza como una copia de ella', () => {
    const { world, log, editor } = setup();
    placeEditorStar(world, rules, 1, 10, 10);
    editor.enter();
    expect(log[0]).toBe('guarda la partida');
    expect(editor.mode).toBe('edit');
    expect(editor.active && editor.inWorkshop).toBe(true);
    expect(stars(readWorkshop())).toBe(1);
  });

  it('editar y Probar: la prueba arranca con el diseño de ese momento', () => {
    const { world, log, editor } = setup();
    editor.enter();
    placeEditorStar(world, rules, 2, 20, 20);
    editor.test();
    expect(log).toContain('recarga');
    const w = readWorkshop()!;
    expect(w.mode).toBe('test');
    expect(stars(w)).toBe(1);
  });

  it('lo que pasa en la prueba no cambia el diseño, y Volver al editor lo abre igual', () => {
    const { world, editor } = setup();
    editor.resume({
      mode: 'test',
      design: scenarioFromWorld(world, rules.laws, { name: 'x', description: '' }),
      title: 'Nivel',
      description: '',
    });
    expect(editor.testing && !editor.active).toBe(true);
    placeEditorStar(world, rules, 3, 5, 5); // pasa algo en la prueba
    editor.persist();
    editor.backToEditor();
    const w = readWorkshop()!;
    expect(w.mode).toBe('edit');
    expect(stars(w)).toBe(0);
    expect(w.title).toBe('Nivel');
  });

  it('Salir pregunta y vuelve a la partida (borra el taller); si dice que no, sigue', () => {
    const no = setup(false);
    no.editor.enter();
    no.editor.exit();
    expect(readWorkshop()).not.toBeNull();
    const yes = setup(true);
    yes.editor.enter();
    yes.editor.exit();
    expect(readWorkshop()).toBeNull();
    expect(yes.log).toContain('recarga');
  });

  it('un taller roto en el almacenamiento no se abre', () => {
    storage.setItem(WORKSHOP_KEY, '{"mode":"volar"}');
    expect(readWorkshop()).toBeNull();
    storage.setItem(WORKSHOP_KEY, 'no es json');
    expect(readWorkshop()).toBeNull();
    expect(isWorkshop(null)).toBe(false);
    writeWorkshop(null);
    expect(storage.data.has(WORKSHOP_KEY)).toBe(false);
  });
});

describe('la partida mientras hay taller', () => {
  it('solo recibe el progreso: el universo y el reto en marcha siguen como estaban', () => {
    const saved = JSON.stringify({
      version: 14,
      world: { year: 123 },
      tracker: { unlocked: [] },
      shop: { bought: {} },
      challenges: { best: {}, run: { id: 'ladrillos' } },
    });
    const merged = JSON.parse(
      progressInto(saved, {
        tracker: { unlocked: [{ id: 'arquitecto' }] },
        shop: { bought: { 'power:push': 3 } },
        best: { receta_oro: 'gold' },
      })!,
    );
    expect(merged.world).toEqual({ year: 123 });
    expect(merged.tracker.unlocked).toEqual([{ id: 'arquitecto' }]);
    expect(merged.shop.bought).toEqual({ 'power:push': 3 });
    expect(merged.challenges).toEqual({ best: { receta_oro: 'gold' }, run: { id: 'ladrillos' } });
    expect(progressInto('roto', { tracker: 0, shop: 0, best: {} })).toBeNull();
  });
});

describe('menú y franja', () => {
  const noop = () => {};
  const actions: MenuActions = {
    continue: noop,
    newGame: noop,
    newScenario: noop,
    openCode: noop,
    share: noop,
    editor: noop,
    challenges: noop,
    backToEditor: noop,
    exitEditor: noop,
  };
  const state = (workshop: MenuState['workshop']): MenuState => ({
    mapSizes: [{ label: '96×64', short: '96', locked: null }],
    currentSize: 0,
    challengesReady: true,
    workshop,
    scenarios: [],
  });
  const labels = (w: MenuState['workshop']) =>
    mainMenuItems(state(w), actions, noop).map((i) => i.label);

  it('en el taller el menú no cambia de universo: seguir, volver al editor o salir', () => {
    expect(labels('edit')).toEqual(['Volver al editor', 'Salir del editor']);
    expect(labels('test')).toEqual(['Seguir probando', 'Volver al editor', 'Salir del editor']);
    expect(labels(null)).toContain('Editor de escenarios');
    expect(labels(null)[0]).toBe('Continuar');
  });

  it('la franja de la prueba va entre los botones del tiempo y los laterales', () => {
    const { panel, back } = testStripLayout(384);
    expect(panel.x).toBeGreaterThanOrEqual(TIME_BAR_RIGHT);
    expect(panel.x + panel.w).toBeLessThanOrEqual(384 - 32 - 2);
    expect(back.y).toBeGreaterThan(panel.y + panel.h);
  });
});
