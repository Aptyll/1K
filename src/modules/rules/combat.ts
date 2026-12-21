import { FIELD, LAND, TICKS_PER_SECOND, borderX, plotPosition, sideSign } from '@contracts';
import type { BuildingState, MatchEvent, MatchState, Side, UnitState } from '@contracts';
import { enemyOf, forwardOf, SIDES } from './land';
import { nextOrder } from './orders';
import { TUNING } from './tuning';
import type { UnitRole, UnitStats } from './tuning';

/** A unit plus what only the rules need to know. */
export interface Fighter {
  unit: UnitState;
  stats: UnitStats;
  /** Damage multiplier from its building. */
  power: number;
  /** Where across the lane it prefers to walk. */
  laneZ: number;
  /** Seconds until it may attack. */
  wait: number;
  lastFight: number;
  /** The last tick it had something to attack in range. */
  lastInRange: number;
  /** It has walked in from its building, or back from a fight beside the lane. */
  inLane: boolean;
  target: Fighter | null;
}

interface Point { x: number; z: number }
interface Solid extends Point { radius: number; building: BuildingState | null }

const DT = 1 / TICKS_PER_SECOND;
const CELL = 3;
const MIN_X = -FIELD.halfLength;
const BUCKETS = Math.ceil((FIELD.halfLength * 2) / CELL) + 1;
const BUILDING_RADIUS = 2.4;
/** The largest unit radius. */
const WIDEST = 1.5;
/** Units reach plots at the edges, but no further. */
const EDGE_Z = 17;

const distance = (a: Point, b: Point): number => {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
};
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const cellOf = (x: number): number => clamp(Math.floor((x - MIN_X) / CELL), 0, BUCKETS - 1);
export const statsOf = (unit: UnitState): UnitStats => TUNING.units[unit.side][unit.role as UnitRole];
export const corePosition = (side: Side): Point => ({ x: sideSign(side) * FIELD.baseX, z: 0 });

/** Moves every unit, resolves every attack and lets the cores shoot. */
export class Combat {
  private buckets: Fighter[][] = [];
  private byId = new Map<number, Fighter>();
  private coreWait: Record<Side, number> = { robots: 0, nature: 0 };

  constructor(
    private readonly state: MatchState,
    private readonly emit: (event: MatchEvent) => void,
  ) {}

  step(fighters: readonly Fighter[]): void {
    this.buckets = Array.from({ length: BUCKETS }, () => []);
    this.byId = new Map(fighters.map((f) => [f.unit.id, f]));
    for (const f of fighters) this.buckets[cellOf(f.unit.x)]!.push(f);
    // Alternate the order, so that neither side gains from going first.
    const even = this.state.tick % 2 === 0;
    for (let i = 0; i < fighters.length; i++) {
      const fighter = fighters[even ? i : fighters.length - 1 - i]!;
      if (fighter.unit.hp > 0) this.act(fighter);
    }
    this.buildingsShoot();
    for (const side of SIDES) this.coreShoots(side, fighters);
  }

  private near(x: number, reach: number, visit: (f: Fighter) => void): void {
    const last = cellOf(x + reach);
    for (let i = cellOf(x - reach); i <= last; i++) for (const f of this.buckets[i]!) visit(f);
  }

  private act(f: Fighter): void {
    const { unit, stats } = f;
    const { state } = this;
    f.wait -= DT;
    if (stats.regen && state.tick - f.lastFight > TUNING.regenDelay * TICKS_PER_SECOND) {
      unit.hp = Math.min(unit.maxHp, unit.hp + stats.regen * DT);
    }

    unit.action = 'idle';
    const destination = unit.order === 'move' ? unit.goal : this.fight(f) ?? null;
    if (destination && unit.order !== 'hold') this.walk(f, destination);
    this.separate(f);
    this.keepOnRoad(f, destination);
    unit.x = clamp(unit.x, MIN_X + 1, FIELD.halfLength - 1);
    unit.z = clamp(unit.z, -EDGE_Z, EDGE_Z);

    if ((unit.order === 'move' || unit.order === 'march') && unit.goal && distance(unit, unit.goal) < 1) nextOrder(unit);
  }

