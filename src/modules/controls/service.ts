import { PLOT_COUNT, plotPosition } from '@contracts';
import type {
  ActionId, CameraInput, CameraView, Command, ControlFeedback, Controls, Frame, Game, PointerMode, SettingsStore, Vec3,
} from '@contracts';
import { ACTIONS, buildingActions } from './actions';
import { attackedAt } from './alerts';
import { Bindings } from './bindings';
import { cursorFor } from './cursors';
import { Input } from './input';
import { labelOf } from './keys';
import { createOverlay } from './overlay';
import { Projection } from './picking';
import type { Target } from './picking';
import { Selection, choose } from './selection';
import { BASE_RADIUS, Targets, basePosition } from './targets';

const DOUBLE_MS = 350;
/** Radius of the selection ring, as a share of what it goes around. */
const SELECTION_RING = 1.2;
/** Upper face of every ring, just above the field's tiles. */
const RING_TOP = 0.1;
const MARKER_SECONDS = 0.45;
const ALERTS_KEPT = 8;
const ALERT_EVERY_SECONDS = 10;
/** A click this close to a plot means that plot, in metres. */
const PLOT_REACH = 3.5;

type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Point = { x: number; z: number };

const toLinear = (hex: string): Vec3 =>
  [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2) as unknown as Vec3;

/** The standard strategy game controls. See README.md for the scheme. */
export class ControlsService implements Controls {
  view: CameraView = { eye: [0, 40, 40], target: [0, 0, 0], fovY: 0.35 };
  mode: PointerMode = { type: 'select' };
  buildMenuOpen = false;

  private readonly bindings: Bindings;
  private readonly input: Input;
  private readonly chosen = new Selection();
  private readonly handlers = new Map<ActionId, Set<() => void>>();
  private readonly feedbackListeners = new Set<(feedback: ControlFeedback) => void>();
  private readonly cancelHandlers: (() => boolean)[] = [];
  private game: Game | null = null;
  private targets: Targets | null = null;
  private draw: ReturnType<typeof createOverlay> | null = null;

  private readonly alertListeners = new Set<(at: Point) => void>();
  private alerts: Point[] = [];
  private nextAlert = 0;
  private lastAlertAt = -Infinity;
  private savedViews = new Map<number, Point>();
  private pendingLook: Point | null = null;
  private pendingReset = false;
  private markers: (Point & { hostile: boolean; age: number })[] = [];
  private lastClick = { id: -1, at: 0 };
  private readonly colors = {
    own: { css: '#ffffff', linear: [1, 1, 1] as Vec3 },
    enemy: { css: '#ffffff', linear: [1, 1, 1] as Vec3 },
  };
  private lastGroup = { number: 0, at: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly settings: SettingsStore,
  ) {
    this.bindings = new Bindings(settings);
    this.bindings.actions = ACTIONS;
    this.input = new Input(canvas, this.bindings, settings, {
      contexts: () => this.contexts(),
      action: (id) => this.run(id),
      cancel: () => this.cancel(),
      canDrag: () => this.mode.type === 'select',
      leftClick: (x, y, event) => this.leftClick(x, y, event),
      box: (box, event) => {
        const inside = choose(this.projection().inBox(this.all(), box)).map(({ id }) => id);
        if (event.shiftKey) this.chosen.add(inside);
        else if (inside.length) this.chosen.set(inside);
        if (inside.length) this.say('select');
      },
      rightClick: (x, y, event) => this.rightClick(x, y, event),
    });
    settings.subscribe(() => this.readColors());
    this.readColors();
    this.registerOwnActions();
  }

  // What the game reads

  get pointer(): Controls['pointer'] {
    const { x, y } = this.input.pointer;
    return { x, y, ground: this.projection().toGround(x, y) };
  }

  get selection(): readonly number[] {
    return this.chosen.ids;
  }

  get subgroup(): string | null {
    return this.chosen.subgroup(this.selectedTypes());
  }

  get actions(): Controls['actions'] {
    return this.bindings.actions;
  }

  select(ids: readonly number[]): void {
    this.chosen.set(ids);
  }

  get placementPlot(): number | null {
    const { ground } = this.pointer;
    return this.mode.type === 'place' && ground ? this.freePlotNear(ground, this.mode.building) : null;
  }

  trigger(action: ActionId): void {
    this.run(action);
  }

