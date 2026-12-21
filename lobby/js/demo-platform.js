// A pretend Steam, so the lobby can be built and tried before Steam is wired up.
// The screen only talks to the methods and the 'change' / 'notice' / 'start'
// events below. The real Steam version needs the same ones: see README.md.

import * as Rules from './rules.js';

const SCRIPT = {
  juno: { name: 'Juno', state: 'online', now: 'lobby' },
  tamsin: { name: 'Tamsin', state: 'online', now: 'idle' },
  okoro: { name: 'Okoro', state: 'online', now: 'idle' },
  pixelmoth: { name: 'Pixelmoth', state: 'online', now: 'match', minutes: 8 },
  dex: { name: 'Dex', state: 'online', now: 'other' },
  wren: { name: 'Wren', state: 'away', now: 'idle', declines: true },
  halvard: { name: 'Halvard', state: 'offline', now: 'idle' },
  sunny: { name: 'Sunny Side', state: 'offline', now: 'idle' },
};
const RECENT = {
  brindle: { name: 'Brindle', state: 'online', now: 'idle', met: 'Your teammate, 20 min ago' },
  k0da: { name: 'K0da', state: 'online', now: 'idle', met: 'Opponent, 20 min ago' },
  marrow: { name: 'Marrow', state: 'offline', now: 'idle', met: 'Opponent, yesterday' },
};
const HELLO = ['hey! ready when you are', 'ok who is building the front line', 'one more before dinner'];

export class DemoPlatform extends EventTarget {
  constructor() {
    super();
    this.me = { id: 'me', name: 'You' };
    this.friendCode = '48151623';
    this.people = {};
    for (const [id, p] of Object.entries(SCRIPT)) this.people[id] = { id, ...p, friend: 'yes' };
    for (const [id, p] of Object.entries(RECENT)) this.people[id] = { id, ...p, friend: 'no' };
    this.people.fernanda = { id: 'fernanda', name: 'Fernanda', state: 'online', now: 'idle', friend: 'asks' };
    this.invited = new Set();
    this.chat = [];
    this.timers = new Set();
    this.junoLobby = () => Rules.createLobby({ id: 'juno-lobby', code: 'FERN42', host: this.people.juno });
    this.openOwnLobby();
  }

  // Reading

  friends() { return Object.values(this.people).filter((p) => p.friend === 'yes').map((p) => this.describe(p)); }
  requests() { return Object.values(this.people).filter((p) => p.friend === 'asks').map((p) => this.describe(p)); }
  recent() { return Object.values(this.people).filter((p) => p.met).map((p) => this.describe(p)); }

  describe(p) {
    const here = Rules.seatOf(this.lobby, p.id) >= 0;
    return {
      id: p.id, name: p.name, state: p.state, friend: p.friend, met: p.met,
      where: here ? 'here' : p.now, minutes: p.minutes,
      joinable: !here && p.now === 'lobby', invited: this.invited.has(p.id),
    };
  }

  // Lobby

  openOwnLobby(old = {}) {
    this.enter(Rules.createLobby({
      id: `own-${Date.now()}`, code: Rules.makeCode(), host: this.me, mode: old.mode, access: old.access,
    }));
  }

  enter(lobby) {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.invited.clear();
    this.chat = [];
    this.lobby = lobby;
    this.changed();
  }

  leaveLobby() {
    this.releaseGuests();
    this.openOwnLobby();
  }

  joinFriend(id) {
    if (!this.people[id]) return;
    if (this.people[id].now !== 'lobby') return this.notice(`${this.people[id].name} isn't in a lobby any more.`);
    this.releaseGuests();
    this.enter(Rules.join(this.junoLobby(), this.me).lobby);
    this.say('juno', 'you made it! hit ready and I will start');
  }

  joinCode(text) {
    const code = Rules.readCode(text);
    if (!code) return 'Codes are 6 letters or numbers, like FERN42.';
    if (code === this.lobby.code) return "That's the lobby you're in.";
    if (code !== 'FERN42') return `No open lobby has the code ${code}.`;
    this.joinFriend('juno');
    return null;
  }