  /** A unit that has reached the lane stays on it, unless its target is beside it. */
  private keepOnRoad(f: Fighter, destination: Point | null): void {
    const { unit } = f;
    const edge = FIELD.laneHalfWidth - f.stats.radius;
    if (destination && Math.abs(destination.z) > FIELD.laneHalfWidth) f.inLane = false;
    else if (Math.abs(unit.z) <= edge) f.inLane = true;
    else if (f.inLane) unit.z = clamp(unit.z, -edge, edge);
  }

  /** Attacks if it can. Returns where to walk, or null to stand still. */
  private fight(f: Fighter): Point | null {
    const { unit, stats } = f;
    if (unit.order === 'focus') return this.focus(f);
    const post = unit.order === 'guard' ? unit.goal : null;
    const enemy = this.pickTarget(f);
    if (enemy) {
      const reach = stats.range + stats.radius + enemy.stats.radius;
      if (distance(unit, enemy.unit) <= reach) {
        this.face(unit, enemy.unit);
        unit.action = 'attack';
        if (this.ready(f)) this.attackUnit(f, enemy);
        return null;
      }
      if (!post || distance(enemy.unit, post) < TUNING.leash) return enemy.unit;
    }
    const solid = this.nearestSolid(unit, stats);
    if (solid) {
      if (distance(unit, solid) <= stats.range + stats.radius + solid.radius) {
        this.face(unit, solid);
        unit.action = 'attack';
        if (this.ready(f)) this.attackSolid(f, solid);
        return null;
      }
      if (unit.order === 'march') return solid;
    }
    if (unit.order === 'march') return unit.goal ?? { x: unit.x + forwardOf(unit.side) * 8, z: f.laneZ };
    return post && distance(unit, post) > 1.5 ? post : null;
  }

  /** Attacks the ordered target only, and walks after it. */
  private focus(f: Fighter): Point | null {
    const { unit, stats } = f;
    const enemy = this.byId.get(unit.targetId!);
    const building = enemy ? undefined : this.state.buildings.find(({ id }) => id === unit.targetId);
    const hp = (enemy?.unit ?? building)?.hp ?? 0;
    if (hp <= 0) {
      nextOrder(unit);
      return null;
    }
    const { x, z } = enemy ? enemy.unit : plotPosition(building!.plot);
    unit.goal = { x, z };
    if (distance(unit, unit.goal) > stats.range + stats.radius + (enemy ? enemy.stats.radius : BUILDING_RADIUS)) return unit.goal;
    this.face(unit, unit.goal);
    unit.action = 'attack';
    if (!this.ready(f)) return null;
    if (enemy) this.attackUnit(f, enemy);
    else this.attackSolid(f, { x, z, radius: BUILDING_RADIUS, building: building! });
    return null;
  }

  private pickTarget(f: Fighter): Fighter | null {
    const { unit, stats } = f;
    const reach = unit.order === 'hold' ? stats.range + stats.radius + 1.4 : Math.max(TUNING.sight, stats.range + 1);
    const keep = f.target && f.target.unit.hp > 0 && distance(unit, f.target.unit) < reach + 2;
    // Look again twice a second, spread over the ticks.
    if (keep && (this.state.tick + unit.id) % 10 !== 0) return f.target;
    let best = reach;
    f.target = null;
    this.near(unit.x, reach, (other) => {
      if (other.unit.side === unit.side || other.unit.hp <= 0) return;
      const d = distance(unit, other.unit);
      if (d < best) {
        best = d;
        f.target = other;
      }
    });
    return f.target;
  }

  private nearestSolid(unit: UnitState, stats: UnitStats): Solid | null {
    const reach = Math.max(TUNING.buildingSight, stats.range);
    let found: Solid | null = null;
    let best = Infinity;
    for (const building of this.state.buildings) {
      if (building.side === unit.side || building.shielded || building.hp <= 0) continue;
      const at = plotPosition(building.plot);
      const d = distance(unit, at);
      if (Math.abs(at.x - unit.x) <= reach && d < best) {
        best = d;
        found = { ...at, radius: BUILDING_RADIUS, building };
      }
    }
    const core = corePosition(enemyOf(unit.side));
    if (!found && Math.abs(core.x - unit.x) <= reach + 1) found = { ...core, radius: TUNING.core.radius, building: null };
    return found;
  }

