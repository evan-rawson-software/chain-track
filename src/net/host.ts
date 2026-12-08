// The host's side of a game, as plain logic with no network in it: who sits
// where, what has been asked for, and the run. The rules decide what an action
// does; this decides whether a player may take it and whether it must wait for
// the others.

import { actionKey, applyAction, createRun, needsEveryone, seatOf } from '../rules';
import type { Action, Content, FightEvent, Mode, Run } from '../rules';
import type { Lobby, Votes } from './protocol';

export type Outcome =
  | { kind: 'refused'; reason: string }
  /** Recorded, and waiting for the other players to ask for the same thing. */
  | { kind: 'waiting'; votes: Votes }
  | { kind: 'done'; run: Run; events: FightEvent[] };

/** Everything needed to carry a hosted game on after the host's page is closed and opened again. */
export interface HostSave {
  lobby: Lobby;
  run: Run | null;
}

export class HostCore {
  lobby: Lobby;
  run: Run | null = null;
  votes: Votes = {};

  constructor(
    private content: Content,
    code: string,
    hostId: string,
    hostName: string,
    mode: Mode,
    classId?: string,
  ) {
    this.lobby = { code, mode, seats: [{ id: hostId, name: hostName, classId: this.classOr(classId), here: true }], started: false };
  }

  /** The class asked for if there is such a class, and the first class if not. */
  private classOr(classId: string | undefined): string {
    return this.content.classes.find((c) => c.id === classId)?.id ?? this.content.classes[0].id;
  }

  static restore(content: Content, save: HostSave): HostCore {
    const core = new HostCore(content, save.lobby.code, save.lobby.seats[0].id, save.lobby.seats[0].name, save.lobby.mode, save.lobby.seats[0].classId);
    // Nobody but the host is connected yet: they take their seats back as they rejoin.
    core.lobby = { ...save.lobby, seats: save.lobby.seats.map((s, i) => ({ ...s, here: i === 0 })) };
    core.run = save.run;
    return core;
  }

  save(): HostSave {
    return { lobby: this.lobby, run: this.run };
  }

  seatOf(id: string): number {
    return this.lobby.seats.findIndex((s) => s.id === id);
  }

  /** A player arrives, or comes back. Before the game starts anyone may join while there is room; after, only those already in it. */
  join(id: string, name: string, classId?: string): { ok: true; seat: number } | { ok: false; reason: string } {
    const seat = this.seatOf(id);
    if (seat >= 0) {
      this.lobby.seats[seat] = { ...this.lobby.seats[seat], here: true, name: name || this.lobby.seats[seat].name };
      return { ok: true, seat };
    }
    if (this.lobby.started) return { ok: false, reason: 'That game has already started.' };
    if (this.lobby.seats.length >= this.content.run.maxPlayers) return { ok: false, reason: 'That game is full.' };
    this.lobby.seats.push({ id, name: name || `Player ${this.lobby.seats.length + 1}`, classId: this.classOr(classId), here: true });
    return { ok: true, seat: this.lobby.seats.length - 1 };
  }

  /** A player's device has gone. Before the game starts their seat is given up; after, it is kept for them. */
  leave(id: string): void {
    const seat = this.seatOf(id);
    if (seat <= 0) return;
    if (this.lobby.started) {
      this.lobby.seats[seat] = { ...this.lobby.seats[seat], here: false };
      // Their requests go with them, so nobody waits on a player who is not there.
      this.votes = Object.fromEntries(
        Object.entries(this.votes)
          .map(([key, seats]) => [key, seats.filter((s) => s !== seat)] as const)
          .filter(([, seats]) => seats.length > 0),
      );
    } else this.lobby.seats.splice(seat, 1);
  }

  /** A player changes what they are called. An empty name is ignored. */
  rename(id: string, name: string): void {
    const seat = this.seatOf(id);
    const tidy = name.trim().slice(0, 16);
    if (seat >= 0 && tidy) this.lobby.seats[seat] = { ...this.lobby.seats[seat], name: tidy };
  }

  /** A player chooses their class. It is settled once the run starts. Two players may choose the same one. */
  setClass(id: string, classId: string): void {
    const seat = this.seatOf(id);
    if (seat < 0 || this.lobby.started || !this.content.classes.some((c) => c.id === classId)) return;
    this.lobby.seats[seat] = { ...this.lobby.seats[seat], classId };
  }

  setMode(mode: Mode): void {
    if (!this.lobby.started) this.lobby.mode = mode;
  }

  /** Begin the run with the players who are here. */
  start(seed: number): Run {
    if (!this.run) {
      this.lobby.started = true;
      this.run = createRun(this.content, this.lobby.seats.length, seed, this.lobby.mode, this.lobby.seats.map((s) => s.classId));
    }
    return this.run;
  }

  /** The seats whose players are connected. */
  present(): number[] {
    return this.lobby.seats.map((s, i) => (s.here ? i : -1)).filter((i) => i >= 0);
  }

  /**
   * A player asks to do something. A player may only handle their own pieces,
   * choices and purchases. A step that moves the whole party on waits until
   * every player who is here has asked for the same one; asking again takes
   * the request back.
   */
  act(seat: number, action: Action): Outcome {
    if (!this.run) return { kind: 'refused', reason: 'The game has not started.' };
    const owner = seatOf(this.run, action);
    if (owner !== null && owner !== seat) return { kind: 'refused', reason: 'That belongs to another player.' };
    const done = applyAction(this.run, this.content, action);
    if (!done.ok) return { kind: 'refused', reason: done.reason };

    const present = this.present();
    if (needsEveryone(action) && present.length > 1) {
      const key = actionKey(action);
      const had = this.votes[key]?.includes(seat) ?? false;
      // One request each: asking for something else replaces what the player asked for before.
      const votes: Votes = {};
      for (const [k, seats] of Object.entries(this.votes)) {
        const rest = seats.filter((s) => s !== seat);
        if (rest.length > 0) votes[k] = rest;
      }
      if (!had) votes[key] = [...(votes[key] ?? []), seat];
      this.votes = votes;
      if (!present.every((s) => votes[key]?.includes(s))) return { kind: 'waiting', votes };
    }
    this.run = done.value.run;
    // The run has changed, so anything that was being waited on is asked afresh.
    this.votes = {};
    return { kind: 'done', run: done.value.run, events: done.value.events };
  }
}
