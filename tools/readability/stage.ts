import type { BuildingState, CameraView, DrawItem, Frame, Game, LightingState, ModuleInstance, Renderer, Side, UnitState, VisualDef } from '@contracts';
import { collectServices, loadModules } from '../../src/app/registry';
import type { Mask, Picture } from './pictures';

/** They read input or the network, or make sound or draw HTML, and add nothing to the battlefield. */
const NOT_ON_THE_BATTLEFIELD = ['audio', 'controls', 'lobby', 'settings', 'ui'];
/** Even, dim light. With a tint of 0 a surface comes out black, and with a huge one white, whatever its color. */
const FLAT: LightingState = {
  sunDirection: [0, 1, 0], sunColor: [0, 0, 0], skyColor: [0.1, 0.1, 0.1], groundColor: [0.1, 0.1, 0.1], fogColor: [0, 0, 0], fogDensity: 0,
};

const MASK_RESOLUTION = 0.5;

export interface Placed {
  visual: string;
  side: Side;
  x: number;
  z: number;
  /** Turned this far from the enemy, in degrees. */
  turned?: number;
}
export interface Setting {
  units?: readonly Placed[];
  buildings?: readonly BuildingState[];
  extras?: readonly DrawItem[];
  /** How many strips robots hold. Without it, half of them. */
  border?: number;
}
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The real game modules, with a match that stands still wherever a check wants it.
 * It records what they draw, so it can also draw one thing in white and the rest
 * in black. That shows exactly which pixels belong to what.
 */