  /** In range of a target. The first blow of a fight takes a moment, so that it can be seen coming. */
  private ready(f: Fighter): boolean {
    const { tick } = this.state;
    if (tick - f.lastInRange > TICKS_PER_SECOND / 2) f.wait = Math.max(f.wait, TUNING.windupSeconds);
    f.lastInRange = tick;
    return f.wait <= 0;
  }

  private hurt(target: Fighter, damage: number, shot = false): void {
    const armor = target.stats.armor + (shot ? target.stats.shotArmor ?? 0 : 0);
    target.unit.hp -= Math.max(damage * TUNING.minDamageShare, damage - armor);
    target.lastFight = this.state.tick;
  }

  private attackUnit(f: Fighter, enemy: Fighter): void {
    const { unit, stats } = f;
    const damage = stats.damage * f.power * this.state.cornered[unit.side];
    f.wait = stats.cooldown;
    f.lastFight = this.state.tick;
    const shot = stats.range > 3;
    this.hurt(enemy, damage, shot);
    const splash = stats.splash ?? 0;
    if (splash > 0) {
      this.near(enemy.unit.x, splash, (other) => {
        const hit = other !== enemy && other.unit.side !== unit.side && other.unit.hp > 0;
        if (hit && distance(enemy.unit, other.unit) <= splash) this.hurt(other, damage, shot);
      });
    }
    const chain: Fighter[] = [enemy];
    for (let i = 0, power = damage; i < (stats.chain ?? 0); i++) {
      const next = this.nextInChain(unit.side, chain);
      if (!next) break;
      power *= TUNING.chainFalloff;
      this.hurt(next, power, shot);
      chain.push(next);
    }
    this.emit({
      type: 'unit-attacked', unitId: unit.id, unitType: unit.type, targetId: enemy.unit.id, splash,
      fromX: unit.x, fromZ: unit.z, toX: enemy.unit.x, toZ: enemy.unit.z,
      chain: chain.slice(1).map(({ unit: { x, z } }) => ({ x, z })),
    });
  }

  private nextInChain(side: Side, chain: readonly Fighter[]): Fighter | null {
    const from = chain[chain.length - 1]!.unit;
    let found: Fighter | null = null;
    let best = TUNING.chainRange;
    this.near(from.x, best, (other) => {
      if (other.unit.side === side || other.unit.hp <= 0 || chain.includes(other)) return;
      const d = distance(from, other.unit);
      if (d < best) {
        best = d;
        found = other;
      }
    });
    return found;
  }

  private attackSolid(f: Fighter, solid: Solid): void {
    const { unit, stats } = f;
    const damage = stats.damage * f.power * this.state.cornered[unit.side] * stats.siege;
    f.wait = stats.cooldown;
    this.emit({
      type: 'unit-attacked', unitId: unit.id, unitType: unit.type, targetId: null, splash: stats.splash ?? 0, chain: [],
      fromX: unit.x, fromZ: unit.z, toX: solid.x, toZ: solid.z,
    });
    if (solid.building) {
      solid.building.hp -= damage;
      this.emit({ type: 'building-hit', building: solid.building, damage });
      return;
    }
    const side = enemyOf(unit.side);
    const base = this.state.bases[side];
    if (this.state.tick < base.safeUntilTick) return;
    const { weakensFrom, weakensPerMinute } = TUNING.core;
    const late = Math.max(0, this.state.tick / (60 * TICKS_PER_SECOND) - weakensFrom);
    const hit = damage * (1 + late * weakensPerMinute);
    base.hp -= hit;
    this.emit({ type: 'base-hit', side, damage: hit });
  }

