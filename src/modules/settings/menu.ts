import type { Game } from '@contracts';
import { el, icon } from './dom';
import { ICONS } from './icons';
import { createKeysPage } from './keys-page';
import { SECTIONS } from './sections';

type Leaving = 'surrender' | 'leave';

const QUESTIONS: Record<Leaving, { title: string; text(hasTeam: boolean): string; yes: string }> = {
  surrender: {
    title: 'Surrender this match?',
    text: (hasTeam) =>
      hasTeam ? 'You stop playing. The other side wins once your whole team has surrendered.' : 'The other side wins right away.',
    yes: 'Surrender',
  },
  leave: { title: 'Leave this match?', text: () => 'You go back to the lobby, and cannot return to this match.', yes: 'Leave match' },
};

interface Page {
  id: string;
  name: string;
  picture: keyof typeof ICONS;
  element: HTMLElement;
  sync(): void;
}

export interface Menu {
  /** Call when a match starts or ends, because that changes what the menu offers. */
  matchChanged(): void;
}

/** The menu on Escape. The match goes on behind it. */
export function createMenu(game: Game, layer: HTMLElement): Menu {
  const { audio, controls, settings } = game;
  const isPlaying = (): boolean => {
    const { setup, localPlayerId } = game.session;
    return setup.players.some(({ id, control }) => id === localPlayerId && control === 'human');
  };
  const canSurrender = (): boolean => {
    const { winner, players } = game.simulation.state;
    return isPlaying() && !winner && !players.find(({ id }) => id === game.session.localPlayerId)?.surrendered;
  };
  const hasTeam = (): boolean => {
    const { players } = game.session.setup;
    const side = players.find(({ id }) => id === game.session.localPlayerId)?.side;
    return players.filter((player) => player.side === side).length > 1;
  };

  const keys = createKeysPage(controls, settings);
  const pages: Page[] = SECTIONS.map(({ id, name, icon: picture, rows }) => {
    const built = rows(settings);
    const reset = el('button', { type: 'button', className: 'quiet' }, 'Reset this page');
    reset.onclick = () => {
      // The keys have a page, and a reset, of their own.
      const { keys: changedKeys } = settings.current.controls;
      settings.reset(id);
      if (id === 'controls') settings.change('controls', { keys: changedKeys });
    };
    const element = el('div', {}, ...built.map((each) => each.element), el('div', { className: 'page-end' }, reset));
    return { id, name, picture, element, sync: () => built.forEach((each) => each.sync()) };
  });
  pages.splice(3, 0, { id: 'keys', name: 'Keys', picture: 'keys', element: keys.element, sync: keys.sync });

  const heading = el('h2', { id: 'menu-title' });
  const body = el('div', { className: 'body', id: 'menu-page' });
  body.setAttribute('role', 'tabpanel');
  body.setAttribute('aria-labelledby', 'menu-title');
  const tabs = pages.map((page, i) => {
    const tab = el('button', { type: 'button', data: { page: page.id } }, icon(ICONS[page.picture]), page.name);
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'menu-page');
    tab.onclick = () => show(i);
    return tab;
  });
  const tabList = el('div', { className: 'tabs' }, ...tabs);
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-orientation', 'vertical');
  tabList.onkeydown = (event) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    show((current + step + pages.length) % pages.length);
    tabs[current]!.focus();
  };

  const resume = el('button', { type: 'button', className: 'main' });
  const surrender = el('button', { type: 'button' }, 'Surrender');
  const leave = el('button', { type: 'button' }, 'Leave match');
  const exits = el('div', { className: 'exits' }, surrender, leave);
  const live = el('p', { className: 'live' }, '');
  const dialog = el(
    'dialog',
    { className: 'menu', tabIndex: -1 },
    el('nav', {}, resume, tabList, exits),
    el('div', { className: 'page' }, el('header', {}, heading, live), body),
  );
  dialog.setAttribute('aria-labelledby', 'menu-title');

  const button = el('button', { type: 'button', className: 'menu-button', title: 'Menu (Esc)' }, icon(ICONS.menu));
  button.setAttribute('aria-label', 'Menu');
  layer.append(button, dialog);

  let current = 0;
  let resumeInput: (() => void) | null = null;
  let resumeMatch: (() => void) | null = null;

  function show(index: number): void {
    keys.stop();
    current = index;
    const page = pages[index]!;
    heading.textContent = page.name;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    page.sync();
    body.replaceChildren(page.element);
    body.scrollTop = 0;
  }

  /** Surrendering and leaving cannot be taken back, so they ask first, in place of the page. */
  function ask(what: Leaving): void {
    keys.stop();
    const { title, text, yes } = QUESTIONS[what];
    heading.textContent = title;
    tabs.forEach((tab) => tab.setAttribute('aria-selected', 'false'));
    const confirm = el('button', { type: 'button', className: 'danger' }, yes);
    confirm.onclick = () => {
      close();
      if (what === 'leave') game.leaveMatch();
      else game.send({ type: 'surrender', playerId: game.session.localPlayerId });
    };
    const stay = el('button', { type: 'button', className: 'quiet' }, 'Keep playing');
    stay.onclick = close;
    body.replaceChildren(el('div', { className: 'question' }, el('p', {}, text(hasTeam())), el('div', {}, confirm, stay)));
    stay.focus();
  }

  function matchChanged(): void {
    const playing = isPlaying();
    resume.textContent = playing ? 'Resume' : 'Close';
    exits.hidden = !playing;
    dialog.classList.toggle('over-lobby', !playing);
    live.hidden = button.hidden = !playing;
    surrender.disabled = !canSurrender();
  }

  function open(): void {
    if (dialog.open) return;
    matchChanged();
    resumeInput = controls.suspend();
    // As in other strategy games, it only pauses when nobody else has to wait.
    resumeMatch = isPlaying() ? game.pause() : null;
    live.textContent = resumeMatch ? 'The match is paused.' : 'The match keeps going while this is open.';
    show(current);
    dialog.showModal();
    audio.play('ui-open');
    // Not a button, so that Space or Enter from the match presses nothing.
    dialog.focus();
  }

  function close(): void {
    if (!dialog.open) return;
    keys.stop();
    dialog.close();
    audio.play('ui-close');
    resumeInput?.();
    resumeInput = null;
    resumeMatch?.();
    resumeMatch = null;
    document.querySelector<HTMLElement>('canvas#game')?.focus({ preventScroll: true });
  }

  resume.onclick = close;
  surrender.onclick = () => ask('surrender');
  leave.onclick = () => ask('leave');
  button.onclick = open;
  // The controls module handles Escape, so that capturing a key can use it first.
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  // A press on the match beside the panel closes the menu.
  dialog.addEventListener('pointerdown', (event) => {
    if (event.target === dialog) close();
  });
  controls.on('menu', () => (dialog.open ? close() : open()));
  controls.onCancel(() => {
    if (!dialog.open) return false;
    close();
    return true;
  });
  const syncPage = () => dialog.open && pages[current]!.sync();
  settings.subscribe(syncPage);
  document.addEventListener('fullscreenchange', syncPage);

  matchChanged();
  return { matchChanged };
}