  on(action: ActionId, handler: () => void): () => void {
    const handlers = this.handlers.get(action) ?? new Set();
    this.handlers.set(action, handlers.add(handler));
    return () => void handlers.delete(handler);
  }

  isHeld(action: ActionId): boolean {
    return this.input.isHeld(action);
  }

  onFeedback(listener: (feedback: ControlFeedback) => void): () => void {
    this.feedbackListeners.add(listener);
    return () => void this.feedbackListeners.delete(listener);
  }

  private say(feedback: ControlFeedback): void {
    for (const listener of this.feedbackListeners) listener(feedback);
  }

  isUsed(action: ActionId): boolean {
    return action.startsWith('build:') || Boolean(this.handlers.get(action)?.size) || HELD_ACTIONS.has(action);
  }

  onCancel(handler: () => boolean): () => void {
    this.cancelHandlers.push(handler);
    return () => void this.cancelHandlers.splice(this.cancelHandlers.indexOf(handler), 1);
  }

  lookAt(x: number, z: number): void {
    this.pendingLook = { x, z };
  }

  alert(x: number, z: number): void {
    this.alerts = [{ x, z }, ...this.alerts].slice(0, ALERTS_KEPT);
    this.nextAlert = 0;
    for (const listener of this.alertListeners) listener({ x, z });
  }

  onAlert(listener: (at: Point) => void): () => void {
    this.alertListeners.add(listener);
    return () => void this.alertListeners.delete(listener);
  }

  takeCameraInput(): CameraInput {
    const input = { ...this.input.takeCameraInput(), lookAt: this.pendingLook, reset: this.pendingReset };
    if (this.isHeld('camera-follow')) input.lookAt = this.middleOf(this.chosen.ids) ?? input.lookAt;
    this.pendingLook = null;
    this.pendingReset = false;
    return input;
  }

  setView(view: CameraView): void {
    this.view = view;
  }

  // Keys

  keysOf = (action: ActionId): readonly string[] => this.bindings.keysOf(action);
  keyLabel = labelOf;
  bind = (action: ActionId, slot: 0 | 1, key: string | null): readonly ActionId[] => this.bindings.bind(action, slot, key);
  resetKeys = (action?: ActionId): void => this.bindings.reset(action);
  captureKey = (done: (key: string | null) => void): (() => void) => this.input.captureKey(done);

  suspend(): () => void {
    this.input.release();
    this.input.suspended++;
    this.setMode({ type: 'select' });
    let active = true;
    return () => {
      if (active) this.input.suspended--;
      active = false;
    };
  }

  /** The most specific keys come first. */
  private contexts(): string[] {
    const side = this.player()?.side;
    const contexts = ['game'];
    if (this.selected().some((target) => target.own && target.kind === 'building')) contexts.unshift('building');
    if (this.buildMenuOpen && side) contexts.unshift(`build-${side}`);
    return contexts;
  }

  private run(id: ActionId): void {
    if (id !== 'build-menu') this.buildMenuOpen = false;
    if (id.startsWith('build:')) this.place(id.slice('build:'.length));
    for (const handler of this.handlers.get(id) ?? []) handler();
  }

  /** Escape: the newest thing in progress goes first, and the menu opens last. */
  private cancel(): void {
    for (const handler of [...this.cancelHandlers].reverse()) if (handler()) return;
    if (this.stopTargeting()) return;
    this.run('menu');
  }

  private stopTargeting(): boolean {
    const active = this.mode.type !== 'select' || this.buildMenuOpen;
    this.buildMenuOpen = false;
    this.setMode({ type: 'select' });
    return active;
  }

  private setMode(mode: PointerMode): void {
    if (this.mode.type === 'select' && mode.type === 'select') return;
    this.mode = mode;
    this.showCursor();
  }

  private showCursor(): void {
    const { cursorSize } = this.settings.current.interface;
    this.canvas.style.cursor = cursorFor(this.mode.type, cursorSize, this.colors.own.css, this.colors.enemy.css);
  }

