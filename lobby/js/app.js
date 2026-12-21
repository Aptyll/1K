// Draws the lobby and passes clicks to the platform. Everything on screen is
// rebuilt from platform.lobby and platform.friends() whenever they change.

import * as Rules from './rules.js';
import { DemoPlatform } from './demo-platform.js';

const platform = new DemoPlatform();
const $ = (id) => document.getElementById(id);
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SIDE_NAME = { machines: 'Machines', nature: 'Nature' };

let stage = null;
let tab = 'friends';
let inviteSeat = -1;
let countdown = 0;

const isHost = () => platform.lobby.hostId === platform.me.id;

// Replaces a block of buttons without losing keyboard focus.
function fill(element, html) {
  const key = element.contains(document.activeElement) ? document.activeElement.dataset.do : null;
  element.innerHTML = html;
  if (key) [...element.querySelectorAll('[data-do]')].find((b) => b.dataset.do === key)?.focus();
}

const button = (action, label, more = '') => `<button data-do="${esc(action)}" ${more}>${esc(label)}</button>`;

// A small pattern stands in for the Steam avatar.
function face(p) {
  const n = [...p.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const [a, b] = [['#ff7a52', '#5b1d2e'], ['#c8f04a', '#1f5138'], ['#ffd9a0', '#7a3b52'], ['#7fd6cf', '#1d4f63'], ['#f59bc0', '#4a2560']][n % 5];
  const cells = [...Array(12).keys()].filter((i) => (n >> i) & 1)
    .map((i) => { const x = i % 3; const y = i >> 2; return `<path d="M${x} ${y}h1v1h-1zM${4 - x} ${y}h1v1h-1z"/>`; }).join('');
  return `<div class="face"><svg viewBox="-.5 -.5 6 5" width="40" height="40" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:${b}"><g fill="${a}">${cells}</g></svg><i class="${p.state}"></i></div>`;
}

function doing(p) {
  if (p.where === 'here') return 'In your lobby';
  if (p.state === 'offline') return 'Offline';
  if (p.where === 'lobby') return '2v2 lobby, seat open';
  if (p.where === 'match') return `In a match, ${p.minutes} min`;
  if (p.where === 'other') return 'Playing another game';
  return p.state === 'away' ? 'Away' : 'Online';
}

function person(p) {
  const canInvite = p.state !== 'offline' && p.where !== 'here' && Rules.openSeats(platform.lobby).length > 0;
  const invite = p.invited ? button(`invite:${p.id}`, 'Invited', 'disabled')
    : canInvite ? button(`invite:${p.id}`, 'Invite', `aria-label="Invite ${esc(p.name)}"`) : '';
  let actions = invite;
  if (p.friend === 'asks') actions = button(`befriend:${p.id}`, 'Accept', 'class="join"') + button(`ignore:${p.id}`, 'Ignore');
  else if (tab === 'recent') {
    actions = p.friend === 'yes' ? invite : p.friend === 'sent' ? button('', 'Request sent', 'disabled') : button(`befriend:${p.id}`, 'Add friend');
  } else if (p.joinable && inviteSeat < 0) actions = button(`join:${p.id}`, 'Join', `class="join" aria-label="Join ${esc(p.name)}'s lobby"`) + invite;
  const about = p.friend === 'asks' ? 'Wants to be your friend' : tab === 'recent' ? p.met : doing(p);
  return `<div class="person ${p.state === 'offline' ? 'off' : ''}">${face(p)}<div><strong>${esc(p.name)}</strong><small>${esc(about)}</small></div>${actions}</div>`;
}

function drawPeople() {
  const requests = platform.requests();
  const tabs = [['friends', requests.length ? `Friends (${requests.length} new)` : 'Friends'], ['recent', 'Recent']];
  fill($('tabs'), tabs.map(([id, label]) => button(`tab:${id}`, label, `aria-pressed="${tab === id}"`)).join(''));
  $('search').hidden = tab === 'recent';

  const seat = platform.lobby.seats[inviteSeat];
  fill($('target'), seat ? `Pick a friend for the ${SIDE_NAME[seat.side]} side${button('untarget', 'Cancel')}` : '');

  if (tab === 'recent') {
    return fill($('list'), `<h3>People you just played with</h3>${platform.recent().map(person).join('')}`);
  }
  const wanted = $('search').value.trim().toLowerCase();
  const found = platform.friends().filter((p) => p.name.toLowerCase().includes(wanted));
  const inGame = (p) => ['here', 'lobby', 'match'].includes(p.where);
  const groups = [
    ['Friend requests', wanted ? [] : requests],
    ['In this game', found.filter((p) => p.state !== 'offline' && inGame(p))],
    ['Online', found.filter((p) => p.state !== 'offline' && !inGame(p))],
    ['Offline', found.filter((p) => p.state === 'offline')],
  ].filter(([, people]) => people.length);
  fill($('list'), groups.map(([name, people]) => `<h3>${name} (${people.length})</h3>${people.map(person).join('')}`).join('')
    || `<p class="empty">No friend matches "${esc($('search').value.trim())}".</p>`);
}

function drawSeats() {
  const { lobby, me } = platform;
  fill($('seats'), lobby.seats.map((seat, i) => {
    let body;
    if (seat.player) {
      const { id, name, ready } = seat.player;
      const status = id === lobby.hostId ? '<span>Host</span>' : ready ? '<span class="yes">Ready</span>' : '<span>Not ready yet</span>';
      const remove = isHost() && id !== me.id ? `<div class="pair">${button(`remove:${id}`, 'Remove', `aria-label="Remove ${esc(name)}"`)}</div>` : '';
      body = `<strong>${esc(name)}</strong>${status}${remove}`;
    } else if (seat.computer) body = '<strong>Computer</strong><span>Your opponent</span>';
    else {
      body = `<strong>Open seat</strong><span>Or a computer player</span><div class="pair">${button(`seat:${i}`, 'Invite', `aria-label="Invite a friend to the ${SIDE_NAME[seat.side]} side"`)}${button(`move:${i}`, 'Sit here')}</div>`;
    }
    return `<div class="seat ${seat.side}">${body}</div>`;
  }).join(''));
  stage?.update(lobby.seats.map((s) => ({ ...s, lit: Boolean(s.player && (s.player.ready || s.player.id === lobby.hostId)) })));
  placeSeats();
}

// On wide screens each card sits at the feet of its figure.
function placeSeats() {
  const height = $('stage').clientHeight;
  const count = platform.lobby.seats.length;
  const cards = [...$('seats').children];
  const spots = cards.map((_, i) => stage?.seatX(i) ?? { x: (i + 0.5) / count, y: 0.6 });
  const tallest = Math.max(...cards.map((c) => c.offsetHeight));
  const top = Math.min(Math.max(...spots.map((s) => s.y)) * height + 8, height - tallest - 150);
  cards.forEach((card, i) => {
    card.style.left = `${spots[i].x * 100}%`;
    card.style.top = `${top}px`;
  });
}

function drawLobby() {
  const { lobby, me } = platform;
  const host = Rules.players(lobby).find((p) => p.id === lobby.hostId);
  const alone = Rules.players(lobby).length === 1;
  $('title').textContent = isHost() ? 'Your lobby' : `${host.name}'s lobby`;
  $('modeNote').textContent = Rules.MODES[lobby.mode].note;
  $('leave').hidden = isHost() && alone;
  fill($('modes'), Object.entries(Rules.MODES).map(([id, m]) =>
    button(`mode:${id}`, m.label, `aria-pressed="${lobby.mode === id}" ${isHost() ? '' : 'disabled'}`)).join(''));

  $('code').textContent = `${lobby.code.slice(0, 3)} ${lobby.code.slice(3)}`;
  $('access').value = lobby.access;
  $('access').disabled = !isHost();
  $('accessNote').textContent = `${Rules.ACCESS[lobby.access].note}.`;

  const waiting = Rules.waitingOn(lobby).map((p) => p.name);
  const mine = Rules.players(lobby).find((p) => p.id === me.id);
  if (isHost()) {
    const note = waiting.length ? `Waiting for ${waiting.join(' and ')}` : alone ? 'Start now against the computer, or invite friends' : 'Everyone is ready';
    fill($('go'), `<p>${esc(note)}</p>${button('start', 'Start match', waiting.length ? 'disabled' : '')}`);
  } else {
    fill($('go'), `<p>${mine.ready ? `${esc(host.name)} starts the match` : 'Press ready when you are set'}</p>${button('ready', mine.ready ? 'Not ready' : 'Ready', mine.ready ? 'class="on"' : '')}`);
  }

  $('lines').innerHTML = platform.chat.slice(-4).map((c) => `<div><b>${esc(c.name)}</b> ${esc(c.text)}</div>`).join('');
}

function draw() {
  if (inviteSeat >= 0 && !Rules.openSeats(platform.lobby).includes(inviteSeat)) inviteSeat = -1;
  drawLobby();
  drawSeats();
  drawPeople();
}

function toast(text, choices = []) {
  const box = document.createElement('div');
  box.className = 'toast';
  box.append(text);
  if (choices.length) {
    const pair = document.createElement('div');
    pair.className = 'pair';
    for (const [label, act] of choices) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { box.remove(); act?.(); };
      pair.append(b);
    }
    box.append(pair);
  }
  $('toasts').append(box);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => box.remove(), choices.length ? 20000 : 4000);
}

