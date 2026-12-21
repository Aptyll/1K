import { TICKS_PER_SECOND } from '@contracts';
import type { Command, MatchEvent, MatchSession, Simulation, UnitView } from '@contracts';

const TICK = 1 / TICKS_PER_SECOND;
/** After a stall, catch up by at most this many ticks per frame. */
const MAX_TICKS_PER_FRAME = 5;
/** Hurry when this far behind the other players, and stop hurrying this close to them. */
const BEHIND_TICKS = 10;
const CAUGHT_UP_TICKS = 2;
/** How long catching up may hold up one frame, so that the page keeps responding. */
const CATCH_UP_MS = 8;
const TICKS_PER_REPORT = 5 * TICKS_PER_SECOND;

/** Steps a simulation at its fixed rate and smooths unit positions between ticks. */
export class MatchRunner {
  readonly session: MatchSession;
  readonly simulation: Simulation;
  private readonly pauses = new Set<symbol>();
  private pendingTime = 0;
  private previous = new Map<number, { x: number; z: number }>();

  constructor(
    session: MatchSession,
    createSimulation: (setup: MatchSession['setup']) => Simulation,
    private readonly clock: () => number = () => performance.now(),
  ) {
    this.session = session;
    this.simulation = createSimulation(session.setup);
  }

  get paused(): boolean {
    return this.pauses.size > 0;
  }

  /** See `Game.pause`. */
  pause(): (() => void) | null {
    const { setup, commands } = this.session;
    const people = setup.players.filter(({ control }) => control === 'human').length;
    // A channel with `ready` gets its ticks from elsewhere, and they would pile up.
    if (people !== 1 || commands.ready) return null;
    const pause = Symbol();
    this.pauses.add(pause);
    return () => void this.pauses.delete(pause);
  }

  /** Plays ahead without showing it. */
  skip(seconds: number): void {
    for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) this.advance(TICK);
  }

  /** Shows the same moment again while paused. */
  advance(dt: number): { units: UnitView[]; events: MatchEvent[] } {
    const { state } = this.simulation;
    const events: MatchEvent[] = [];
    if (!this.paused) this.pendingTime = Math.min(this.pendingTime + dt, MAX_TICKS_PER_FRAME * TICK);
    while (!this.paused && this.pendingTime >= TICK) {
      const commands = this.session.commands.poll(state.tick);
      if (!commands) {
        // Another player's commands are late: hold the last tick on screen.
        this.pendingTime = TICK;
        break;
      }
      this.previous = new Map(state.units.map((unit) => [unit.id, { x: unit.x, z: unit.z }]));
      events.push(...this.step(commands));
      this.pendingTime -= TICK;
    }
    events.push(...this.catchUp());
    const blend = Math.min(this.pendingTime / TICK, 1);
    const units = state.units.map((unit) => {
      const from = this.previous.get(unit.id) ?? unit;
      return { state: unit, x: from.x + (unit.x - from.x) * blend, z: from.z + (unit.z - from.z) * blend };
    });
    return { units, events };
  }

  private step(commands: readonly Command[]): MatchEvent[] {
    const events = this.simulation.step(commands);
    const { tick } = this.simulation.state;
    const channel = this.session.commands;
    if (channel.report && tick % TICKS_PER_REPORT === 0) channel.report(tick, this.simulation.checksum());
    return events;
  }

  /** Nobody sees these ticks, so of their events only the end of the match counts. */
  private catchUp(): MatchEvent[] {
    const { commands } = this.session;
    const { state } = this.simulation;
    if ((commands.ready?.(state.tick) ?? 0) < BEHIND_TICKS) return [];
    const events: MatchEvent[] = [];
    const stopAt = this.clock() + CATCH_UP_MS;
    do {
      const next = commands.poll(state.tick);
      if (!next) break;
      events.push(...this.step(next).filter(({ type }) => type === 'match-won'));
    } while (commands.ready!(state.tick) > CAUGHT_UP_TICKS && this.clock() < stopAt);
    this.previous.clear();
    return events;
  }
}
