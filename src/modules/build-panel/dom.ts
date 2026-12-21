/** Creates an element from HTML written in this module. Never pass it a player's text. */
export function fromHtml(html: string): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild as HTMLElement;
}

/** The descendant with this `data-part`. */
export function part(root: ParentNode, name: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(`[data-part="${name}"]`);
  if (!found) throw new Error(`The building panel has no part called "${name}"`);
  return found;
}

/** These write only what changed, because they run every frame. */
export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

const written = new WeakMap<Element, string>();
export function setHtml(element: Element, html: string): void {
  if (written.get(element) === html) return;
  written.set(element, html);
  element.innerHTML = html;
}

/** A button that never takes the keyboard from the game: a focused button would answer to Space and Enter. */
export function createButton(className: string, html: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.tabIndex = -1;
  button.innerHTML = html;
  button.addEventListener('pointerdown', (event) => event.preventDefault());
  button.addEventListener('click', onClick);
  return button;
}
