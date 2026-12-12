// A game played together, as the screens see it. The same few calls serve the
// host and the players who join; the difference is hidden here. The host's
// device runs the rules and tells the others; a guest's device only asks.

import type { Action, Content, FightEvent, Mode, Run } from '../rules';
import { RUN_VERSION } from '../rules';
import { HostCore } from './host';
import type { HostSave } from './host';
import { CODE_TAKEN, openGuest, openHost } from './link';
import type { GuestLink, HostLink } from './link';
import { CODE_LENGTH, CODE_LETTERS } from './protocol';
import type { Lobby, ToGuest, ToHost, Votes } from './protocol';

/** What the screens are told as the game goes on. */
export interface SessionEvents {
  /** Who is in the game has changed, or the host changed the mode. */
  lobby(lobby: Lobby, seat: number): void;
  /** The run as it now stands. `events` is the round just played, if this change was a round. */
  run(run: Run, events: FightEvent[], votes: Votes): void;
  votes(votes: Votes): void;
  refused(reason: string): void;
  /** The game is over for this device: the host closed it, or the connection was lost. */
  ended(reason: string): void;
}

export interface Session {
  role: 'host' | 'guest';
  /** This device's seat. A guest's seat can change while the lobby is open, if someone ahead of them leaves. */
  seat(): number;
  lobby(): Lobby;
  /** The run, when the host has carried on a game that was under way. A guest is sent the run instead. */
  run(): Run | null;
  act(action: Action): void;
  /** Change what this device's player is called. */
  rename(name: string): void;
  /** Choose this device's player's class, while the lobby is open. */
  setClass(classId: string): void;
  /** Host only. */
  setMode(mode: Mode): void;
  start(): void;
  leave(): void;
}

const HOST_KEY = 'chain-host-v1';
const GUEST_KEY = 'chain-guest-v1';
const NAME_KEY = 'chain-name-v1';

const read = <T>(store: Storage, key: string): T | null => {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};
const write = (store: Storage, key: string, value: unknown): void => {
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable; the game just cannot be picked up again later.
  }
};

const randomId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const randomCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');

export const savedName = (): string => read<string>(localStorage, NAME_KEY) ?? '';
export const saveName = (name: string): void => write(localStorage, NAME_KEY, name);

/** A game this device was hosting, which can be opened again under the same code. */
export const savedHost = (): HostSave | null => {
  const save = read<HostSave>(localStorage, HOST_KEY);
  return save && save.lobby && (!save.run || (save.run.version === RUN_VERSION && save.run.phase !== 'won' && save.run.phase !== 'lost')) ? save : null;
};
export const forgetHost = (): void => write(localStorage, HOST_KEY, null);

/** A game this device had joined, to offer joining again after a dropped connection or a reload. */
export const savedGuest = (): { code: string; id: string } | null => read(localStorage, GUEST_KEY);
const forgetGuest = (): void => write(localStorage, GUEST_KEY, null);

