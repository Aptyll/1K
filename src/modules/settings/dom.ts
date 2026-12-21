type Child = Node | string;

/** Creates an element. Text always goes in as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { data?: Record<string, string> } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const { data, ...rest } = props;
  const element = Object.assign(document.createElement(tag), rest) as HTMLElementTagNameMap[K];
  Object.assign(element.dataset, data);
  element.append(...children);
  return element;
}

/** An icon from icons.ts. Decoration only, so screen readers skip it. */
export function icon(paths: string): HTMLElement {
  const holder = el('i', { ariaHidden: 'true' });
  holder.innerHTML = `<svg viewBox="0 0 24 24">${paths}</svg>`;
  return holder;
}
