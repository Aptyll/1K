import type { Projection, Rect, Target } from './picking';

const BAR_HEIGHT = 5;

export interface OverlayState {
  projection: Projection;
  targets: Iterable<Target>;
  showsHealth(target: Target): boolean;
  box: Rect | null;
  ownColor: string;
  enemyColor: string;
}

/** Draws the selection box and health bars over the field. */
export function createOverlay(layer: HTMLElement): (state: OverlayState) => void {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;height:100%;pointer-events:none';
  layer.append(canvas);
  const context = canvas.getContext('2d')!;

  return ({ projection, targets, showsHealth, box, ownColor, enemyColor }) => {
    const [width, height] = [Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio)];
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    context.clearRect(0, 0, innerWidth, innerHeight);

    for (const target of targets) {
      if (target.health === null || !showsHealth(target)) continue;
      const top = projection.toScreen([target.x, target.height + 0.4, target.z]);
      if (!top || top.x < -50 || top.x > innerWidth + 50) continue;
      const length = Math.max(22, target.radius * 2.2 * top.scale);
      const [x, y] = [Math.round(top.x - length / 2), Math.round(top.y - BAR_HEIGHT)];
      context.fillStyle = '#0b0d11d9';
      context.fillRect(x - 1, y - 1, length + 2, BAR_HEIGHT + 2);
      context.fillStyle = target.friendly ? ownColor : enemyColor;
      context.fillRect(x, y, length * Math.max(0, target.health), BAR_HEIGHT);
    }

    if (box) {
      const [w, h] = [box.right - box.left, box.bottom - box.top];
      context.fillStyle = ownColor;
      context.globalAlpha = 0.12;
      context.fillRect(box.left, box.top, w, h);
      context.globalAlpha = 1;
      context.strokeStyle = ownColor;
      context.lineWidth = 1.5;
      context.strokeRect(box.left, box.top, w, h);
    }
  };
}
