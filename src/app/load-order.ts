import type { VisualDef } from '@contracts';

/** Models to load, in groups. The match starts after the first group, and each later one waits for the one before. */
export function loadOrder(visuals: readonly VisualDef[]): VisualDef[][] {
  const inMatches = visuals.filter((visual) => !visual.galleryOnly);
  // Placeholders made of parts need no download, so they are ready at once.
  const isFirst = (visual: VisualDef) => visual.early || 'parts' in visual;
  const later = inMatches.filter((visual) => !isFirst(visual));
  // A missing unit or building shows as a plain stand-in, which looks worse than a missing effect.
  const isActor = ({ kind }: VisualDef) => kind === 'unit' || kind === 'building';
  return [inMatches.filter(isFirst), later.filter(isActor), later.filter((visual) => !isActor(visual))];
}
