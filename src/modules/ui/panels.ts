import { lobbyRules } from '@contracts';
import type { Difficulty } from '@contracts';
import { createBorderChart } from './border-chart';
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

/** Under the scoreboard: one warning or hint at a time. */
export function createNotice(): Panel {
  const element = fromHtml('<p class="notice" role="status"><span data-part="text"></span><small data-part="detail"></small></p>');
  const text = part(element, 'text');
  const detail = part(element, 'detail');
  return {
    element,
    update({ notice }) {
      setText(text, notice?.text ?? '');
      setText(detail, notice?.detail ?? '');
      element.dataset.kind = notice?.kind ?? '';
    },
  };
}

const FACTS = [['goldSpent', 'Gold spent'], ['goldLeft', 'Gold unspent'], ['unitsLost', 'Units lost']] as const;

/** Across the middle once the match is over: who won, why, and what to do next. */
export function createResult(playAgain: (difficulty?: Difficulty) => void, leave: () => void): Panel {
  const element = fromHtml(`
    <section class="result" role="status" hidden>
      <header><span class="sigil" data-part="sigil"></span><h1 data-part="title"></h1></header>
      <p data-part="ending"></p>
      <p class="reason" data-part="reason"></p>
      <div class="story" data-part="story">
        <table>
          <thead><tr><td></td><th data-part="you"></th><th data-part="them"></th></tr></thead>
          <tbody>${FACTS.map(([id, name]) => `<tr><th>${name}</th><td data-part="you-${id}"></td><td data-part="them-${id}"></td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="next">
        <button data-part="again">Play again</button>
        <button data-part="harder" class="plain"></button>
        <button data-part="leave" class="plain">Back to lobby</button>
      </div>
    </section>`);
  part(element, 'again').onclick = () => playAgain();
  const step = part(element, 'harder');
  part(element, 'leave').onclick = leave;
  const chart = createBorderChart();
  part(element, 'story').append(chart.element);
  const enemyOf = { robots: 'nature', nature: 'robots' } as const;
  let shown: HudView['winner'] = null;
  return {
    element,
    update({ winner, localSide, clock, sides, harder, story }) {
      if (winner === shown) return;
      shown = winner;
      element.hidden = !winner;
      if (!winner) return;
      const stepsUp = winner === localSide && harder !== null;
      step.hidden = !stepsUp;
      if (stepsUp) {
        setText(step, `Try ${lobbyRules.DIFFICULTIES[harder]}`);
        step.onclick = () => playAgain(harder);
      }
      setText(part(element, 'reason'), story?.reason ?? '');
      part(element, 'story').hidden = !story;
      if (story) {
        chart.draw(story, localSide);
        for (const [column, side, name] of [['you', localSide, 'You'], ['them', enemyOf[localSide], 'Enemy']] as const) {
          const head = part(element, column);
          head.innerHTML = `<span class="sigil" data-side="${side}">${SIGIL[side]}</span>${sides[side].names.length > 1 && column === 'you' ? 'Your team' : name}`;
          for (const [id] of FACTS) setText(part(element, `${column}-${id}`), number.format(story.facts[side][id]));
        }
      }
      const sigil = part(element, 'sigil');
      sigil.hidden = winner === 'draw';
      if (winner === 'draw') {
        setText(part(element, 'title'), 'Draw');
        setText(part(element, 'ending'), 'Neither side came out ahead');
        return;
      }
      sigil.dataset.side = winner;
      sigil.innerHTML = SIGIL[winner];
      setText(part(element, 'title'), winner === localSide ? 'Victory' : 'Defeat');
      const [loser, name] = winner === 'robots' ? (['nature', 'nature'] as const) : (['robots', 'robot'] as const);
      const ending =
        sides[loser].shields === 0
          ? `The ${name} core fell with ${formatTime(clock)} left`
          : clock > 0
            ? `The ${name} side gave up with ${formatTime(clock)} left`
            : `${winner === 'robots' ? 'Robots' : 'Nature'} had more shields or land when time ran out`;
      setText(part(element, 'ending'), ending);
    },
  };
}