  private buildingsShoot(): void {
    const { damage, cooldown, range } = TUNING.turret;
    const period = cooldown * TICKS_PER_SECOND;
    for (const building of this.state.buildings) {
      if (building.role === 'harvester' || building.hp <= 0 || (this.state.tick + building.id) % period !== 0) continue;
      const at = plotPosition(building.plot);
      let target: Fighter | null = null;
      let best: number = range;
      this.near(at.x, range, (f) => {
        const d = distance(at, f.unit);
        if (f.unit.side === building.side || f.unit.hp <= 0 || d >= best) return;
        best = d;
        target = f;
      });
      if (!target) continue;
      const { unit } = target as Fighter;
      this.hurt(target, damage * building.level * building.strength);
      this.emit({ type: 'building-attacked', building, toX: unit.x, toZ: unit.z });
    }
  }

  private coreShoots(side: Side, fighters: readonly Fighter[]): void {
    this.coreWait[side] -= DT;
    if (this.coreWait[side] > 0) return;
    const { range, damage, splash, cooldown } = TUNING.core;
    const core = corePosition(side);
    const enemies = fighters.filter((f) => f.unit.side !== side && f.unit.hp > 0);
    let target: UnitState | null = null;
    let best: number = range;
    for (const { unit } of enemies) {
      const d = distance(unit, core);
      if (d < best) {
        best = d;
        target = unit;
      }
    }
    if (!target) return;
    this.coreWait[side] = cooldown;
    const { x, z } = target;
    for (const f of enemies) if (distance(f.unit, { x, z }) <= splash) this.hurt(f, damage);
    this.emit({ type: 'base-attacked', side, toX: x, toZ: z, splash });
  }

  private face(unit: UnitState, at: Point): void {
    const d = distance(unit, at);
    if (d < 0.01) return;
    unit.dirX = (at.x - unit.x) / d;
    unit.dirZ = (at.z - unit.z) / d;
  }

  private walk({ unit, stats }: Fighter, to: Point): void {
    const d = distance(unit, to);
    if (d < 0.2) return;
    this.face(unit, to);
    const step = Math.min(d, stats.speed * DT);
    unit.x += unit.dirX * step;
    unit.z += unit.dirZ * step;
    unit.action = 'move';
  }

  /** Pushes overlapping units apart. Heavier ones move less. */
  private separate(f: Fighter): void {
    const { unit, stats } = f;
    this.near(unit.x, (stats.radius + WIDEST) * TUNING.elbowRoom, (other) => {
      if (other === f || other.unit.hp <= 0) return;
      const friends = other.unit.side === unit.side;
      const gap = (stats.radius + other.stats.radius) * (friends ? TUNING.elbowRoom : 1);
      const dx = unit.x - other.unit.x;
      if (dx >= gap || dx <= -gap) return;
      const dz = unit.z - other.unit.z;
      const squared = dx * dx + dz * dz;
      if (squared >= gap * gap) return;
      const d = Math.sqrt(squared);
      if (d < 0.01) {
        unit.z += unit.id > other.unit.id ? 0.05 : -0.05;
        return;
      }
      const push = ((gap - d) * 0.3 * other.stats.hp) / (stats.hp + other.stats.hp) / d;
      unit.x += dx * push;
      unit.z += dz * push;
    });
  }
}

/** The side that is taking the strip next to the border, or null. It needs units there, and no defenders. */
export function capturingSide(state: MatchState): Side | null {
  const able = SIDES.filter((side) => {
    const strip = side === 'robots' ? state.land.border : state.land.border - 1;
    if (strip < LAND.homeStrips || strip >= LAND.strips - LAND.homeStrips) return false;
    if (state.buildings.some((b) => b.side !== side && Math.floor(b.plot / LAND.plotsPerStrip) === strip)) return false;
    const forward = forwardOf(side);
    const edge = borderX(state.land.border) * forward;
    let present = false;
    for (const unit of state.units) {
      const x = unit.x * forward;
      if (unit.side === side) present ||= x > edge;
      else if (x < edge + LAND.stripWidth) return false;
    }
    return present;
  });
  return able.length === 1 ? able[0]! : null;
}
