import type { Difficulty, Role, Side } from '@contracts';

/** Every number that affects balance lives here. Metres, seconds and gold. */

export type UnitRole = Exclude<Role, 'harvester'>;

export interface UnitStats {
  /** Units sent out each time, per building level. */
  count: number;
  /** Beats between spawns. */
  every: number;
  hp: number;
  damage: number;
  /** Seconds between attacks. */
  cooldown: number;
  range: number;
  speed: number;
  /** Subtracted from every hit it takes. */
  armor: number;
  /** Subtracted as well from hits that come from a distance. */
  shotArmor?: number;
  radius: number;
  /** Damage multiplier against buildings and cores. */
  siege: number;
  /** Extra enemies a shot jumps to. */
  chain?: number;
  /** Radius of an area burst. */
  splash?: number;
  /** Health per second while out of combat. */
  regen?: number;
}

export const UNIT_ROLES: readonly UnitRole[] = ['tank', 'runner', 'shooter', 'giant'];
export const ROLES: readonly Role[] = [...UNIT_ROLES, 'harvester'];

export const TUNING = {
  beatSeconds: 12,
  timeLimitSeconds: 12 * 60,

  startGold: 130,
  baseIncome: 32,
  incomePerStrip: 1,
  harvesterPay: 4,
  /** Extra harvester pay for each strip between it and its own core. */
  harvesterPayPerStrip: 2,
  sellRefund: 0.5,
  destroyedRefund: 0.75,

  captureSeconds: 3,
  /** Extra damage a side deals for each strip it has lost. */
  corneredPerStrip: 0.07,
  /** How near an enemy unit or building must be for a unit to turn towards it. */
  sight: 9,
  buildingSight: 6,
  /** How far a guarding unit chases from its post. */
  leash: 12,
  chainRange: 3.5,
  chainFalloff: 0.65,
  /** Armor never blocks more than the rest of a hit. */
  minDamageShare: 0.2,
  regenDelay: 4,
  /** Units of one side keep this many times their own width apart, so that each can be seen. */
  elbowRoom: 1.25,
  /** Before the first blow of a fight. */
  windupSeconds: 0.5,
  maxUnitsPerSide: 220,

  maxLevel: 3,
  /** Extra building health for each level above 1. */
  levelHealth: 0.5,
  /** Health and damage of an elite unit. An elite building sends as many units as one a level lower. */
  elitePower: 1.45,
  /** Robots: bonus for each neighbour of a different kind. */
  linkBonus: 0.04,
  /** Nature: beats survived to reach each stage, and the bonus per stage. */
  growthBeats: [3, 8],
  growthBonus: 0.24,

  /** Unit buildings shoot at attackers. Damage is per level. */
  turret: { damage: 10, cooldown: 1, range: 12 },

  core: {
    shields: 3,
    shieldHp: 1500,
    /** After a shield breaks, the core cannot be hurt for this long. */
    safeSeconds: 12,
    /** A breaking shield clears attackers and their buildings this many strips from the core, and wins back the land. */
    blastStrips: 4,
    /** Gold for each defender when a shield breaks. */
    rebuildGold: 500,
    damage: 60,
    cooldown: 1,
    range: 14,
    splash: 2.5,
    radius: 2.5,
    /** From this minute on, hits on a shield grow by this share every minute, so that matches come to an end. */
    weakensFrom: 6,
    weakensPerMinute: 0.5,
  },

  cost: { tank: 70, runner: 50, shooter: 80, giant: 300, harvester: 60 } as Record<Role, number>,
  buildingHp: { tank: 420, runner: 340, shooter: 340, giant: 600, harvester: 300 } as Record<Role, number>,

  units: {
    robots: {
      tank: { count: 1, every: 1, hp: 280, damage: 19, cooldown: 1.3, range: 1.2, speed: 2.4, armor: 6, shotArmor: 3, radius: 1.1, siege: 1 },
      runner: { count: 3, every: 1, hp: 49, damage: 11, cooldown: 0.8, range: 1.6, speed: 4.6, armor: 0, radius: 0.55, siege: 1 },
      shooter: { count: 2, every: 1, hp: 65, damage: 13, cooldown: 1.1, range: 8, speed: 2.7, armor: 0, radius: 0.5, siege: 0.6, chain: 2 },
      giant: { count: 1, every: 4, hp: 2200, damage: 580, cooldown: 1.8, range: 9, speed: 2.2, armor: 3, radius: 1.5, siege: 1.4 },
    },
    nature: {
      tank: { count: 1, every: 1, hp: 345, damage: 17, cooldown: 1.05, range: 1.2, speed: 2.4, armor: 5, shotArmor: 4, radius: 1.1, siege: 1, regen: 25 },
      runner: { count: 5, every: 1, hp: 42, damage: 8, cooldown: 0.95, range: 1.6, speed: 4.8, armor: 0, radius: 0.45, siege: 1 },
      shooter: { count: 2, every: 1, hp: 42, damage: 16, cooldown: 1.7, range: 7, speed: 2.7, armor: 0, radius: 0.5, siege: 0.6, splash: 1.7 },
      giant: { count: 1, every: 4, hp: 2300, damage: 550, cooldown: 1.6, range: 1.8, speed: 2.4, armor: 3, radius: 1.5, siege: 1.4 },
    },
  } as Record<Side, Record<UnitRole, UnitStats>>,

  bots: {
    easy: { harvesters: 2, forward: 0.4, counter: 0, mistakes: 0.975, gatherBeats: 0 },
    normal: { harvesters: 4, forward: 0.5, counter: 0.4, mistakes: 0.95, gatherBeats: 0 },
    hard: { harvesters: 4, forward: 0.5, counter: 0.4, mistakes: 0.92, gatherBeats: 0 },
    expert: { harvesters: 9, forward: 0.5, counter: 0.9, mistakes: 0, gatherBeats: 0 },
  } as Record<Difficulty, BotStyle>,
  /** Plays when nobody chose a difficulty: in demos, and for a person who dropped out. */
  standIn: { harvesters: 4, forward: 0.5, counter: 0.4, mistakes: 0.4, gatherBeats: 0 } as BotStyle,
};

export interface BotStyle {
  /** Always (1) or never (0) picks elite units. Left out, it looks at the enemy. */
  elite?: number;
  /** How many harvesters it aims for. */
  harvesters: number;
  /** 0 builds near its core, 1 on the border. */
  forward: number;
  /** Chance of building an answer to the enemy army, instead of anything. */
  counter: number;
  /** Chance of doing nothing each second. */
  mistakes: number;
  /** Beats it gathers an army before marching. 0 always marches. */
  gatherBeats: number;
  /** For balance tests: the only unit it builds. */
  only?: UnitRole;
}

/** Each role beats one other: shooters beat runners, runners beat giants, giants beat tanks, tanks beat shooters. */
export const BEATEN_BY: Record<UnitRole, UnitRole> = { runner: 'shooter', giant: 'runner', tank: 'giant', shooter: 'tank' };
