import type { ClipName, LightingRig, Renderer, VisualDef } from '@contracts';

/** As long as the field, so they would swallow the grid. */
const LAND_SLABS = ['field-bridge', 'field-gorge', 'field-meadow', 'field-road'];

/**
 * Shows visuals without a match, for looking at art.
 *
 *   ?view=gallery                     every visual, in a grid
 *   ?view=gallery&only=<id>           one visual, close up
 *   &heading=<degrees>&distance=<m>   turn it, and move the camera
 *   &clip=<name>&at=<seconds>         play a clip, or freeze it at one moment
 */
export function createGallery(
  visuals: ReadonlyMap<string, VisualDef>,
  renderer: Renderer,
  lighting: LightingRig,
  query: URLSearchParams,
): (time: number) => void {
  const only = query.get('only');
  if (only && !visuals.has(only)) throw new Error(`There is no visual called "${only}"`);
  const ids = only ? [only] : [...visuals.keys()].filter((id) => !LAND_SLABS.includes(id)).sort();
  const spacing = 9;
  const columns = Math.ceil(Math.sqrt(ids.length * 1.8));
  const rows = Math.ceil(ids.length / columns);
  const heading = (Number(query.get('heading') ?? 25) * Math.PI) / 180;
  const closeUp = only && visuals.get(only)?.kind !== 'building' ? 7 : 20;
  const distance = Number(query.get('distance') ?? (only ? closeUp : Math.max(columns, rows * 2) * spacing));

  const clip = query.get('clip') as ClipName | null;
  const at = query.get('at');

  const caption = document.createElement('p');
  caption.textContent = ids.join('  ·  ');
  caption.style.margin = '12px';
  const layer = document.createElement('div');
  layer.append(caption);
  document.querySelector('#overlays')?.append(layer);

  /** Starts a clip that plays once again after a short hold on its last pose. */
  const replayed = (time: number, visual: string, name: ClipName): number =>
    name === 'idle' || name === 'move' ? time : time % ((renderer.scene.clipLength(visual, name) ?? 0) + 0.6);

  return (time) => {
    ids.forEach((visual, index) => {
      const x = ((index % columns) - (columns - 1) / 2) * spacing;
      const z = (Math.floor(index / columns) - (rows - 1) / 2) * spacing;
      renderer.scene.draw({
        visual,
        position: only ? [0, 0, 0] : [x, 0, z],
        heading,
        ...(clip && { clip: { name: clip, seconds: at === null ? replayed(time, visual, clip) : Number(at) } }),
      });
    });
    const height = only ? distance * 0.12 : 0;
    renderer.render(
      { eye: [0, height + distance * 0.55, distance * 0.83], target: [0, height, 0], fovY: 0.6 },
      { ...lighting.update(time), fogDensity: 0 },
    );
  };
}