  invite(id, seat = -1) {
    const p = this.people[id];
    if (!Rules.openSeats(this.lobby).length) return this.notice('Your lobby is full.');
    this.invited.add(id);
    this.changed();
    this.later(2200, () => {
      this.invited.delete(id);
      if (p.declines) {
        this.changed();
        return this.notice(`${p.name} can't play right now.`);
      }
      const { lobby, error } = Rules.join(this.lobby, p, seat);
      if (error) { this.changed(); return this.notice(`${p.name} tried to join, but the lobby is full.`); }
      p.before = p.now;
      p.now = 'idle';
      this.set(lobby);
      this.later(1300, () => this.say(id, HELLO[Rules.seatOf(this.lobby, id) % HELLO.length]));
      this.readySoon(id);
    });
  }

  removePlayer(id) {
    if (this.act(Rules.remove(this.lobby, this.me.id, id))) this.goHome(id);
  }

  move(seat) { this.act(Rules.move(this.lobby, this.me.id, seat)); }

  setMode(mode) {
    if (!this.act(Rules.setMode(this.lobby, this.me.id, mode))) return;
    for (const p of Rules.players(this.lobby)) if (p.id !== this.me.id) this.readySoon(p.id);
  }

  setAccess(access) { this.act(Rules.setAccess(this.lobby, this.me.id, access)); }

  setReady(ready) {
    this.act(Rules.setReady(this.lobby, this.me.id, ready));
    if (ready && this.lobby.hostId !== this.me.id) {
      this.later(1500, () => {
        if (Rules.waitingOn(this.lobby).length === 0) this.start(this.lobby.hostId);
      });
    }
  }

  start(byId = this.me.id) {
    const { roster, error } = Rules.start(this.lobby, byId);
    if (error) return this.notice(error);
    this.emit('start', roster);
  }

  sendChat(text) {
    const line = text.trim().slice(0, 200);
    if (line) this.say(this.me.id, line);
  }

  // Friends. On Steam, only Steam's own window can send or accept a request, so
  // the screen shows that window first and calls these once it is confirmed.

  addFriend(id) {
    const p = this.people[id];
    if (p.friend === 'asks') {
      p.friend = 'yes';
      this.changed();
      return this.notice(`You and ${p.name} are now friends.`);
    }
    p.friend = 'sent';
    this.changed();
    setTimeout(() => {
      p.friend = 'yes';
      this.changed();
      this.notice(`${p.name} accepted. You're friends now.`);
    }, 3500);
  }

  ignoreRequest(id) { this.people[id].friend = 'no'; this.changed(); }

  // A Steam friend code is a plain number. Returns the person, or an error.
  findByFriendCode(text) {
    const code = String(text).replace(/[\s-]/g, '');
    if (!/^\d{4,10}$/.test(code)) return { error: 'A Steam friend code is only numbers.' };
    if (code === this.friendCode) return { error: "That's your own code." };
    const id = `code-${code}`;
    this.people[id] ??= { id, name: `Player ${code.slice(-4)}`, state: 'online', now: 'idle', friend: 'no' };
    return { person: this.describe(this.people[id]) };
  }

  // Demo only

  sendMeAnInvite() {
    const from = this.people.juno;
    if (Rules.seatOf(this.lobby, 'juno') >= 0) return this.notice('Juno is already here.');
    from.now = 'lobby';
    this.changed();
    this.emit('invite', { id: 'juno', name: from.name, mode: '2v2' });
  }

  // Inner workings

  act({ lobby, error }) {
    if (error) { this.notice(error); return false; }
    this.set(lobby);
    return true;
  }

  set(lobby) { this.lobby = lobby; this.changed(); }
  changed() { this.emit('change'); }
  notice(text) { this.emit('notice', text); }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  say(id, text) {
    if (Rules.seatOf(this.lobby, id) < 0) return;
    this.chat = [...this.chat, { id, name: id === 'me' ? 'You' : this.people[id].name, text }].slice(-50);
    this.changed();
  }

  readySoon(id) {
    this.later(2600, () => this.set(Rules.setReady(this.lobby, id, true).lobby));
  }

  goHome(id) {
    const p = this.people[id];
    if (p?.before) p.now = p.before;
  }

  releaseGuests() {
    for (const p of Rules.players(this.lobby)) if (p.id !== this.me.id) this.goHome(p.id);
  }

  // Timers belong to one lobby and stop when you leave it.
  later(ms, fn) {
    const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms);
    this.timers.add(t);
  }
}
