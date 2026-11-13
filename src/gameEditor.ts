// Modo editor dentro del juego (aparte de game.ts para que no crezca): el taller (share/workshop.ts)
// con el diseño guardado aparte de la partida, editar y Probar, su barra de arriba, la franja de
// la prueba y la pantalla de elementos. La sesión (título, Guardar) está en share/editor.ts.
// Cambiar de modo recarga el juego: así nada de la prueba se cuela en el diseño ni en la partida.
import type { Laws } from './rules/laws';
import type { PowerCategory } from './input/powers/types';
import { EditorElementsScreen } from './render/screens/editorElements';
import { drawEditorBar, drawTestStrip } from './render/ui/editorBar';
import type { UiFrame } from './render/ui/widgets';
import { EditorSession } from './share/editor';
import type { CodeUi } from './share/menuActions';
import { writeWorkshop, type Workshop, type WorkshopMode } from './share/workshop';
import { toggleDiscovered } from './sim/editor';
import type { World } from './sim/state';

/** Lo que el editor necesita del juego. */
export interface EditorHost {
  world: World;
  /** Leyes normales (rules.json). */
  normalLaws: Laws;
  codeUi: CodeUi;
  notify(text: string): void;
  pause(): void;
  /** Pestaña y poder elegidos en la barra (null = dejarlos si no son del editor). */
  setTool(category: PowerCategory, powerId: string): void;
  /** Si la pestaña o el poder de ahora son del editor, vuelve a los normales. */
  leaveEditorTools(): void;
  openModal(open: () => void): void;
  closeModals(): void;
  /** Se ha hecho un código para compartir (logro Arquitecto). */
  shared(): void;
  /** Guarda la partida ya (antes de entrar al taller). */
  saveGame(): void;
  /** Guarda el progreso, hace `prepare` y recarga el juego (sin volver a guardar). */
  reload(prepare: () => void): void;
  confirm(text: string): boolean;
}

export class EditorMode {
  readonly session = new EditorSession();
  readonly elements = new EditorElementsScreen();
  /** El taller abierto (null: se está jugando la partida). */
  private workshop: Workshop | null = null;

  constructor(private readonly host: EditorHost) {}

  /** `edit`, `test` o null (la partida). */
  get mode(): WorkshopMode | null {
    return this.workshop?.mode ?? null;
  }

  /** Editando el diseño: tiempo parado y todo gratis. */
  get active(): boolean {
    return this.session.active;
  }

  /** Probando el diseño: el tiempo corre, con los candados de siempre. */
  get testing(): boolean {
    return this.mode === 'test';
  }

  /** En el taller (editando o probando): no se ganan logros por lo que pasa en el universo. */
  get inWorkshop(): boolean {
    return this.workshop !== null;
  }

  /** Al arrancar con un taller guardado: su universo ya se abrió en lugar de la partida. */
  resume(w: Workshop): void {
    this.workshop = w;
    this.session.setTitle(w.title);
    this.session.setDescription(w.description);
    if (w.mode === 'edit') this.startEditing();
  }

  /** Entra al editor desde la partida: la guarda tal cual y el diseño empieza como una copia. */
  enter(): void {
    const h = this.host;
    h.closeModals();
    h.saveGame();
    this.workshop = {
      mode: 'edit',
      design: this.session.scenario(h.world, h.normalLaws),
      title: this.session.title,
      description: this.session.description,
    };
    writeWorkshop(this.workshop);
    this.startEditing();
    h.notify('Modo editor: tu partida queda guardada aparte');
  }

  private startEditing(): void {
    this.session.enter();
    this.host.pause();
    this.host.setTool('editor', 'editor_star');
  }

  /** Apunta el diseño de ahora en el taller (solo editando: la prueba no cambia el diseño). */
  persist(): void {
    const w = this.workshop;
    if (!w || w.mode !== 'edit') return;
    w.design = this.session.scenario(this.host.world, this.host.normalLaws);
    w.title = this.session.title;
    w.description = this.session.description;
    writeWorkshop(w);
  }

  /** Probar: el diseño desde el principio, con el tiempo corriendo. */
  test(): void {
    const w = this.workshop;
    if (!w) return;
    this.persist();
    this.host.reload(() => writeWorkshop({ ...w, mode: 'test' }));
  }

  /** Deja la prueba y vuelve al diseño tal como estaba. */
  backToEditor(): void {
    const w = this.workshop;
    if (!w) return;
    this.host.reload(() => writeWorkshop({ ...w, mode: 'edit' }));
  }

  /** Sale del taller y vuelve a la partida (el diseño se pierde si no se guardó como QR). */
  exit(): void {
    const question =
      '¿Salir del editor y volver a tu partida? El escenario se pierde si no lo guardaste como QR.';
    if (!this.host.confirm(question)) return;
    this.persist();
    this.host.reload(() => writeWorkshop(null));
  }

  drawBar(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    const { session, host } = this;
    drawEditorBar(ctx, ui, session.title, session.description, {
      title: () => {
        const title = window.prompt('Título del escenario:', session.title);
        if (title === null) return;
        session.setTitle(title);
        const line = window.prompt('Una línea que lo describa:', session.description);
        if (line !== null) session.setDescription(line);
      },
      elements: () => host.openModal(() => (this.elements.open = true)),
      save: () =>
        void session
          .save(host.world, host.normalLaws, host.notify, host.codeUi)
          .then((code) => code && host.shared()),
      test: () => this.test(),
      exit: () => this.exit(),
    });
  }

  /** Durante la prueba: la franja con «Volver al editor». */
  drawTestStrip(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    if (!this.testing) return;
    drawTestStrip(ctx, ui, this.session.title, () => this.backToEditor());
  }

  /** La pantalla de elementos, si está abierta. Devuelve si la dibujó. */
  drawElements(ctx: CanvasRenderingContext2D, ui: UiFrame): boolean {
    if (!this.elements.open) return false;
    const toggle = (z: number) => void toggleDiscovered(this.host.world, z);
    this.elements.draw(ctx, ui, this.host.world, toggle, () => this.host.closeModals());
    return true;
  }
}
