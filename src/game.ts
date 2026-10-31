// Une simulación, entrada, logros y dibujo. La simulación no sabe nada de lo demás:
// aquí se le piden pasos y se reparten sus eventos por el bus.
import achievementsJson from '../data/achievements.json';
import type { Rules } from './rules/config';
import { AchievementTracker, type AchievementDef } from './achievements/tracker';
import { isAliveStar, displayName, type Body } from './sim/bodies';
import { EventBus } from './sim/events';
import { RealSpeedMeter, TimeControl } from './sim/time';
import { createWorld, drainEvents, findBody, nameBody, step, type World } from './sim/world';
import { POWERS, powerById } from './input/powers/registry';
import type { Power, PowerEnv } from './input/powers/types';
import { PointerInput } from './input/pointer';
import { Background } from './render/background';
import { Camera } from './render/camera';
import { RateMeter } from './render/fps';
import { GasLayer } from './render/gasLayer';
import { drawRing, drawStars } from './render/starLayer';
import { starRadius } from './rules/stars';
import { drawDebug, drawGasSheet, drawPowerBar, drawStarSheet, drawTimeBar } from './render/ui/hud';
import { NameDialog } from './render/ui/nameDialog';
import { Notices } from './render/ui/notices';
import { UiFrame } from './render/ui/widgets';
import { VERSION } from './version';

type Sheet = { kind: 'star'; id: number } | { kind: 'gas'; cx: number; cy: number } | null;

