import { FIELD, plotPosition, sideSign } from '@contracts';
import type { BuildingState, CameraView, MatchEvent, Side } from '@contracts';
import type { BattleSound } from './sounds';

export interface Cue {
  sound: BattleSound;
  /** Whose sound it is. */
  side: Side;
  /** Where it happens. Without it, it is heard in the middle wherever the player looks. */
  at?: { x: number; z: number };
  gain?: number;
  /** Heard at full strength however far away it is, for a warning. Only its direction changes. */
  carries?: boolean;
  /** Seconds. */
  delay?: number;
}

const FIGHTERS = ['tank', 'runner', 'shooter', 'giant'] as const;
const sideOf = (unitType: string): Side => (unitType.startsWith('robot') ? 'robots' : 'nature');
/** The other team's building work matters, but less than your own. */
const theirs = (building: Readonly<BuildingState>, own: Side): number => (building.side === own ? 1 : 0.45);

/** Which sounds an event makes for a player on the `own` side. */
export function cuesFor(event: MatchEvent, own: Side): Cue[] {
  switch (event.type) {
    case 'beat':
      return [{ sound: 'wave', side: own }];
    case 'unit-attacked': {
      const side = sideOf(event.unitType);
      // Units that come later get a light attack until they have their own.
      const role = FIGHTERS.find((fighter) => event.unitType.includes(fighter)) ?? 'runner';
      const cues: Cue[] = [{ sound: `${side}-${role}-attack`, side, at: { x: event.fromX, z: event.fromZ } }];
      if (event.splash) cues.push({ sound: 'burst', side, at: { x: event.toX, z: event.toZ }, delay: 0.06 });
      return cues;
    }
    case 'unit-died': {
      const { side, role } = event.unit;
      return [{ sound: role === 'giant' ? `${side}-giant-death` : `${side}-death`, side, at: event.unit }];
    }
    case 'building-placed':
    case 'building-upgraded': {
      const { building } = event;
      const sound = event.type === 'building-placed' ? 'place' : 'upgrade';
      return [{ sound: `${building.side}-${sound}`, side: building.side, at: plotPosition(building.plot), gain: theirs(building, own) }];
    }
    case 'building-sold':
      return event.building.side === own ? [{ sound: 'sell', side: own, at: plotPosition(event.building.plot) }] : [];
    case 'building-destroyed':
      return [{ sound: `${event.building.side}-collapse`, side: event.building.side, at: plotPosition(event.building.plot) }];
    case 'building-attacked':
      return [{ sound: `${event.building.side}-building-shot`, side: event.building.side, at: plotPosition(event.building.plot) }];
    case 'building-hit':
      return [{ sound: 'building-hit', side: event.building.side, at: plotPosition(event.building.plot) }];
    case 'base-attacked':
      return [{ sound: 'core-shot', side: event.side, at: corePosition(event.side) }];
    case 'base-hit': {
      const hit: Cue = { sound: 'core-hit', side: event.side, at: corePosition(event.side) };
      return event.side === own ? [{ sound: 'core-alarm', side: own }, hit] : [hit];
    }
    case 'shield-broken':
      return [{ sound: event.side === own ? 'shield-lost' : 'shield-won', side: event.side }];
    case 'strip-taken':
      return [{ sound: event.side === own ? 'strip-won' : 'strip-lost', side: event.side }];
    case 'match-won': {
      if (event.side === 'draw') return [{ sound: 'draw', side: own }];
      const result: Cue = { sound: event.side === own ? 'victory' : 'defeat', side: own };
      if (event.reason !== 'core') return [result];
      // The core falls first, and then the music says who won.
      const loser = event.side === 'robots' ? 'nature' : 'robots';
      return [{ sound: `${loser}-collapse`, side: loser }, { ...result, delay: 0.7 }];
    }
    case 'unit-spawned': {
      const { side, role } = event.unit;
      // Units leave on the wave's drum, so the giant waits for it to pass.
      return role === 'giant' ? [{ sound: `${side}-giant-arrival`, side, at: event.unit, carries: side !== own, gain: side === own ? 0.8 : 1, delay: 0.3 }] : [];
    }
  }
}

/** A warning for an attack that the player may not see. The core has its own alarm. */
export function warningAt(at: { x: number; z: number }, own: Side): Cue | null {
  const core = corePosition(own);
  return at.x === core.x && at.z === core.z ? null : { sound: 'attack-alert', side: own, at, carries: true };
}

const corePosition = (side: Side) => ({ x: sideSign(side) * FIELD.baseX, z: 0 });

/** Fights off the screen stay audible, but far away. */
const FAINTEST = 0.12;
/** The game's normal camera distance, in metres. From further away, single units are quieter. */
const NORMAL_DISTANCE = 60;

/** How loud a spot is from where the camera looks, and how far left or right. */
export function hear({ eye, target, fovY }: CameraView, { x, z }: { x: number; z: number }, aspect: number): { gain: number; pan: number } {
  const forwardX = target[0] - eye[0];
  const forwardZ = target[2] - eye[2];
  const flat = Math.hypot(forwardX, forwardZ) || 1;
  const distance = Math.hypot(flat, target[1] - eye[1]);
  const halfWidth = distance * Math.tan(fovY / 2) * aspect;
  const across = ((x - target[0]) * -forwardZ + (z - target[2]) * forwardX) / flat / halfWidth;
  const outside = Math.max(0, Math.abs(across) - 1);
  const zoom = Math.min(1, Math.sqrt(NORMAL_DISTANCE / distance));
  return {
    gain: Math.max(FAINTEST, zoom / (1 + (outside * 2.5) ** 2)),
    pan: Math.max(-0.7, Math.min(0.7, across * 0.6)),
  };
}

/** How fierce the fight is, from 0 to 1. Rises within seconds, and calms down slowly. */
export class Heat {
  value = 0;
  private recent = 0;

  update(events: readonly MatchEvent[], dt: number): void {
    for (const { type } of events) {
      if (type === 'unit-attacked') this.recent += 1;
      else if (type === 'unit-died') this.recent += 2;
      else if (type === 'base-hit' || type === 'building-destroyed') this.recent += 6;
      else if (type === 'shield-broken') this.recent += 40;
    }
    this.recent *= Math.exp(-dt / RECENT_SECONDS);
    const wanted = 1 - Math.exp(-this.recent / RECENT_SECONDS / FIERCE_PER_SECOND);
    this.value += (wanted - this.value) * (1 - Math.exp(-dt / (wanted > this.value ? 3 : 8)));
  }
}

const RECENT_SECONDS = 3;
/** This many attacks a second takes the heat to about 0.63. */
const FIERCE_PER_SECOND = 22;