/** Host a game. With `resume`, carry on one that was saved, under its old code. */
export async function hostSession(content: Content, name: string, mode: Mode, classId: string, events: SessionEvents, resume?: HostSave): Promise<Session> {
  /** Which player each connection belongs to. */
  const players = new Map<string, string>();
  let core: HostCore | null = null;
  let link: HostLink | null = null;

  const tellLobby = () => {
    for (const [conn, id] of players) link!.send(conn, { t: 'lobby', lobby: core!.lobby, you: core!.seatOf(id) });
    events.lobby(core!.lobby, 0);
    write(localStorage, HOST_KEY, core!.save());
  };
  const tellAll = (msg: ToGuest) => {
    for (const conn of players.keys()) link!.send(conn, msg);
  };
  const outcome = (seat: number, action: Action, conn: string | null) => {
    const out = core!.act(seat, action);
    if (out.kind === 'refused') {
      if (conn) link!.send(conn, { t: 'refused', reason: out.reason });
      else events.refused(out.reason);
    } else if (out.kind === 'waiting') {
      tellAll({ t: 'votes', votes: out.votes });
      events.votes(out.votes);
    } else {
      tellAll({ t: 'run', run: out.run, events: out.events, votes: {} });
      write(localStorage, HOST_KEY, core!.save());
      events.run(out.run, out.events, {});
    }
  };
  const handlers = {
    message(conn: string, msg: ToHost) {
      if (!core || !link) return;
      if (msg.t === 'hello') {
        const joined = core.join(msg.id, msg.name.slice(0, 16), msg.classId);
        if (!joined.ok) {
          link.send(conn, { t: 'bye', reason: joined.reason });
          return;
        }
        players.set(conn, msg.id);
        tellLobby();
        if (core.run) link.send(conn, { t: 'run', run: core.run, events: [], votes: core.votes });
        return;
      }
      const id = players.get(conn);
      const seat = id ? core.seatOf(id) : -1;
      if (id && seat >= 0 && msg.t === 'class') {
        core.setClass(id, msg.classId);
        tellLobby();
      } else if (seat >= 0 && msg.t === 'act') outcome(seat, msg.action, conn);
    },
    gone(conn: string) {
      const id = players.get(conn);
      if (!core || !id) return;
      players.delete(conn);
      core.leave(id);
      tellLobby();
      tellAll({ t: 'votes', votes: core.votes });
      events.votes(core.votes);
    },
  };

  // A new game tries a few codes in case one is taken; a game carried on must have its own code back.
  for (let attempt = 0; ; attempt++) {
    const code = resume ? resume.lobby.code : randomCode();
    try {
      link = await openHost(code, handlers);
      core = resume ? HostCore.restore(content, resume) : new HostCore(content, code, randomId(), name || 'Player 1', mode, classId);
      break;
    } catch (err) {
      if (attempt >= 4 || (err as Error).message !== CODE_TAKEN) throw err;
      // A game carried on wants its own code back. Just after leaving, the code can still be held for a moment: wait and ask again.
      if (resume) await new Promise((done) => window.setTimeout(done, 1500));
    }
  }
  const made = core!;
  write(localStorage, HOST_KEY, made.save());

  return {
    role: 'host',
    seat: () => 0,
    lobby: () => made.lobby,
    run: () => made.run,
    act: (action) => outcome(0, action, null),
    rename: (next) => {
      made.rename(made.lobby.seats[0].id, next);
      tellLobby();
    },
    setClass: (next) => {
      made.setClass(made.lobby.seats[0].id, next);
      tellLobby();
    },
    setMode: (next) => {
      made.setMode(next);
      tellLobby();
    },
    start: () => {
      const run = made.start(1 + Math.floor(Math.random() * 9999));
      tellLobby();
      tellAll({ t: 'run', run, events: [], votes: {} });
      events.run(run, [], {});
    },
    leave: () => {
      tellAll({ t: 'bye', reason: 'The host has left the game. If they carry it on, join again with the same code.' });
      // A game that never started is not worth keeping. One under way can be carried on from the home screen.
      if (!made.run) forgetHost();
      // Give the goodbye a moment to go out before the connections close.
      window.setTimeout(() => link!.close(), 200);
    },
  };
}

/** Join the game hosted under a code. */
export async function joinSession(code: string, name: string, classId: string, events: SessionEvents): Promise<Session> {
  const before = savedGuest();
  // The same number as last time takes the same seat back.
  const id = before && before.code === code ? before.id : randomId();
  let lobby: Lobby | null = null;
  let seat = -1;
  let link: GuestLink | null = null;
  let left = false;

  const first = new Promise<void>((resolve, reject) => {
    const handlers = {
      message(msg: ToGuest) {
        if (msg.t === 'lobby') {
          lobby = msg.lobby;
          seat = msg.you;
          write(localStorage, GUEST_KEY, { code, id });
          resolve();
          events.lobby(msg.lobby, msg.you);
        } else if (msg.t === 'run') events.run(msg.run, msg.events, msg.votes);
        else if (msg.t === 'votes') events.votes(msg.votes);
        else if (msg.t === 'refused') events.refused(msg.reason);
        else if (msg.t === 'bye') {
          left = true;
          link?.close();
          if (!lobby) {
            // Turned away at the door: there is nothing to come back to, and the game was never joined, so it has not ended.
            forgetGuest();
            reject(new Error(msg.reason));
            return;
          }
          // Closed by the host later: keep the seat, in case the host carries the game on.
          events.ended(msg.reason);
        }
      },
      gone() {
        if (!left) events.ended('The connection to the host was lost. You can join again with the same code.');
      },
    };
    openGuest(code, handlers).then((opened) => {
      link = opened;
      opened.send({ t: 'hello', id, name: name.slice(0, 16), classId });
    }, reject);
  });
  await first;

  return {
    role: 'guest',
    seat: () => seat,
    lobby: () => lobby!,
    run: () => null,
    act: (action) => link!.send({ t: 'act', action }),
    // Saying hello again under the same number keeps the seat and takes the new name.
    rename: (next) => link!.send({ t: 'hello', id, name: next.slice(0, 16) }),
    setClass: (next) => link!.send({ t: 'class', classId: next }),
    setMode: () => undefined,
    start: () => undefined,
    leave: () => {
      left = true;
      forgetGuest();
      link!.close();
    },
  };
}
