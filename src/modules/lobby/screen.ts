import { lobbyRules as rules } from '@contracts';
import type { Difficulty, Side } from '@contracts';
import type { Person, Platform, PlatformListener } from './platform';
import { rememberDifficulty } from './profile';
import markup from './screen.html?raw';
import './screen.css';

const SIDE_NAME: Record<Side, string> = { robots: 'Robots', nature: 'Nature' };
const AVATAR_COLOURS = [
  ['#ff7a52', '#5b1d2e'], ['#c8f04a', '#1f5138'], ['#ffd9a0', '#7a3b52'], ['#7fd6cf', '#1d4f63'], ['#f59bc0', '#4a2560'],
] as const;

const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** `action` is a name in `actions` below, with an optional value after a colon. */
const button = (action: string, label: string, more = ''): string =>
  `<button data-do="${esc(action)}" ${more}>${esc(label)}</button>`;

/** Everyone gets a small pattern of their own as an avatar. */
function face({ id, state }: Person): string {
  const n = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
  const [front, back] = AVATAR_COLOURS[n % AVATAR_COLOURS.length]!;
  const cells = Array.from({ length: 12 }, (_, i) => {
    const [x, y] = [i % 3, i >> 2];
    return (n >> i) & 1 ? `<path d="M${x} ${y}h1v1h-1zM${4 - x} ${y}h1v1h-1z"/>` : '';
  }).join('');
  return `<div class="face"><svg viewBox="-.5 -.5 6 5" width="40" height="40" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:${back}"><g fill="${front}">${cells}</g></svg><i class="${state}"></i></div>`;
}

function activity(p: Person): string {
  if (p.where === 'here') return 'In your lobby';
  if (p.state === 'offline') return 'Offline';
  if (p.where === 'lobby') return '2v2 lobby, seat open';
  if (p.where === 'match') return `In a match, ${p.minutes ?? 0} min`;
  return p.state === 'away' ? 'Away' : 'Online';
}

export interface LobbyScreen {
  setOpen(open: boolean): void;
  /** Offers the lobby during a match, to somebody who has not seen the Escape menu yet. */
  showLobbyButton(show: boolean): void;
  showSettingsButton(show: boolean): void;
  /** After the first win: computer players left on easy move up to normal. */
  stepUp(): void;
  /** Closes what Escape should close first. False if there was nothing. */
  cancel(): boolean;
}

