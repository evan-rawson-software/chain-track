// Carrying messages between players' devices. The game is a static page with
// no server of its own, so devices talk to each other directly (WebRTC). They
// find each other through PeerJS's free public broker, using the invite code:
// the host registers under the code and the others look it up. No account is
// needed and the broker carries no game data once two devices are connected.
//
// For testing there is a second way that needs no network at all: pages open
// in the same browser talk over a BroadcastChannel (?net=local in the address).

import { Peer } from 'peerjs';
import type { DataConnection, PeerOptions } from 'peerjs';
import type { ToGuest, ToHost } from './protocol';

export interface HostHandlers {
  /** `from` names the connection, not the player: the player says who they are in their first message. */
  message(from: string, msg: ToHost): void;
  gone(from: string): void;
}

export interface HostLink {
  send(to: string, msg: ToGuest): void;
  close(): void;
}

export interface GuestHandlers {
  message(msg: ToGuest): void;
  /** The connection to the host was lost. */
  gone(): void;
}

export interface GuestLink {
  send(msg: ToHost): void;
  close(): void;
}

/** Thrown when a host asks for a code another game is using. */
export const CODE_TAKEN = 'That code is in use.';
export const NO_SUCH_GAME = 'No game has that code. Check it with the host, who must keep their page open.';

const query = () => new URLSearchParams(window.location.search);
const useLocal = () => query().get('net') === 'local';
const peerName = (code: string) => `chain-track-game-${code}`;

/** A broker other than the public one, for testing: ?peer=localhost:9000. */
function peerOptions(): PeerOptions {
  const own = query().get('peer');
  if (!own) return {};
  const [host, port] = own.split(':');
  return { host, port: Number(port) || 9000, path: '/', secure: false };
}

// ---- over PeerJS ----------------------------------------------------------

function hostByPeer(code: string, handlers: HostHandlers): Promise<HostLink> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(peerName(code), peerOptions());
    const conns = new Map<string, DataConnection>();
    let open = false;
    peer.on('open', () => {
      open = true;
      resolve({
        send: (to, msg) => conns.get(to)?.send(msg),
        close: () => peer.destroy(),
      });
    });
    peer.on('connection', (conn) => {
      conns.set(conn.connectionId, conn);
      const gone = () => {
        if (conns.delete(conn.connectionId)) handlers.gone(conn.connectionId);
      };
      // A page that is closed says goodbye if it can. Without that, a lost connection takes a while to notice.
      conn.on('data', (data) => ((data as { leaving?: boolean }).leaving ? gone() : handlers.message(conn.connectionId, data as ToHost)));
      conn.on('close', gone);
      conn.on('error', gone);
    });
    // Losing the broker does not end the game: players already connected stay connected. Try to get it back for latecomers.
    peer.on('disconnected', () => {
      if (!peer.destroyed) window.setTimeout(() => !peer.destroyed && peer.reconnect(), 2000);
    });
    peer.on('error', (err) => {
      if (!open) reject(new Error(err.type === 'unavailable-id' ? CODE_TAKEN : `Could not reach the service that connects players (${err.type}).`));
    });
  });
}

function guestByPeer(code: string, handlers: GuestHandlers): Promise<GuestLink> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(peerOptions());
    let joined = false;
    const fail = (reason: string) => {
      if (joined) return;
      peer.destroy();
      reject(new Error(reason));
    };
    const timer = window.setTimeout(() => fail('The host did not answer. Check the code, and that the host still has the game open.'), 15000);
    peer.on('open', () => {
      const conn = peer.connect(peerName(code), { reliable: true, serialization: 'json' });
      const goodbye = () => {
        try {
          conn.send({ leaving: true });
        } catch {
          // The connection has gone already.
        }
      };
      conn.on('open', () => {
        joined = true;
        window.clearTimeout(timer);
        window.addEventListener('pagehide', goodbye);
        resolve({
          send: (msg) => conn.send(msg),
          close: () => {
            goodbye();
            window.setTimeout(() => peer.destroy(), 200);
          },
        });
      });
      conn.on('data', (data) => handlers.message(data as ToGuest));
      conn.on('close', () => joined && handlers.gone());
      conn.on('error', () => (joined ? handlers.gone() : fail(NO_SUCH_GAME)));
    });
    peer.on('error', (err) => {
      window.clearTimeout(timer);
      fail(err.type === 'peer-unavailable' ? NO_SUCH_GAME : `Could not reach the service that connects players (${err.type}).`);
    });
  });
}

// ---- over a BroadcastChannel, for pages in one browser --------------------

interface Packet {
  to: string;
  from: string;
  kind: 'msg' | 'ping' | 'pong' | 'bye';
  msg?: unknown;
}

function hostByChannel(code: string, handlers: HostHandlers): Promise<HostLink> {
  const channel = new BroadcastChannel(peerName(code));
  channel.onmessage = (e: MessageEvent<Packet>) => {
    const p = e.data;
    if (p.to !== 'host') return;
    if (p.kind === 'ping') channel.postMessage({ to: p.from, from: 'host', kind: 'pong' } satisfies Packet);
    else if (p.kind === 'bye') handlers.gone(p.from);
    else if (p.kind === 'msg') handlers.message(p.from, p.msg as ToHost);
  };
  return Promise.resolve({
    send: (to, msg) => channel.postMessage({ to, from: 'host', kind: 'msg', msg } satisfies Packet),
    close: () => channel.close(),
  });
}

function guestByChannel(code: string, handlers: GuestHandlers): Promise<GuestLink> {
  return new Promise((resolve, reject) => {
    const channel = new BroadcastChannel(peerName(code));
    const me = `guest-${Math.random().toString(36).slice(2)}`;
    const timer = window.setTimeout(() => {
      channel.close();
      reject(new Error(NO_SUCH_GAME));
    }, 600);
    channel.onmessage = (e: MessageEvent<Packet>) => {
      const p = e.data;
      if (p.to !== me) return;
      if (p.kind === 'pong') {
        window.clearTimeout(timer);
        resolve({
          send: (msg) => channel.postMessage({ to: 'host', from: me, kind: 'msg', msg } satisfies Packet),
          close: () => {
            channel.postMessage({ to: 'host', from: me, kind: 'bye' } satisfies Packet);
            channel.close();
          },
        });
      } else if (p.kind === 'msg') handlers.message(p.msg as ToGuest);
    };
    window.addEventListener('pagehide', () => {
      try {
        channel.postMessage({ to: 'host', from: me, kind: 'bye' } satisfies Packet);
      } catch {
        // Already closed: the host has been told.
      }
    });
    channel.postMessage({ to: 'host', from: me, kind: 'ping' } satisfies Packet);
  });
}

/** Open a game under this code, for others to join. Fails with CODE_TAKEN if the code is in use. */
export function openHost(code: string, handlers: HostHandlers): Promise<HostLink> {
  return useLocal() ? hostByChannel(code, handlers) : hostByPeer(code, handlers);
}

/** Connect to the game hosted under this code. */
export function openGuest(code: string, handlers: GuestHandlers): Promise<GuestLink> {
  return useLocal() ? guestByChannel(code, handlers) : guestByPeer(code, handlers);
}
