import type { LightingRig, Renderer, VisualDef } from '@contracts';

/**
 * Shows visuals without a match, for looking at art.
 *
 *   ?view=gallery                     every visual, in a grid
 *   ?view=gallery&only=<id>           one visual, close up
 *   &heading=<degrees>&distance=<m>   turn it, and move the camera
 */
export function createGallery(
  visuals: ReadonlyMap<string, VisualDef>,
  renderer: Renderer,
  lighting: LightingRig,
  query: URLSearchParams,
): (time: number) => void {
  const only = query.get('only');
  if (only && !visuals.has(only)) throw new Error(`There is no visual called "${only}"`);
  // The ground is a full-field slab that would swallow the grid.
  const ids = only ? [only] : [...visuals.keys()].filter((id) => id !== 'field-ground').sort();
  const spacing = 9;
  const columns = Math.ceil(Math.sqrt(ids.length * 1.8));
  const rows = Math.ceil(ids.length / columns);
  const heading = (Number(query.get('heading') ?? 25) * Math.PI) / 180;
  const closeUp = only && visuals.get(only)?.kind !== 'building' ? 7 : 20;
  const distance = Number(query.get('distance') ?? (only ? closeUp : Math.max(columns, rows * 2) * spacing));

  const caption = document.createElement('p');
  caption.textContent = ids.join('  ·  ');
  caption.style.margin = '12px';
  const layer = document.createElement('div');
  layer.append(caption);
  document.querySelector('#overlays')?.append(layer);

  return (time) => {
    ids.forEach((visual, index) => {
      const x = ((index % columns) - (columns - 1) / 2) * spacing;
      const z = (Math.floor(index / columns) - (rows - 1) / 2) * spacing;
      renderer.scene.draw({ visual, position: only ? [0, 0, 0] : [x, 0, z], heading });
    });
    const height = only ? distance * 0.12 : 0;
    renderer.render(
      { eye: [0, height + distance * 0.55, distance * 0.83], target: [0, height, 0], fovY: 0.6 },
      { ...lighting.update(time), fogDensity: 0 },
    );
  };
}