  private registerOwnActions(): void {
    const target = (type: 'attack-move' | 'move') => {
      if (this.ownUnits().length) this.setMode({ type });
    };
    this.on('attack-move', () => target('attack-move'));
    this.on('move', () => target('move'));
    this.on('hold', () => this.order('hold'));
    this.on('stop', () => this.order('stop'));
    this.on('build-menu', () => {
      this.setMode({ type: 'select' });
      this.buildMenuOpen = true;
    });
    for (const type of ['upgrade', 'sell'] as const) {
      this.on(type, () => this.ownBuildings().forEach(({ id }) => this.send({ type, buildingId: id })));
    }

    this.on('select-army', () => {
      const army = [...this.all()].filter(({ own, kind }) => own && kind === 'unit').map(({ id }) => id);
      if (army.length) this.chosen.set(army);
    });
    this.on('next-subgroup', () => this.chosen.cycle(1, this.selectedTypes()));
    this.on('previous-subgroup', () => this.chosen.cycle(-1, this.selectedTypes()));
    for (let number = 1; number <= 10; number++) {
      const n = number as 1;
      this.on(`group-select-${n}`, () => this.recallGroup(n));
      for (const how of ['set', 'add', 'move'] as const) this.on(`group-${how}-${n}`, () => this.assignGroup(n, how));
    }

    this.on('camera-zoom-in', () => this.input.zoom(-1));
    this.on('camera-zoom-out', () => this.input.zoom(1));
    this.on('camera-reset', () => (this.pendingReset = true));
    this.on('camera-base', () => {
      const side = this.player()?.side;
      if (side) this.pendingLook = basePosition(side);
    });
    this.on('camera-alert', () => {
      const alert = this.alerts[this.nextAlert];
      if (!alert) return;
      this.pendingLook = alert;
      this.nextAlert = (this.nextAlert + 1) % this.alerts.length;
    });
    for (const n of [1, 2, 3, 4] as const) {
      this.on(`camera-save-${n}`, () => this.savedViews.set(n, { x: this.view.target[0], z: this.view.target[2] }));
      this.on(`camera-go-${n}`, () => (this.pendingLook = this.savedViews.get(n) ?? null));
    }
  }

  // Mouse

  private projection(): Projection {
    return new Projection(this.view, innerWidth, innerHeight);
  }

  private leftClick(x: number, y: number, event: PointerEvent): void {
    const projection = this.projection();
    if (this.mode.type !== 'select') {
      const ground = projection.toGround(x, y);
      if (ground) this.confirm(ground, event.shiftKey, projection.pick(this.all(), x, y));
      return;
    }
    const target = projection.pick(this.all(), x, y);
    if (!target) return;
    const now = performance.now();
    const double = this.lastClick.id === target.id && now - this.lastClick.at < DOUBLE_MS;
    this.lastClick = { id: target.id, at: now };
    let ids = [target.id];
    if (target.own && (double || event.ctrlKey)) {
      const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      ids = projection.inBox(this.all(), screen).filter((each) => each.own && each.type === target.type).map(({ id }) => id);
    }
    // Only your own things can be selected together.
    const mixable = target.own && this.selected().every(({ own }) => own);
    if (event.shiftKey && !mixable) return;
    if (event.shiftKey) this.chosen.toggle(ids);
    else this.chosen.set(ids);
    this.say('select');
  }

  /** The left click that finishes an order or places a building. */
  private confirm(ground: Point, more: boolean, target: Target | null = null): void {
    const { mode } = this;
    if (mode.type === 'place') {
      const player = this.player();
      if (!player) return;
      const { building } = mode;
      const plot = this.freePlotNear(ground, building);
      if (plot === null || this.game!.simulation.previewBuild(player.id, building, plot).problem) return this.say('refused');
      this.send({ type: 'build', building, plot });
      this.say('place');
    } else if (mode.type !== 'select') {
      const enemy = mode.type === 'attack-move' && target && !target.friendly ? target : null;
      this.order(mode.type === 'move' ? 'move' : 'attack', enemy ?? ground, { target: enemy, queued: more });
    }
    if (!more) this.setMode({ type: 'select' });
  }

  private rightClick(x: number, y: number, event: PointerEvent): void {
    if (this.stopTargeting()) return;
    const projection = this.projection();
    const ground = projection.toGround(x, y);
    if (ground) this.contextOrder(ground, projection.pick(this.all(), x, y), event.shiftKey);
  }

  clickGround(x: number, z: number, button: 'left' | 'right', queued: boolean): boolean {
    if (button === 'right') {
      if (!this.stopTargeting()) this.contextOrder({ x, z }, null, queued);
      return true;
    }
    if (this.mode.type === 'select') return false;
    this.confirm({ x, z }, queued);
    return true;
  }

