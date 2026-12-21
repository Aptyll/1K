import type { Command, CommandChannel, LoggedCommand } from '@contracts';

/** Ticks to hold back at the start, so that a message arriving a little late does not stop the match. */
const HEAD_START = 4;
/** Older checksums are not worth sending: the server has forgotten what to compare them with. */
const RECENT = 100;

/** Commands in the order the server decided. A tick can be played once the server has closed it. */
export class RemoteChannel implements CommandChannel {
  private closedTicks = 0;
  private readonly byTick = new Map<number, Command[]>();

  constructor(
    readonly send: (command: Command) => void,
    readonly close: () => void,
    private readonly sendChecksum: (tick: number, value: number) => void = () => {},
  ) {}

  receive(closedTicks: number, commands: readonly LoggedCommand[]): void {
    for (const [tick, command] of commands) this.byTick.set(tick, [...(this.byTick.get(tick) ?? []), command]);
    this.closedTicks = closedTicks;
  }

  poll(tick: number): readonly Command[] | null {
    if (tick >= this.closedTicks || (tick === 0 && this.closedTicks < HEAD_START)) return null;
    const commands = this.byTick.get(tick) ?? [];
    this.byTick.delete(tick);
    return commands;
  }

  ready(tick: number): number {
    return this.closedTicks - tick;
  }

  report(tick: number, checksum: number): void {
    if (this.closedTicks - tick < RECENT) this.sendChecksum(tick, checksum);
  }
}
