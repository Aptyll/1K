/** Averages over this many seconds. */
const WINDOW = 0.5;

/**
 * Shows speed in a corner. "Script" is the time our own code takes per frame on
 * the processor; the graphics card's share only shows in the frame rate.
 */
export function createStats(layer: HTMLElement): (dt: number, scriptMs: number, unitCount: number) => void {
  const playableAt = performance.now();
  const text = document.createElement('p');
  text.id = 'stats';
  text.style.cssText = 'position:absolute;right:12px;bottom:0;font:13px ui-monospace,monospace;text-shadow:0 1px 2px #000';
  layer.append(text);
  let frames = 0;
  let seconds = 0;
  let script = 0;
  return (dt, scriptMs, unitCount) => {
    frames++;
    seconds += dt;
    script += scriptMs;
    if (seconds < WINDOW) return;
    text.textContent =
      `${Math.round(frames / seconds)} fps · script ${(script / frames).toFixed(1)} ms · ` +
      `${unitCount} units · playable after ${(playableAt / 1000).toFixed(2)} s`;
    frames = seconds = script = 0;
  };
}