  /** What a right click means: attack an enemy, move to the ground, or set where new units gather. */
  private contextOrder(ground: Point, target: Target | null, queued: boolean): void {
    if (this.ownUnits().length) {
      const enemy = target && !target.friendly ? target : null;
      return this.order(enemy || this.isEnemyBase(ground) ? 'attack' : 'move', enemy ?? ground, { target: enemy, queued });
    }
    const buildings = this.ownBuildings().map(({ id }) => id);
    if (!buildings.length) return;
    const clear = target !== null && buildings.includes(target.id);
    this.send({ type: 'rally', buildingIds: buildings, point: clear ? null : { x: ground.x, z: ground.z } });
    this.mark(clear ? target : ground, false);
    this.say('order');
  }

  place(building: string): void {
    this.buildMenuOpen = false;
    this.setMode({ type: 'place', building });
  }

  private freePlotNear(ground: Point, building: string): number | null {
    const free = this.freePlots(building).map((plot) => {
      const { x, z } = plotPosition(plot);
      return { plot, distance: Math.hypot(ground.x - x, ground.z - z) };
    });
    const nearest = free.sort((a, b) => a.distance - b.distance)[0];
    return nearest && nearest.distance < PLOT_REACH ? nearest.plot : null;
  }

  private freePlots(building: string): number[] {
    const { simulation, session } = this.game!;
    return Array.from({ length: PLOT_COUNT }, (_, plot) => plot)
      .filter((plot) => simulation.previewBuild(session.localPlayerId, building, plot).fits);
  }

  // Orders

  private send(command: Without<Command, 'playerId'>): void {
    const player = this.player();
    if (player) this.game!.send({ ...command, playerId: player.id } as Command);
  }

  private order(
    order: 'move' | 'attack' | 'hold' | 'stop',
    at?: Point,
    { target = null, queued = false }: { target?: Target | null; queued?: boolean } = {},
  ): void {
    const unitIds = this.ownUnits().map(({ id }) => id);
    if (!unitIds.length) return;
    this.say(order === 'attack' ? 'attack' : 'order');
    if (!at) return this.send({ type: 'order', unitIds, order });
    const onBase = order === 'attack' && !target && this.isEnemyBase(at);
    this.send({ type: 'order', unitIds, order, ...(onBase ? {} : { x: at.x, z: at.z }), ...(target && { targetId: target.id }), ...(queued && { queued: true as const }) });
    this.mark(at, order === 'attack');
  }

  private isEnemyBase({ x, z }: Point): boolean {
    const base = basePosition(this.player()!.side === 'robots' ? 'nature' : 'robots');
    return Math.hypot(x - base.x, z - base.z) < BASE_RADIUS;
  }

  private mark({ x, z }: Point, hostile: boolean): void {
    if (this.settings.current.gameplay.orderMarkers) this.markers.push({ x, z, hostile, age: 0 });
  }

  // Selection

  /** The local player, unless the computer plays for them, as behind the lobby. */
  private player() {
    const { setup, localPlayerId } = this.game?.session ?? {};
    if (setup?.players.find(({ id }) => id === localPlayerId)?.control !== 'human') return undefined;
    return this.game?.simulation.state.players.find(({ id }) => id === this.game!.session.localPlayerId);
  }

  private all(): Iterable<Target> {
    return this.targets?.byId.values() ?? [];
  }

  private selected(): Target[] {
    return this.chosen.ids.map((id) => this.targets?.byId.get(id)).filter((target) => target !== undefined);
  }

  private ownUnits = (): Target[] => this.selected().filter(({ own, kind }) => own && kind === 'unit');
  private ownBuildings = (): Target[] => this.selected().filter(({ own, kind }) => own && kind === 'building');
  private selectedTypes = (): string[] => [...new Set(this.selected().map(({ type }) => type))].sort();

  private middleOf(ids: readonly number[]): Point | null {
    const found = ids.map((id) => this.targets?.byId.get(id)).filter((target) => target !== undefined);
    if (!found.length) return null;
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    return { x: mean(found.map(({ x }) => x)), z: mean(found.map(({ z }) => z)) };
  }

