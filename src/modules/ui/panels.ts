import { fromHtml, part, setText } from './dom';
import { GOLD, SIGIL } from './icons';
import { formatTime } from './match-view';
import type { HudView } from './match-view';

interface Panel {
  element: HTMLElement;
  update(view: HudView): void;
}

const number = new Intl.NumberFormat('en-US');

/** Top right: gold and how fast it comes in. */
export function createWallet(): Panel {
  const element = fromHtml(`
    <section class="wallet plate" aria-label="Your gold">
      <span class="gold">${GOLD}</span>
      <strong data-part="gold"></strong>
      <span class="income" data-part="income"></span>
    </section>`);
  const gold = part(element, 'gold');
  const income = part(element, 'income');
  return {
    element,
    update(view) {
      setText(gold, number.format(view.gold));
      setText(income, `+${number.format(Math.round(view.income))} / ${view.incomePer}`);
    },
  };
}

/** Top left: teammates and their gold. Hidden when there are none. */
export function createTeam(): Panel {
  const element = fromHtml('<section class="team plate" aria-label="Teammates" hidden></section>');
  let rows = new Map<string, HTMLElement>();
  return {
    element,
    update({ teammates, localSide }) {
      if (teammates.length !== rows.size || teammates.some(({ id }) => !rows.has(id))) {
        rows = new Map(
          teammates.map(({ id, name }) => {
            const row = fromHtml(`
              <div><span class="sigil" data-side="${localSide}">${SIGIL[localSide]}</span>
                <span class="name" data-part="name"></span>
                <span class="gold">${GOLD}</span><strong data-part="gold"></strong></div>`);
            setText(part(row, 'name'), name);
            return [id, row];
          }),
        );
        element.replaceChildren(...rows.values());
        element.hidden = rows.size === 0;
      }
      for (const { id, gold } of teammates) setText(part(rows.get(id)!, 'gold'), number.format(gold));
    },
  };
}

/** Under the scoreboard: the one warning that cannot wait. */
export function createAlert(): Panel {
  const element = fromHtml('<p class="alert" role="status"></p>');
  return {
    element,
    update({ coreUnderAttack }) {
      setText(element, coreUnderAttack ? 'Your core is under attack' : '');
    },
  };
}

/** Across the middle once the match is over. */
export function createResult(): Panel {
  const element = fromHtml(`
    <section class="result" role="status" hidden>
      <span class="sigil" data-part="sigil"></span>
      <h1 data-part="title"></h1>
      <p data-part="reason"></p>
    </section>`);
  let shown: HudView['winner'] = null;
  return {
    element,
    update({ winner, localSide, played, clock, sides }) {
      if (winner === shown) return;
      shown = winner;
      element.hidden = !winner;
      if (!winner) return;
      const sigil = part(element, 'sigil');
      sigil.hidden = winner === 'draw';
      if (winner === 'draw') {
        setText(part(element, 'title'), 'Draw');
        setText(part(element, 'reason'), 'Neither side came out ahead');
        return;
      }
      sigil.dataset.side = winner;
      sigil.innerHTML = SIGIL[winner];
      setText(part(element, 'title'), winner === localSide ? 'Victory' : 'Defeat');
      const [loser, name] = winner === 'robots' ? (['nature', 'nature'] as const) : (['robots', 'robot'] as const);
      const reason =
        sides[loser].shields === 0
          ? `The ${name} core fell at ${formatTime(played)}`
          : clock > 0
            ? `The ${name} side gave up at ${formatTime(played)}`
            : `${winner === 'robots' ? 'Robots' : 'Nature'} had more shields or land when time ran out`;
      setText(part(element, 'reason'), reason);
    },
  };
}
