import type { Game } from '@contracts';
import { createButton, fromHtml, part, setHtml, setText } from './dom';
import { GOLD, actionIcon, roleIcon } from './icons';
import type { SelectionView } from './view';

const ACTION_COUNT = 4;

/** Bottom right: what is selected, and what you can tell it to do. */
export function createSelectionCard(game: Game) {
  const { controls } = game;
  const element = fromHtml(`
    <section class="selection plate" aria-label="Selection" hidden>
      <div class="tooltip" data-part="tooltip" role="tooltip" hidden></div>
      <div class="info">
        <span data-part="icon"></span>
        <div class="facts">
          <h2><span data-part="title"></span><span class="level" data-part="level"></span><small data-part="owner"></small></h2>
          <div class="health"><i data-part="health"></i><span data-part="hp"></span></div>
          <div data-part="lines"></div>
          <div class="groups" data-part="groups"></div>
        </div>
      </div>
      <div class="actions" data-part="actions"></div>
    </section>`);
  let view: SelectionView | null = null;
  let hovered: number | null = null;

  // The buttons stay the same elements, so that a click is never lost to an update.
  const buttons = Array.from({ length: ACTION_COUNT }, (_, i) => {
    const button = createButton('action', '<kbd data-part="key"></kbd><span data-part="glyph"></span><span class="name" data-part="label"></span><span class="price" data-part="price"></span>', () => {
      const action = view?.actions[i];
      if (action && !action.disabled) controls.trigger(action.id);
    });
    button.addEventListener('pointerenter', () => (hovered = i));
    button.addEventListener('pointerleave', () => (hovered = null));
    return button;
  });
  part(element, 'actions').append(...buttons);

  part(element, 'groups').addEventListener('click', (event) => {
    const chip = (event.target as Element).closest<HTMLElement>('[data-type]');
    const group = view?.groups.find(({ type }) => type === chip?.dataset.type);
    if (group) controls.select(group.ids);
  });
  part(element, 'groups').addEventListener('pointerdown', (event) => event.preventDefault());

  return {
    element,
    update(next: SelectionView | null, ownerName: string): void {
      view = next;
      element.hidden = !next;
      if (!next) {
        hovered = null;
        return;
      }
      const { side, role, hp, maxHp, level, maxLevel, lines, groups, actions } = next;
      const many = groups.length > 0;
      element.classList.toggle('many', many);
      setHtml(part(element, 'icon'), many ? '' : roleIcon(side, role));
      setText(part(element, 'title'), next.title);
      setText(part(element, 'owner'), ownerName);
      setHtml(
        part(element, 'level'),
        level === null ? '' : Array.from({ length: maxLevel }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join(''),
      );
      part(element, 'level').title = level === null ? '' : `Level ${level} of ${maxLevel}`;
      const share = maxHp > 0 ? hp / maxHp : 0;
      part(element, 'health').style.width = `${(share * 100).toFixed(1)}%`;
      part(element, 'health').classList.toggle('low', share < 0.35);
      setText(part(element, 'hp'), `${Math.ceil(hp)} / ${Math.ceil(maxHp)}`);
      setHtml(part(element, 'lines'), lines.map((line) => `<p>${line}</p>`).join(''));
      setHtml(
        part(element, 'groups'),
        groups.map((group) =>
          `<button type="button" tabindex="-1" data-type="${group.type}" class="${group.active && groups.length > 1 ? 'on' : ''}"
             aria-label="${group.ids.length} ${group.name}">${roleIcon(group.side, group.role)}<b>${group.ids.length}</b></button>`).join(''),
      );

      part(element, 'actions').hidden = !actions.length;
      buttons.forEach((button, i) => {
        const action = actions[i];
        button.hidden = !action;
        if (!action) return;
        button.classList.toggle('disabled', action.disabled);
        button.classList.toggle('placing', controls.mode.type === action.id);
        setText(part(button, 'key'), controls.keyLabel(controls.keysOf(action.id)[0] ?? ''));
        setHtml(part(button, 'glyph'), actionIcon(action.id));
        setText(part(button, 'label'), action.label);
        setHtml(part(button, 'price'), action.gold === null ? '' : `${GOLD}<b>${action.gold > 0 ? '+' : ''}${Math.abs(action.gold)}</b>`);
      });
      const tooltip = part(element, 'tooltip');
      const help = hovered === null ? undefined : actions[hovered]?.help;
      tooltip.hidden = !help;
      if (help) setHtml(tooltip, `<p>${help}</p>`);
    },
  };
}