// Steam makes the player confirm friend requests in its own window.
function askSteam(p) {
  const accepting = p.friend === 'asks';
  $('steamTitle').textContent = accepting ? `Accept ${p.name}'s friend request?` : `Send ${p.name} a friend request?`;
  $('steamYes').textContent = accepting ? 'Accept' : 'Send request';
  $('steamYes').onclick = () => { $('steamBox').close(); platform.addFriend(p.id); };
  $('steamBox').showModal();
}

async function copy(text, from) {
  try {
    await navigator.clipboard.writeText(text);
    from.textContent = 'Copied';
  } catch {
    from.textContent = 'Select it';
  }
  setTimeout(() => { from.textContent = 'Copy'; }, 1600);
}

function openMatch(roster) {
  const side = (name) => `<div class="${name}"><h2>${SIDE_NAME[name]}</h2>${roster.filter((r) => r.side === name).map((r) => `<p>${esc(r.name)}</p>`).join('')}</div>`;
  $('roster').innerHTML = Rules.SIDES.map(side).join('');
  let left = 3;
  const step = () => {
    $('matchTitle').textContent = left > 0 ? `Starting in ${left}` : 'The battle loads here';
    $('matchNote').textContent = left > 0 ? '' : 'The fighting part of the game is not built yet.';
    $('matchNote').hidden = left > 0;
    $('matchBack').textContent = left > 0 ? 'Cancel' : 'Back to lobby';
    if (left-- <= 0) clearInterval(countdown);
  };
  clearInterval(countdown);
  countdown = setInterval(step, 1000);
  step();
  stage?.play(false);
  if (!$('matchBox').open) $('matchBox').showModal();
}

