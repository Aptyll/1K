import { describe, expect, it } from 'vitest';
import { CRACK_SECONDS, ShieldTracker } from './shields';

describe('ShieldTracker', () => {
  it('breaks the shield nearest the enemy first, and shows it cracking briefly', () => {
    const tracker = new ShieldTracker();
    expect(tracker.update(3, 0)).toEqual({ standing: [1, 2, 3], cracking: null });
    expect(tracker.update(2, 5)).toEqual({ standing: [2, 3], cracking: 1 });
    expect(tracker.update(2, 5 + CRACK_SECONDS)).toEqual({ standing: [2, 3], cracking: null });
    expect(tracker.update(0, 9)).toEqual({ standing: [], cracking: 3 });
  });

  it('starts whole again in a new match', () => {
    const tracker = new ShieldTracker();
    tracker.update(1, 1);
    expect(tracker.update(3, 1.1)).toEqual({ standing: [1, 2, 3], cracking: null });
  });
});
