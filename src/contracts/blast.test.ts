import { describe, expect, it } from 'vitest';
import { BLAST, blastDelay, waveArrives, waveReach } from './blast';
import type { MatchEvent } from './match';

const broken = (side: 'robots' | 'nature', shieldsLeft = 2): MatchEvent => ({ type: 'shield-broken', side, shieldsLeft, blastRadius: 49 });

describe('the blast wave', () => {
  it('passes a place exactly when it says it will', () => {
    for (const distance of [3, 10, 20, 48]) expect(waveReach(waveArrives(distance, 49), 49)).toBeCloseTo(distance);
  });

  it('delays only what it destroys, and the nearest least', () => {
    const near = blastDelay([broken('robots')], 'nature', -48, 0);
    const far = blastDelay([broken('robots')], 'nature', -10, 0);
    expect(near).toBeGreaterThanOrEqual(BLAST.gather);
    expect(far).toBeGreaterThan(near);
    expect(blastDelay([broken('robots')], 'robots', -48, 0)).toBe(0);
    expect(blastDelay([broken('robots')], 'nature', 20, 0)).toBe(0);
    expect(blastDelay([broken('robots', 0)], 'nature', -48, 0)).toBe(0);
    expect(blastDelay([], 'nature', -48, 0)).toBe(0);
  });
});