/** Rebuilds everything on screen from the platform whenever something changes. */
export function createScreen(
  layer: HTMLElement,
  platform: Platform,
  on: { matchStarting: PlatformListener['matchStarting']; back(): void; settings(): void },
): LobbyScreen {
  layer.innerHTML = markup;
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
    const element = layer.querySelector<T>(`#lobby-${id}`);
    if (!element) throw new Error(`screen.html has no #lobby-${id}`);
    return element;
  };
  const search = $<HTMLInputElement>('search');
  let tab: 'friends' | 'recent' = 'friends';
  /** The seat the next invite is for, or -1 for any. */
  let inviteSeat = -1;
  let quitTimer = 0;
  const drawn = new WeakMap<HTMLElement, string>();

  const isHost = () => platform.lobby.hostId === platform.me.id;
  const amReady = () => rules.players(platform.lobby).some((p) => p.id === platform.me.id && p.ready);

  /** Replaces a block of buttons without losing keyboard focus. */
  function fill(element: HTMLElement, html: string): void {
    // Leaving it alone also keeps an open choice open while somebody else does something.
    if (drawn.get(element) === html) return;
    drawn.set(element, html);
    const active = document.activeElement;
    const key = active instanceof HTMLElement && element.contains(active) ? active.dataset.do : undefined;
    element.innerHTML = html;
    if (key) [...element.querySelectorAll<HTMLElement>('[data-do]')].find((b) => b.dataset.do === key)?.focus();
  }

  function personActions(p: Person): string {
    if (p.friend === 'asks') return button(`befriend:${p.id}`, 'Accept', 'class="go"') + button(`ignore:${p.id}`, 'Ignore');
    if (p.friend === 'sent') return button('', 'Request sent', 'disabled');
    if (p.friend === 'no') return button(`befriend:${p.id}`, 'Add friend');
    if (p.state === 'offline' || p.where === 'here') return '';
    const join = p.where === 'lobby' && inviteSeat < 0
      ? button(`join:${p.id}`, 'Join', `class="go" aria-label="Join ${esc(p.name)}'s lobby"`)
      : '';
    if (p.invited) return join + button('', 'Invited', 'disabled');
    if (!rules.openSeats(platform.lobby).length) return join;
    return join + button(`invite:${p.id}`, 'Invite', `aria-label="Invite ${esc(p.name)}"`);
  }

  function personRow(p: Person): string {
    const about = p.friend === 'asks' ? 'Wants to be your friend' : tab === 'recent' ? (p.met ?? '') : activity(p);
    return `<div class="person ${p.state === 'offline' ? 'off' : ''}">${face(p)}<div class="about"><strong>${esc(p.name)}</strong><small>${esc(about)}</small></div>${personActions(p)}</div>`;
  }

  function drawPeople(): void {
    const requests = platform.requests();
    const tabs = { friends: requests.length ? `Friends (${requests.length} new)` : 'Friends', recent: 'Recent' };
    fill($('tabs'), Object.entries(tabs).map(([id, label]) => button(`tab:${id}`, label, `aria-pressed="${tab === id}"`)).join(''));
    search.hidden = tab === 'recent';

    const seat = platform.lobby.seats[inviteSeat];
    fill($('target'), seat ? `Pick a friend for the ${SIDE_NAME[seat.side]} side${button('untarget', 'Cancel')}` : '');

    if (tab === 'recent') {
      fill($('list'), `<h3>People you just played with</h3>${platform.recent().map(personRow).join('')}`);
      return;
    }
    const wanted = search.value.trim().toLowerCase();
    const friends = platform.friends().filter((p) => p.name.toLowerCase().includes(wanted));
    const online = friends.filter((p) => p.state !== 'offline');
    const inGame = (p: Person) => ['here', 'lobby', 'match'].includes(p.where);
    const groups: [string, Person[]][] = [
      ['Friend requests', wanted ? [] : requests],
      ['In this game', online.filter(inGame)],
      ['Online', online.filter((p) => !inGame(p))],
      ['Offline', friends.filter((p) => p.state === 'offline')],
    ];
    const html = groups
      .filter(([, people]) => people.length)
      .map(([name, people]) => `<h3>${name} (${people.length})</h3>${people.map(personRow).join('')}`)
      .join('');
    fill($('list'), html || `<p class="empty">No friend matches "${esc(search.value.trim())}".</p>`);
  }

  /** How well the computer plays a seat, for the host to change. */
  function difficultyChoice(seat: rules.Seat, i: number): string {
    if (!isHost()) return rules.DIFFICULTIES[seat.difficulty];
    const options = Object.entries(rules.DIFFICULTIES).map(([id, label]) =>
      `<option value="${id}" ${id === seat.difficulty ? 'selected' : ''}>${label}</option>`);
    return `<select data-do="difficulty:${i}" aria-label="How hard the computer plays on the ${SIDE_NAME[seat.side]} side">${options.join('')}</select>`;
  }

  function seatCard(seat: rules.Seat, i: number): string {
    const { lobby, me } = platform;
    const side = SIDE_NAME[seat.side];
    if (seat.computer) return `<div class="seat"><strong>Computer</strong><span class="computer">Your opponent ${difficultyChoice(seat, i)}</span></div>`;
    if (!seat.player) {
      return `<div class="seat"><strong>Open seat</strong><span class="computer">Or computer ${difficultyChoice(seat, i)}</span><div class="pair">${button(`seat:${i}`, 'Invite', `aria-label="Invite a friend to the ${side} side"`)}${button(`move:${i}`, 'Sit here')}</div></div>`;
    }
    const { id, name, ready } = seat.player;
    const status = id === lobby.hostId ? '<span>Host</span>' : ready ? '<span class="yes">Ready</span>' : '<span>Not ready yet</span>';
    const remove = isHost() && id !== me.id
      ? `<div class="pair">${button(`remove:${id}`, 'Remove', `aria-label="Remove ${esc(name)}"`)}</div>`
      : '';
    return `<div class="seat"><strong>${esc(name)}</strong>${status}${remove}</div>`;
  }

  function drawLobby(): void {
    const { lobby } = platform;
    const everyone = rules.players(lobby);
    const host = everyone.find((p) => p.id === lobby.hostId)?.name ?? '';
    const alone = everyone.length === 1;
    $('title').textContent = isHost() ? 'Your lobby' : `${host}'s lobby`;
    $('mode-note').textContent = rules.MODES[lobby.mode].note;
    $('leave').hidden = isHost() && alone;
    fill($('modes'), Object.entries(rules.MODES).map(([id, { label }]) =>
      button(`mode:${id}`, label, `aria-pressed="${lobby.mode === id}" ${isHost() ? '' : 'disabled'}`)).join(''));
    fill($('seats'), (['robots', 'nature'] as const).map((side) =>
      `<div class="team ${side}"><h2>${SIDE_NAME[side]}</h2>${lobby.seats.map((s, i) => (s.side === side ? seatCard(s, i) : '')).join('')}</div>`).join(''));

    const online = platform.connection === 'online';
    $('code').textContent = online ? `${lobby.code.slice(0, 3)} ${lobby.code.slice(3)}` : '--- ---';
    $('copy').hidden = !online;
    const access = $<HTMLSelectElement>('access');
    access.value = lobby.access;
    access.disabled = !isHost();
    // Until there are friends or a list of open lobbies, the link is the only way in.
    access.hidden = !platform.hasFriends;
    $('access-note').textContent = online ? (platform.hasFriends ? rules.ACCESS[lobby.access].note : 'Anyone with the link or code can join.')
      : platform.connection === 'connecting' ? 'Connecting...'
      : 'No connection. You can still play against the computer.';

    const waiting = rules.waitingOn(lobby).map((p) => p.name);
    if (isHost()) {
      const note = waiting.length ? `Waiting for ${waiting.join(' and ')}`
        : alone ? 'Start now against the computer, or invite friends' : 'Everyone is ready';
      fill($('go'), `<p>${esc(note)}</p>${button('start', 'Start match', `class="go" ${waiting.length ? 'disabled' : ''}`)}`);
    } else {
      const ready = amReady();
      const note = ready ? `${host} starts the match` : 'Press ready when you are set';
      fill($('go'), `<p>${esc(note)}</p>${button('ready', ready ? 'Not ready' : 'Ready', ready ? '' : 'class="go"')}`);
    }
    $('lines').innerHTML = platform.chat.slice(-4).map((c) => `<div><b>${esc(c.name)}</b> ${esc(c.text)}</div>`).join('');
  }

  function draw(): void {
    if (!rules.openSeats(platform.lobby).includes(inviteSeat)) inviteSeat = -1;
    drawLobby();
    drawPeople();
  }

  function toast(text: string, choices: [label: string, act?: () => void][] = []): void {
    const box = document.createElement('div');
    box.className = 'toast';
    box.append(text);
    if (choices.length) {
      const pair = document.createElement('div');
      pair.className = 'pair';
      for (const [label, act] of choices) {
        const choice = document.createElement('button');
        choice.textContent = label;
        choice.onclick = () => {
          box.remove();
          act?.();
        };
        pair.append(choice);
      }
      box.append(pair);
    }
    const toasts = $('toasts');
    toasts.append(box);
    while (toasts.children.length > 3) toasts.firstElementChild?.remove();
    window.setTimeout(() => box.remove(), choices.length ? 20_000 : 4000);
  }

  async function copy(text: string, from: HTMLElement): Promise<void> {
    const label = from.textContent;
    const copied = await navigator.clipboard.writeText(text).then(() => true, () => false);
    from.textContent = copied ? 'Copied' : 'Copy failed';
    // A second click while it says so would otherwise keep that text as the label.
    from.setAttribute('disabled', '');
    window.setTimeout(() => {
      from.textContent = label;
      from.removeAttribute('disabled');
    }, 1600);
  }

  const resetQuit = () => {
    window.clearTimeout(quitTimer);
    quitTimer = 0;
    $('quit').textContent = 'Lobby';
  };

  const actions: Record<string, (value: string) => void> = {
    mode: (id) => platform.setMode(id as rules.Mode),
    move: (seat) => platform.move(Number(seat)),
    remove: (id) => platform.removePlayer(id),
    start: () => platform.startMatch(),
    ready: () => platform.setReady(!amReady()),
    join: (id) => platform.joinFriend(id),
    ignore: (id) => platform.ignoreRequest(id),
    invite: (id) => {
      const seat = inviteSeat;
      inviteSeat = -1;
      platform.invite(id, seat);
    },
    befriend: (id) => platform.addFriend(id),
    tab: (id) => {
      tab = id === 'recent' ? 'recent' : 'friends';
      drawPeople();
    },
    untarget: () => {
      inviteSeat = -1;
      drawPeople();
    },
    seat: (i) => {
      if (!platform.hasFriends) {
        void copy(rules.inviteLink(location.href, platform.lobby.code), $('copy'));
        return toast('Send the invite link to a friend. It is on your clipboard.');
      }
      inviteSeat = Number(i);
      tab = 'friends';
      search.value = '';
      drawPeople();
      $('people').scrollIntoView({ block: 'nearest' });
      search.focus({ preventScroll: true });
    },
    back: () => on.back(),
    // Asks once more, because leaving ends the match.
    settings: () => on.settings(),
    quit: () => {
      if (quitTimer) return on.back();
      $('quit').textContent = 'Leave this match?';
      quitTimer = window.setTimeout(resetQuit, 3000);
    },
  };

  layer.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-do]') : null;
    const [name = '', value = ''] = target?.dataset.do?.split(':') ?? [];
    actions[name]?.(value);
  });
  layer.addEventListener('change', (event) => {
    const { target } = event;
    if (!(target instanceof HTMLSelectElement) || !target.dataset.do?.startsWith('difficulty:')) return;
    const difficulty = target.value as Difficulty;
    rememberDifficulty(difficulty);
    platform.setDifficulty(Number(target.dataset.do.split(':')[1]), difficulty);
  });
  // Typing in the lobby must not reach the game's own keys, which listen on the window.
  layer.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement && event.key !== 'Escape') event.stopPropagation();
  });

  function onSubmit(form: string, input: string, submit: (text: string, field: HTMLInputElement) => void): void {
    $(form).addEventListener('submit', (event) => {
      event.preventDefault();
      const field = $<HTMLInputElement>(input);
      submit(field.value, field);
    });
  }
  onSubmit('chat-form', 'chat-text', (text, field) => {
    platform.sendChat(text);
    field.value = '';
  });
  onSubmit('join-form', 'join-text', (text, field) => {
    const error = platform.joinCode(text);
    $('join-error').textContent = error;
    if (!error) field.value = '';
  });
  onSubmit('code-form', 'friend-text', (text, field) => {
    const found = platform.findByFriendCode(text);
    $('friend-error').textContent = 'error' in found ? found.error : '';
    if ('error' in found) return;
    field.value = '';
    $<HTMLDialogElement>('add-box').close();
    const { person } = found;
    if (person.friend === 'yes') toast(`You and ${person.name} are already friends.`);
    else if (person.friend === 'sent') toast(`You already sent ${person.name} a request.`);
    else platform.addFriend(person.id);
    if (person.friend === 'no') toast(`Request sent to ${person.name}.`);
  });

  const access = $<HTMLSelectElement>('access');
  access.innerHTML = Object.entries(rules.ACCESS).map(([id, { label }]) => `<option value="${id}">${label}</option>`).join('');
  access.onchange = () => platform.setAccess(access.value as rules.Access);
  search.oninput = drawPeople;
  $('join-text').oninput = () => ($('join-error').textContent = '');
  $('leave').onclick = () => platform.leaveLobby();
  $('copy').onclick = () => void copy(rules.inviteLink(location.href, platform.lobby.code), $('copy'));
  $('copy-mine').onclick = () => void copy(platform.friendCode, $('copy-mine'));
  $('my-code').textContent = `${platform.friendCode.slice(0, 4)} ${platform.friendCode.slice(4)}`;
  const name = $<HTMLInputElement>('name');
  name.onchange = () => {
    platform.rename(name.value);
    name.value = platform.me.name;
  };
  name.value = platform.me.name;
  $('add').onclick = () => $<HTMLDialogElement>('add-box').showModal();
  $('demo').hidden = !platform.sendMeAnInvite;
  $('demo-invite').onclick = () => platform.sendMeAnInvite?.();
  $('people').hidden = !platform.hasFriends;

  platform.listen({
    changed: draw,
    notice: (text) => toast(text),
    invited: (from, mode) =>
      toast(`${from.name} invited you to a ${rules.MODES[mode].label} lobby.`, [
        ['Join', () => platform.joinFriend(from.id)],
        ['Not now'],
      ]),
    matchStarting: on.matchStarting,
    matchLost: on.back,
  });
  draw();
  const link = rules.readCode(location.search);
  if (new URLSearchParams(location.search).has('room')) {
    const error = link ? platform.joinCode(link) : 'That invite link is not complete.';
    if (error) toast(error);
    // Otherwise a reload would join the same lobby again after leaving it.
    history.replaceState(null, '', location.pathname);
  }

  return {
    showLobbyButton(show) {
      $('quit').hidden = !show;
    },
    showSettingsButton(show) {
      $('settings').hidden = !show;
    },
    stepUp() {
      if (!isHost()) return;
      platform.lobby.seats.forEach(({ difficulty }, i) => {
        if (difficulty === 'easy') platform.setDifficulty(i, 'normal');
      });
    },
    cancel() {
      const dialog = layer.querySelector<HTMLDialogElement>('dialog[open]');
      if (!dialog && inviteSeat < 0) return false;
      dialog?.close();
      inviteSeat = -1;
      drawPeople();
      return true;
    },
    setOpen(open) {
      layer.classList.toggle('open', open);
      layer.classList.toggle('playing', !open);
      layer.querySelectorAll('dialog').forEach((dialog) => dialog.close());
      resetQuit();
    },
  };
}