export class Stage {
  private readonly statics = new Set<readonly DrawItem[]>();
  private readonly instances: ModuleInstance[] = [];
  private drawn: DrawItem[] = [];
  private readonly paper = document.createElement('canvas');

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: Renderer,
    readonly view: CameraView,
    private readonly light: LightingState,
    private readonly game: Game,
  ) {
    [this.paper.width, this.paper.height] = [canvas.clientWidth, canvas.clientHeight];
  }

  /** `only` limits which modules run. */
  static async create(canvas: HTMLCanvasElement, visuals: Map<string, VisualDef>, only?: readonly string[]): Promise<Stage> {
    const modules = [...loadModules().values()];
    const services = collectServices(modules);
    const settings = services.settings();
    const renderer = await services.renderer(canvas, { materials: services.materials(), settings });
    await renderer.load([...visuals.values()]);
    const controls = services.controls(canvas, { settings });
    const camera = services.camera(canvas, { controls, settings });
    // A camera may ease into place.
    let view = camera.update(0);
    for (let i = 0; i < 120; i++) view = camera.update(1 / 30);
    controls.setView(view);

    const setup = {
      seed: 1,
      players: (['robots', 'nature'] as const).map((side) => ({ id: side, name: side, side, control: 'bot' as const })),
    };
    const simulation = services.simulation(setup);
    let stage: Stage;
    // Partial, here and for units and buildings, so that a new field in a contract does not break this tool.
    const parts: Partial<Game> = {
      scene: {
        draw: (item) => void stage.drawn.push(item),
        addStatic(items) {
          stage.statics.add(items);
          return () => void stage.statics.delete(items);
        },
        clipLength: (...clip) => renderer.scene.clipLength(...clip),
      },
      visuals,
      settings,
      controls,
      audio: services.audio(),
      session: { setup, localPlayerId: 'robots', commands: { send() {}, poll: () => [], close() {} } },
      simulation,
      send() {},
      startMatch() {},
      leaveMatch() {},
      playAgain() {},
      overlay: () => document.createElement('div'),
    };
    const game = parts as Game;
    stage = new Stage(canvas, renderer, view, services.lighting().update(1), game);
    for (const module of modules) {
      if (NOT_ON_THE_BATTLEFIELD.includes(module.id) || (only && !only.includes(module.id))) continue;
      const instance = module.start?.(game);
      if (instance) stage.instances.push(instance);
    }
    return stage;
  }

  get size(): Box {
    return { left: 0, top: 0, width: this.paper.width, height: this.paper.height };
  }
  get buildOptions(): Game['simulation']['buildOptions'] {
    return this.game.simulation.buildOptions;
  }

  addStatic(items: readonly DrawItem[]): void {
    this.game.scene.addStatic(items);
  }

  draw(item: DrawItem): void {
    this.drawn.push(item);
  }

  /** Adds something that a match would draw. */
  addInstance(instance: ModuleInstance): void {
    this.instances.push(instance);
  }

  /** Where a point in the world lands in the picture. */
  toPixel(x: number, y: number, z: number): [number, number] {
    const { eye, target, fovY } = this.view;
    const minus = (a: readonly number[], b: readonly number[]) => a.map((value, i) => value - b[i]!);
    const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, value, i) => sum + value * b[i]!, 0);
    const cross = (a: number[], b: number[]) => [0, 1, 2].map((i) => a[(i + 1) % 3]! * b[(i + 2) % 3]! - a[(i + 2) % 3]! * b[(i + 1) % 3]!);
    const unit = (a: number[]) => a.map((value) => value / Math.hypot(...a));
    const forward = unit(minus(target, eye));
    const right = unit(cross(forward, [0, 1, 0]));
    const to = minus([x, y, z], eye);
    const { width, height } = this.size;
    const scale = height / 2 / Math.tan(fovY / 2) / dot(to, forward);
    return [width / 2 + dot(to, right) * scale, height / 2 - dot(to, cross(right, forward)) * scale];
  }

  /** What the modules would draw for this setting. */
  private items({ units = [], buildings = [], extras = [], border }: Setting): DrawItem[] {
    const roles = new Map(this.buildOptions.map(({ spawns, role }) => [spawns, role]));
    const states = units.map(({ visual, side, x, z, turned = 0 }, index): UnitState => {
      const angle = (turned * Math.PI) / 180;
      const ahead = side === 'robots' ? 1 : -1;
      const state: Partial<UnitState> = {
        id: index + 1, type: visual, role: roles.get(visual) ?? 'runner', side, ownerId: side, x, z,
        dirX: Math.cos(angle) * ahead, dirZ: Math.sin(angle), hp: 100, maxHp: 100, action: 'move', order: 'march', goal: null,
      };
      return state as UnitState;
    });
    const { state } = this.game.simulation;
    const land = border === undefined ? state.land : { ...state.land, border };
    const frame: Frame = {
      time: 1,
      dt: 0,
      match: { ...state, land, units: states, buildings: [...buildings] },
      units: states.map((state) => ({ state, x: state.x, z: state.z })),
      events: [],
    };
    this.drawn = [];
    // Modules remember units between frames. Forgetting them gives the same poses for the same setting.
    for (const instance of this.instances) instance.matchStarted?.();
    for (const instance of this.instances) instance.frame?.(frame);
    return [...[...this.statics].flat(), ...this.drawn, ...extras];
  }

  /** Masks need no detail, so they are drawn at half the size and enlarged. That is several times faster. */
  private render(items: readonly DrawItem[], light: LightingState): Picture {
    this.game.settings.change('graphics', { resolution: light === FLAT ? MASK_RESOLUTION : 1 });
    for (const item of items) this.renderer.scene.draw(item);
    this.renderer.render(this.view, light);
    const context = this.paper.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(this.canvas, 0, 0, this.paper.width, this.paper.height);
    return context.getImageData(0, 0, this.paper.width, this.paper.height);
  }

  picture(setting: Setting): Picture {
    return this.render(this.items(setting), this.light);
  }

  /** Pixels where a chosen thing shows. With `alone`, as if nothing stood in front of it. */
  mask(setting: Setting, chosen: (item: DrawItem) => boolean, alone = false): Mask {
    const items = this.items(setting)
      .filter((item) => !alone || chosen(item))
      .map((item) => ({ ...item, tint: chosen(item) ? WHITE : BLACK }));
    const { width, height, data } = this.render(items, FLAT);
    return { width, height, data: Uint8Array.from({ length: width * height }, (_, i) => Number(isLit(data, i))) };
  }

  /**
   * Which unit shows at each pixel: its place in the list plus 1, or 0 for none.
   * Each number is spelled in binary, one digit per picture.
   */
  owners(setting: Setting): Uint16Array {
    const units = setting.units ?? [];
    const items = this.items(setting);
    const index = new Map<DrawItem, number>();
    for (const item of items) {
      const found = units.findIndex(({ visual, x, z }) => visual === item.visual && Math.hypot(x - item.position[0], z - item.position[2]) < 0.01);
      if (found >= 0) index.set(item, found + 1);
    }
    if (index.size !== units.length) throw new Error(`Found ${index.size} of ${units.length} units among what the modules draw`);
    const owner = new Uint16Array(this.paper.width * this.paper.height);
    for (let digit = 1; digit <= units.length; digit *= 2) {
      const lit = items.map((item) => ({ ...item, tint: (index.get(item) ?? 0) & digit ? WHITE : BLACK }));
      const { data } = this.render(lit, FLAT);
      for (let i = 0; i < owner.length; i++) if (isLit(data, i)) owner[i]! |= digit;
    }
    return owner;
  }
}

const WHITE = [1e5, 1e5, 1e5] as const;
const BLACK = [0, 0, 0] as const;
const isLit = (data: Uint8ClampedArray, i: number): boolean => Math.max(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!) > 128;

export const either = (a: Mask, b: Mask): Mask => ({ ...a, data: a.data.map((value, i) => value | b.data[i]!) });
