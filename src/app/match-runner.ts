import { TICKS_PER_SECOND } from '@contracts';
import type { MatchEvent, MatchSession, Simulation, UnitView } from '@contracts';

const TICK = 1 / TICKS_PER_SECOND;
/** After a stall, catch up by at most this many ticks per frame. */
const MAX_TICKS_PER_FRAME = 5;

/** Steps a simulation at its fixed rate and smooths unit positions between ticks. */
export class MatchRunner {
  readonly session: MatchSession;
  readonly simulation: Simulation;
  private pendingTime = 0;
  private previous = new Map<number, { x: number; z: number }>();

  constructor(session: MatchSession, createSimulation: (setup: MatchSession['setup']) => Simulation) {
    this.session = session;
    this.simulation = createSimulation(session.setup);
  }

  /** Plays ahead without showing it. */
  skip(seconds: number): void {
    for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) this.advance(TICK);
  }

  advance(dt: number): { units: UnitView[]; events: MatchEvent[] } {
    const { state } = this.simulation;
    const events: MatchEvent[] = [];
    this.pendingTime = Math.min(this.pendingTime + dt, MAX_TICKS_PER_FRAME * TICK);
    while (this.pendingTime >= TICK) {
      const commands = this.session.commands.poll(state.tick);
      if (!commands) {
        // Another player's commands are late: hold the last tick on screen.
        this.pendingTime = TICK;
        break;
      }
      this.previous = new Map(state.units.map((unit) => [unit.id, { x: unit.x, z: unit.z }]));
      events.push(...this.simulation.step(commands));
      this.pendingTime -= TICK;
    }
    const blend = Math.min(this.pendingTime / TICK, 1);
    const units = state.units.map((unit) => {
      const from = this.previous.get(unit.id) ?? unit;
      return { state: unit, x: from.x + (unit.x - from.x) * blend, z: from.z + (unit.z - from.z) * blend };
    });
    return { units, events };
  }
}