  private assignGroup(number: number, how: 'set' | 'add' | 'move'): void {
    if (this.selected().every(({ own }) => own)) this.chosen.assign(number, how);
  }

  private recallGroup(number: number): void {
    const ids = this.chosen.group(number);
    if (!ids.length) return;
    this.chosen.set(ids);
    const now = performance.now();
    if (this.lastGroup.number === number && now - this.lastGroup.at < DOUBLE_MS) this.pendingLook = this.middleOf(ids);
    this.lastGroup = { number, at: now };
  }

  // Match

  start(game: Game): void {
    this.game = game;
    this.targets = new Targets();
    this.draw = createOverlay(game.overlay('controls'));
    this.matchStarted();
  }

  matchStarted(): void {
    this.chosen.clear();
    this.targets!.byId.clear();
    this.alerts = [];
    this.savedViews.clear();
    this.markers = [];
    this.lastAlertAt = -Infinity;
    this.stopTargeting();
    this.bindings.actions = [...ACTIONS, ...buildingActions(this.game!.simulation.buildOptions)];
  }

  frame({ time, dt, match, units, events }: Frame): void {
    const player = this.player();
    // Before the update, while a unit that just died is still known.
    for (const event of events) {
      if (time - this.lastAlertAt < ALERT_EVERY_SECONDS) break;
      const at = player && attackedAt(event, player, (id) => this.targets!.byId.get(id)?.own === true, this.projection());
      if (!at) continue;
      this.lastAlertAt = time;
      this.alert(at.x, at.z);
    }
    this.targets!.update(match, units, player);
    this.chosen.keepOnly((id) => this.targets!.byId.has(id));
    if (match.winner) this.stopTargeting();

    const chosen = new Set(this.chosen.ids);
    for (const { id, x, z, radius, kind, side } of this.settings.current.gameplay.sideRings ? this.all() : []) {
      if (kind === 'unit' && !chosen.has(id)) this.ring(`controls-side-${side}`, x, z, radius);
    }
    this.drawSelection(dt);

    const { healthBars } = this.settings.current.gameplay;
    const all = healthBars === 'always' || this.isHeld('health-bars');
    const [own, enemy] = [this.isHeld('health-bars-own'), this.isHeld('health-bars-enemy')];
    this.draw!({
      projection: this.projection(),
      targets: this.all(),
      showsHealth: ({ id, friendly, health }) =>
        player !== undefined && (all || chosen.has(id) || (friendly ? own : enemy) || (healthBars === 'damaged' && health! < 1)),
      box: this.input.box,
      ownColor: this.colors.own.css,
      enemyColor: this.colors.enemy.css,
    });
  }

  /** The settings module puts these on the page. */
  private readColors(): void {
    const style = getComputedStyle(document.documentElement);
    for (const whose of ['own', 'enemy'] as const) {
      const css = style.getPropertyValue(`--${whose}-color`).trim() || '#ffffff';
      this.colors[whose] = { css, linear: toLinear(css) };
    }
    this.showCursor();
  }

  /** The rings are made for a radius of 1 m. Lifting them as they shrink keeps their top at the same height. */
  private ring(visual: string, x: number, z: number, radius: number, tint?: Vec3): void {
    this.game!.scene.draw({ visual, position: [x, RING_TOP * (1 - radius), z], scale: radius, tint });
  }

  private drawSelection(dt: number): void {
    const [own, enemy] = [this.colors.own.linear, this.colors.enemy.linear];
    for (const { x, z, radius, friendly } of this.selected()) {
      this.ring('controls-ring', x, z, radius * SELECTION_RING, friendly ? own : enemy);
    }
    for (const marker of this.markers) {
      marker.age += dt;
      const left = 1 - marker.age / MARKER_SECONDS;
      if (left > 0) this.ring('controls-ring', marker.x, marker.z, 1.4 * left, marker.hostile ? enemy : own);
    }
    this.markers = this.markers.filter(({ age }) => age < MARKER_SECONDS);
  }
}

/** Actions that do something for as long as their key is down. */
const HELD_ACTIONS: ReadonlySet<ActionId> = new Set<ActionId>([
  'camera-up', 'camera-down', 'camera-left', 'camera-right', 'camera-rotate-left', 'camera-rotate-right', 'camera-follow',
  'health-bars', 'health-bars-own', 'health-bars-enemy',
]);
