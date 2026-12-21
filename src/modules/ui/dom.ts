/** Creates an element from HTML written in this module. Never pass it a player's text. */
export function fromHtml(html: string): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild as HTMLElement;
}

/** The descendant with this `data-part`. */
export function part<T extends Element = HTMLElement>(root: ParentNode, name: string): T {
  const found = root.querySelector<T>(`[data-part="${name}"]`);
  if (!found) throw new Error(`The HUD has no part called "${name}"`);
  return found;
}

/** Writes only when the text changed, because this runs every frame. */
export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** Moves a value towards a target at the same speed at any frame rate. */
export const approach = (from: number, to: number, perSecond: number, dt: number): number =>
  to + (from - to) * Math.exp(-perSecond * dt);
