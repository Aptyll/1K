import { el } from './dom';

const WINDOW_SECONDS = 0.5;

/** A small readout in the corner. Returns a function to call each frame. */
export function createFrameRate(layer: HTMLElement): (dt: number, visible: boolean) => void {
  const text = el('p', { className: 'frame-rate', hidden: true });
  layer.append(text);
  let frames = 0;
  let seconds = 0;
  return (dt, visible) => {
    if (text.hidden === visible) text.hidden = !visible;
    frames++;
    seconds += dt;
    if (seconds < WINDOW_SECONDS) return;
    if (visible) text.textContent = `${Math.round(frames / seconds)} fps`;
    frames = seconds = 0;
  };
}