const actions = {
  mode: (id) => platform.setMode(id),
  move: (seat) => platform.move(Number(seat)),
  remove: (id) => platform.removePlayer(id),
  start: () => platform.start(),
  ready: () => platform.setReady(!Rules.players(platform.lobby).find((p) => p.id === platform.me.id).ready),
  tab: (id) => { tab = id; drawPeople(); },
  join: (id) => platform.joinFriend(id),
  invite: (id) => { const seat = inviteSeat; inviteSeat = -1; platform.invite(id, seat); },
  befriend: (id) => askSteam([...platform.requests(), ...platform.recent()].find((p) => p.id === id)),
  ignore: (id) => platform.ignoreRequest(id),
  untarget: () => { inviteSeat = -1; drawPeople(); },
  seat: (i) => {
    inviteSeat = Number(i);
    tab = 'friends';
    $('search').value = '';
    drawPeople();
    $('people').scrollIntoView({ block: 'nearest' });
    $('search').focus({ preventScroll: true });
  },
};

document.addEventListener('click', (e) => {
  const key = e.target.closest?.('[data-do]')?.dataset.do;
  if (!key) return;
  const [name, value] = key.split(/:(.*)/);
  actions[name]?.(value);
});
$('leave').onclick = () => platform.leaveLobby();
$('access').innerHTML = Object.entries(Rules.ACCESS).map(([id, a]) => `<option value="${id}">${a.label}</option>`).join('');
$('access').onchange = (e) => platform.setAccess(e.target.value);
$('search').oninput = drawPeople;
$('copy').onclick = (e) => copy(platform.lobby.code, e.target);
$('copyMine').onclick = (e) => copy(platform.friendCode, e.target);
$('add').onclick = () => $('addBox').showModal();
$('demoInvite').onclick = () => platform.sendMeAnInvite();
$('myCode').textContent = platform.friendCode;
$('chatForm').onsubmit = (e) => {
  e.preventDefault();
  platform.sendChat($('chatText').value);
  $('chatText').value = '';
};
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const error = platform.joinCode($('joinText').value);
  $('joinError').textContent = error ?? '';
  if (!error) $('joinText').value = '';
};
$('joinText').oninput = () => { $('joinError').textContent = ''; };
$('codeForm').onsubmit = (e) => {
  e.preventDefault();
  const { person: found, error } = platform.findByFriendCode($('friendText').value);
  $('friendError').textContent = error ?? '';
  if (error) return;
  $('friendText').value = '';
  $('addBox').close();
  if (found.friend === 'no') askSteam(found);
  else toast(found.friend === 'yes' ? `You and ${found.name} are already friends.` : `You already sent ${found.name} a request.`);
};
$('steamNo').onclick = () => $('steamBox').close();
$('matchBack').onclick = () => $('matchBox').close();
$('matchBox').addEventListener('close', () => { clearInterval(countdown); stage?.play(true); });

platform.addEventListener('change', draw);
platform.addEventListener('notice', (e) => toast(e.detail));
platform.addEventListener('start', (e) => openMatch(e.detail));
platform.addEventListener('invite', (e) => toast(`${e.detail.name} invited you to a ${e.detail.mode} lobby.`, [
  ['Join', () => platform.joinFriend(e.detail.id)], ['Not now', null],
]));
addEventListener('resize', () => requestAnimationFrame(placeSeats));

draw();

// The lobby works without the 3D scene, so it loads second and may fail.
import('./stage.js').then(({ createStage }) => {
  stage = createStage($('scene'));
  drawSeats();
}).catch((error) => console.warn('No 3D scene:', error));
