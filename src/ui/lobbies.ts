// The screens before a run: the main menu, the single player and multiplayer
// lobbies with their choice of class and run settings, Settings, and the
// goodbye after Exit.

import { partyCoins } from '../rules';
import type { Mode } from '../rules';
import { forgetHost, savedHost, saveName } from '../net/session';
import { CODE_LENGTH, tidyCode } from '../net/protocol';
import { content } from '../rules/content';
import type { App, Speed } from './appstate';
import { h } from './dom';
import { OWNER_COLOR } from './draw';
import { whereShort } from './text';

export function makeLobbies(app: App) {
  const { root, state, render, toMenu, saveChoices, startRun, resumeRun, createGame, resumeGame, joinGame, me, message } = app;

  function openSolo(): void {
    state.screen = 'solo';
    state.message = null;
    render();
  }

  /**
   * Multiplayer opens a lobby straight away, with an invite code of its own.
   * A game this device was hosting is not thrown away for that: the lobby
   * offers to carry it on first.
   */
  function openMultiplayer(): void {
    state.screen = 'lobby';
    state.message = null;
    render();
    if (!savedHost()?.run) void createGame();
  }

  /** A page cannot close its own tab in most browsers. Try, and say goodbye if it is still here. */
  function exitGame(): void {
    window.close();
    window.setTimeout(() => {
      state.screen = 'bye';
      state.message = null;
      render();
    }, 150);
  }

  const MODES: { value: Mode; name: string; about: string }[] = [
    { value: 'free', name: 'Pieces can move', about: 'Rearrange freely between fights.' },
    { value: 'fixed', name: 'Pieces stay put', about: 'Pieces lock in place after their first fight. Enemies are weaker.' },
  ];

  function modePick(current: Mode, set: ((mode: Mode) => void) | null): HTMLElement {
    return h(
      'div',
      { class: 'option-list' },
      MODES.map((m) =>
        h(
          'button',
          { type: 'button', class: m.value === current ? 'on' : '', 'aria-pressed': String(m.value === current), disabled: set === null && m.value !== current, onclick: () => set?.(m.value) },
          h('strong', {}, m.name),
          h('span', {}, m.about),
        ),
      ),
    );
  }

  /** Choosing the mode is the same in both lobbies. `set` is null for a player who is not the host. */
  function runSettings(current: Mode, set: ((mode: Mode) => void) | null): HTMLElement {
    return h('section', { class: 'panel settings' }, h('h2', {}, 'Run settings'), modePick(current, set), set ? null : h('p', { class: 'fine' }, 'The host chooses.'));
  }

  /** Choose a class: its name and what it is like, in a few words. A run starts in a shop, so a class has no starting pieces to show. */
  function classPick(current: string, set: (classId: string) => void): HTMLElement {
    const chosen = content.classes.find((c) => c.id === current) ?? content.classes[0];
    return h(
      'section',
      { class: 'panel settings classes' },
      h('h2', {}, 'Class'),
      h(
        'div',
        { class: 'option-list class-pick' },
        content.classes.map((c) =>
          h('button', { type: 'button', class: c.id === chosen.id ? 'on' : '', 'aria-pressed': String(c.id === chosen.id), 'data-class': c.id, onclick: () => set(c.id) }, h('strong', {}, c.name), h('span', {}, c.blurb)),
        ),
      ),
    );
  }

  const pickClass = (classId: string): void => {
    state.classId = classId;
    saveChoices();
    app.session?.setClass(classId);
    render();
  };

  const pickMode = (mode: Mode): void => {
    state.mode = mode;
    saveChoices();
    app.session?.setMode(mode);
    render();
  };

  /** The main menu: four options and nothing else. */
  function menuScreen(): HTMLElement[] {
    return [
      h('header', { class: 'top title' }, h('h1', {}, 'Chain game'), h('span', { class: 'fine' }, 'Prototype')),
      message(),
      h(
        'nav',
        { class: 'menu', 'aria-label': 'Main menu' },
        h('button', { type: 'button', class: 'primary', onclick: openSolo }, 'Single player'),
        h('button', { type: 'button', onclick: openMultiplayer }, 'Multiplayer'),
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              state.screen = 'settings';
              state.message = null;
              render();
            },
          },
          'Settings',
        ),
        h('button', { type: 'button', onclick: exitGame }, 'Exit'),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  /** The single player lobby: choose the run's settings, then start. */
  function soloScreen(): HTMLElement[] {
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Single player'), h('span', { class: 'fine' }, 'Lobby')),
      app.saved
        ? h(
            'section',
            { class: 'panel resume' },
            h('div', { class: 'panel-head' }, h('h2', {}, 'A run is waiting'), h('span', { class: 'fine' }, `Run ${app.saved.seed}`)),
            h(
              'p',
              { class: 'fine' },
              `${app.saved.players > 1 ? `${app.saved.players} players, ` : ''}${app.saved.mode === 'fixed' ? 'Pieces stay put' : 'Pieces can move'}. ${app.saved.shop?.start ? 'Not yet set out' : `F${whereShort(app.saved).slice(1)}`}, ${app.saved.health} of ${app.saved.maxHealth} health, ${partyCoins(app.saved)} coins.`,
            ),
            h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: resumeRun }, 'Carry on')),
          )
        : null,
      classPick(state.classId, pickClass),
      runSettings(state.mode, pickMode),
      state.players > 1 ? h('p', { class: 'fine' }, `Testing: ${state.players} seats are played on this screen.`) : null,
      app.saved ? h('p', { class: 'fine' }, 'Starting a new run replaces the one that is waiting.') : null,
      h(
        'div',
        { class: 'dock' },
        message(),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', onclick: toMenu }, 'Back'),
          h('button', { type: 'button', class: 'primary', onclick: startRun }, app.saved ? 'Start a new run' : 'Start the run'),
        ),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  /** The multiplayer lobby: four slots, the invite code, the run's settings, and a way into someone else's lobby. */
  function lobbyScreen(): HTMLElement[] {
    const lobby = app.session?.lobby() ?? null;
    const host = !app.session || app.session.role === 'host';
    const slots = content.run.maxPlayers;
    const hosted = savedHost();
    const waiting = !lobby && hosted?.run ? hosted : null;
    const code = tidyCode(state.code);

    const invite = lobby
      ? h(
          'section',
          { class: 'panel invite' },
          h('h2', {}, 'Invite code'),
          h('div', { class: 'code', 'aria-label': `Invite code ${lobby.code.split('').join(' ')}` }, lobby.code),
          h(
            'p',
            { class: 'fine' },
            host
              ? 'Share this code. Keep this page open: the game runs on your device.'
              : 'You are in. The host starts the run when everyone has joined.',
          ),
        )
      : state.connecting
        ? h('section', { class: 'panel invite' }, h('h2', {}, 'Invite code'), h('p', { class: 'fine', role: 'status' }, 'Connecting…'))
        : waiting
          ? h(
              'section',
              { class: 'panel resume' },
              h('h2', {}, `Game ${waiting.lobby.code} is waiting`),
              h('p', { class: 'fine' }, `You were hosting it: ${waiting.lobby.seats.length} player${waiting.lobby.seats.length > 1 ? 's' : ''}, ${waiting.run!.shop?.start ? 'not yet set out' : whereShort(waiting.run!)}. The others join again with the same code. Opening a new lobby replaces it.`),
              h(
                'div',
                { class: 'row' },
                h('button', { type: 'button', class: 'primary', onclick: () => void resumeGame() }, 'Carry it on'),
                h(
                  'button',
                  {
                    type: 'button',
                    onclick: () => {
                      forgetHost();
                      void createGame();
                    },
                  },
                  'New lobby',
                ),
              ),
            )
          : h(
              'section',
              { class: 'panel invite' },
              h('h2', {}, 'Invite code'),
              h('p', { class: 'fine' }, 'This lobby has no code, so nobody can join it yet.'),
              h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => void createGame() }, 'Try again')),
            );

    const seats = lobby?.seats ?? [{ id: '', name: state.name.trim() || 'Player 1', classId: state.classId, here: true }];
    const mine = me();
    const className = (id: string) => content.classes.find((c) => c.id === id)?.name ?? '';
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Multiplayer'), h('span', { class: 'fine' }, !lobby ? 'Lobby' : host ? 'You are the host' : 'Waiting for the host')),
      invite,
      h(
        'section',
        { class: 'panel' },
        h('h2', {}, `Players (${seats.length} of ${slots})`),
        h(
          'ul',
          { class: 'seats' },
          Array.from({ length: slots }, (_, i) => {
            const s = seats[i];
            if (!s) return h('li', { class: 'open' }, h('span', { class: 'swatch' }), h('span', {}, 'Open'));
            const tags = [className(s.classId), i === 0 ? 'host' : '', i === mine ? 'you' : '', s.here ? '' : 'not connected'].filter(Boolean).join(', ');
            return h('li', {}, h('span', { class: 'swatch', style: `background:${OWNER_COLOR[i]}` }), h('strong', {}, s.name), h('span', { class: 'fine' }, tags));
          }),
        ),
        h(
          'label',
          { class: 'field' },
          h('span', {}, 'Your name'),
          h('input', {
            type: 'text',
            class: 'name-input',
            maxlength: 16,
            autocomplete: 'nickname',
            placeholder: `Player ${mine + 1}`,
            value: state.name,
            oninput: (e: Event) => (state.name = (e.target as HTMLInputElement).value),
            // Told to the others when the field is left, not on every letter.
            onchange: () => {
              saveName(state.name.trim());
              app.session?.rename(state.name);
            },
          }),
        ),
      ),
      classPick(lobby?.seats[mine]?.classId ?? state.classId, pickClass),
      runSettings(lobby?.mode ?? state.mode, host ? pickMode : null),
      host
        ? h(
            'section',
            { class: 'panel together' },
            h('h2', {}, 'Join a game'),
            h('p', { class: 'fine' }, 'To join someone else\'s lobby instead, type their invite code. That closes this one.'),
            h(
              'div',
              { class: 'join' },
              h(
                'label',
                { class: 'field' },
                h('span', {}, 'Invite code'),
                h('input', {
                  type: 'text',
                  class: 'code-input',
                  maxlength: CODE_LENGTH,
                  autocomplete: 'off',
                  autocapitalize: 'characters',
                  spellcheck: 'false',
                  placeholder: 'ABCD',
                  value: state.code,
                  oninput: (e: Event) => {
                    const input = e.target as HTMLInputElement;
                    state.code = input.value = tidyCode(input.value);
                    const join = root.querySelector<HTMLButtonElement>('#join');
                    if (join) join.disabled = state.code.length < CODE_LENGTH || state.connecting;
                  },
                  onkeydown: (e: Event) => {
                    if ((e as KeyboardEvent).key === 'Enter' && tidyCode(state.code).length === CODE_LENGTH) void joinGame();
                  },
                }),
              ),
              h('button', { type: 'button', id: 'join', disabled: code.length < CODE_LENGTH || state.connecting, onclick: () => void joinGame() }, 'Join'),
            ),
          )
        : null,
      h(
        'div',
        { class: 'dock' },
        message(),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', onclick: toMenu }, host ? 'Back' : 'Leave'),
          host
            ? h('button', { type: 'button', class: 'primary', disabled: !lobby, onclick: () => app.session?.start() }, seats.length > 1 ? `Start the run with ${seats.length} players` : 'Start the run')
            : null,
        ),
      ),
    ].filter((x): x is HTMLElement => x !== null);
  }

  /** Settings, in the three sections the owner asked for. Only the first has anything in it yet. */
  function settingsScreen(): HTMLElement[] {
    const speed = (value: Speed, name: string) =>
      h(
        'button',
        {
          type: 'button',
          class: state.speed === value ? 'on' : '',
          'aria-pressed': String(state.speed === value),
          onclick: () => {
            state.speed = value;
            saveChoices();
            render();
          },
        },
        name,
      );
    return [
      h('header', { class: 'top' }, h('h1', {}, 'Settings'), h('span', { class: 'fine' }, 'Prototype')),
      h('section', { class: 'panel settings' }, h('h2', {}, 'Gameplay'), h('p', { class: 'fine' }, 'How fast a fight plays back.'), h('div', { class: 'row pick' }, speed(1, 'Normal'), speed(2, 'Fast'), speed(4, 'Fastest'))),
      h('section', { class: 'panel settings' }, h('h2', {}, 'Audio'), h('p', { class: 'fine' }, 'The game has no sound yet. Volume settings will go here.')),
      h('section', { class: 'panel settings' }, h('h2', {}, 'Video'), h('p', { class: 'fine' }, 'Nothing to set yet. Display settings will go here.')),
      h('div', { class: 'dock' }, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: toMenu }, 'Back'))),
    ];
  }

  function byeScreen(): HTMLElement[] {
    return [
      h('header', { class: 'top title' }, h('h1', {}, 'Thanks for playing'), h('span', { class: 'fine' }, 'Prototype')),
      h('section', { class: 'panel' }, h('p', {}, 'You can close this tab now. A single player run is kept for next time.')),
      h('nav', { class: 'menu' }, h('button', { type: 'button', onclick: toMenu }, 'Back to the menu')),
    ];
  }

  return { menuScreen, soloScreen, lobbyScreen, settingsScreen, byeScreen };
}
