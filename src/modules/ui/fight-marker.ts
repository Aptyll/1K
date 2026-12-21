import type { Controls } from '@contracts';
import { cameraCorners } from './camera-corners';
import { fromHtml } from './dom';
import { hiddenFight } from './fights';
import type { Point } from './fights';

/** At the left or right edge: points to a fight that is out of view, and moves the camera there on a click. */
export function createFightMarker(controls: Controls): { element: HTMLElement; update(fights: readonly Point[], frontX: number): void } {
  const element = fromHtml(`
    <button class="fight" hidden>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3 6 12l9.5 9 2.5-2.6L11.3 12 18 5.6z"/></svg>
      <span>Fighting</span>
    </button>`);
  let target: Point | null = null;
  element.onclick = () => target && controls.lookAt(target.x, target.z);
  return {
    element,
    update(fights, frontX) {
      const fight = hiddenFight(fights, cameraCorners(controls.view, innerWidth / innerHeight), frontX);
      target = fight;
      element.hidden = !fight;
      if (fight) element.dataset.to = fight.to;
    },
  };
}