export class Game {
  readonly world: World;
  readonly time: TimeControl;
  readonly camera: Camera;
  readonly bus = new EventBus();
  readonly tracker: AchievementTracker;
  private readonly ui = new UiFrame();
  private readonly notices = new Notices();
  private readonly gasLayer: GasLayer;
  private readonly background = new Background();
  private readonly input: PointerInput;
  private readonly nameDialog: NameDialog;
  private readonly fps = new RateMeter();
  private readonly realSpeed = new RealSpeedMeter();
  private readonly env: PowerEnv;
  private powerId = 'brush';
  private brushSize = 1;
  private sheet: Sheet = null;
  private clock = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
    private readonly rules: Rules,
  ) {
    this.world = createWorld(rules, Date.now() & 0x7fffffff);
    this.time = new TimeControl(rules.sim);
    this.camera = new Camera(rules.map.cols, rules.map.rows);
    this.gasLayer = new GasLayer(this.world.gas);
    this.nameDialog = new NameDialog(document.body);

    this.tracker = new AchievementTracker(achievementsJson as AchievementDef[], {
      count: (name) => this.count(name),
      state: (name) => (name === 'year' ? this.world.year : 0),
    });
    this.bus.subscribe((e) => this.announce(this.tracker.onEvent(e)));

    this.env = {
      world: this.world,
      rules,
      brushRadius: () => rules.gas.brushRadii[this.brushSize] ?? 1,
      openSheet: (body) => (this.sheet = { kind: 'star', id: body.id }),
      openGasSheet: (x, y) => {
        const cx = Math.floor(x);
        const cy = Math.floor(y);
        if (cx >= 0 && cy >= 0 && cx < rules.map.cols && cy < rules.map.rows) {
          this.sheet = { kind: 'gas', cx, cy };
        }
      },
      askName: (body) => this.askName(body),
    };

    this.input = new PointerInput(canvas, {
      ui: this.ui,
      camera: this.camera,
      env: this.env,
      power: () => powerById(this.powerId) ?? POWERS[0]!,
      canUse: (p) => !this.isLocked(p),
      onUiPress: () => {},
    });
    window.addEventListener('keydown', (e) => this.key(e));
  }

  /** Un fotograma: entrada, pasos de simulación, eventos, logros y dibujo. */
  frame(dtMs: number): void {
    const dtSec = Math.min(dtMs, 250) / 1000;
    this.clock += dtSec;

    this.input.update(dtSec);
    const plan = this.time.advance(dtMs);
    for (let i = 0; i < plan.steps; i++) step(this.world, this.rules, plan.yearsPerStep);
    this.realSpeed.tick(dtMs, plan.steps * plan.yearsPerStep);

    for (const e of drainEvents(this.world)) this.bus.publish(e);
    this.announce(this.tracker.check(this.world.year));
    this.notices.update(dtSec);
    this.fps.tick(dtMs);

    this.draw();
  }

  private count(name: string): number {
    if (name === 'stars_alive') return this.world.bodies.filter(isAliveStar).length;
    return 0;
  }

  private announce(unlocks: ReturnType<AchievementTracker['check']>): void {
    for (const u of unlocks) {
      this.notices.medal(u.def.name, u.def.lesson);
      for (const reward of u.def.unlocks) {
        const power = POWERS.find((p) => p.requires === reward);
        if (power) this.notices.say(`Nuevo poder: ${power.label}`);
      }
    }
  }

  private isLocked(p: Power): boolean {
    return !!p.requires && !this.tracker.hasReward(p.requires);
  }

  private selectPower(p: Power): void {
    if (this.isLocked(p)) {
      const source = this.tracker.sourceOf(p.requires!);
      this.notices.say(source ? `Se desbloquea con «${source.name}»` : 'Todavía no disponible');
      return;
    }
    // Tocar otra vez Pincel o Borrar cambia el tamaño.
    if (p.id === this.powerId && (p.id === 'brush' || p.id === 'eraser')) {
      this.brushSize = (this.brushSize + 1) % this.rules.gas.brushRadii.length;
    }
    this.powerId = p.id;
  }

  private askName(body: Body): void {
    this.nameDialog.ask(body.name, (name) => nameBody(this.world, body.id, name));
  }

  private key(e: KeyboardEvent): void {
    if (this.nameDialog.isOpen) return;
    if (e.key === ' ') {
      this.time.togglePause();
      e.preventDefault();
    } else if (e.key >= '1' && e.key <= '9') {
      this.time.setSpeed(Number(e.key) - 1);
    } else if (e.key === 'Escape') {
      this.sheet = null;
    }
  }

  private draw(): void {
    const { ctx, camera, world, rules } = this;
    this.ui.reset();
    this.background.draw(ctx, camera, this.clock);
    this.gasLayer.draw(ctx, camera);
    drawStars(ctx, camera, world.bodies, rules);

    const selected = this.sheet?.kind === 'star' ? findBody(world, this.sheet.id) : undefined;
    if (selected) {
      const [sx, sy] = camera.toScreen(selected.x, selected.y);
      drawRing(ctx, sx, sy, starRadius(selected.mass, rules) * camera.cellPx + 4, '#ffd65a');
    }

    const power = this.input.activePower ?? powerById(this.powerId);
    power?.draw?.({ ctx, camera, env: this.env, timeSec: this.clock }, this.input.activeGesture);

    drawTimeBar(ctx, this.ui, this.time, world.year, this.realSpeed.yearsPerSecond);
    drawPowerBar(ctx, this.ui, {
      powers: POWERS,
      activeId: this.powerId,
      brushSize: this.brushSize,
      brushSizes: rules.gas.brushRadii.length,
      isLocked: (p) => this.isLocked(p),
      onSelect: (p) => this.selectPower(p),
    });

    if (this.sheet?.kind === 'star') {
      if (selected) {
        drawStarSheet(ctx, this.ui, selected, {
          onClose: () => (this.sheet = null),
          onName: () => this.askName(selected),
        });
      } else {
        this.sheet = null;
      }
    } else if (this.sheet?.kind === 'gas') {
      drawGasSheet(ctx, this.ui, world.gas, this.sheet.cx, this.sheet.cy, rules, () => {
        this.sheet = null;
      });
    }

    this.notices.draw(ctx);
    drawDebug(ctx, VERSION, this.fps.rate);
  }

  /** Para depurar desde la consola del navegador. */
  describe(): string {
    return this.world.bodies
      .map((b) => `${displayName(b)} ${b.type} ${b.mass.toFixed(3)}`)
      .join('\n');
  }
}
