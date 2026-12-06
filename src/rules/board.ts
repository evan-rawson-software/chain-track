// The track: where pieces sit, and whether an arrangement is legal.
//
// Fit rules:
//  - a piece lies wholly inside its owner's section;
//  - two pieces never overlap;
//  - where two pieces touch, the right connector of the first equals the left
//    connector of the second. This holds across the seam between two sections;
//  - an empty slot is always allowed, and a piece next to one needs no match there.

import type { Board, Defs, OpResult, PieceDef, PieceInstance } from './types';

export interface Placement {
  uid: string;
  owner: number;
  def: PieceDef;
  /** Global slot the piece starts at, and the last one it covers. */
  start: number;
  end: number;
}

export function totalSlots(board: Board): number {
  return board.sectionLength * board.sections.length;
}

export function sectionOf(board: Board, globalSlot: number): number {
  return Math.floor(globalSlot / board.sectionLength);
}

export function defOf(board: Board, defs: Defs, uid: string): PieceDef {
  const piece = board.pieces[uid];
  if (!piece) throw new Error(`Unknown piece ${uid}`);
  const def = defs[piece.def];
  if (!def) throw new Error(`Unknown piece definition ${piece.def}`);
  return def;
}

/** Every piece on the track, left to right. */
export function placements(board: Board, defs: Defs): Placement[] {
  const out: Placement[] = [];
  board.sections.forEach((section, owner) => {
    for (const p of section.placed) {
      const def = defOf(board, defs, p.uid);
      const start = owner * board.sectionLength + p.start;
      out.push({ uid: p.uid, owner, def, start, end: start + def.length - 1 });
    }
  });
  return out.sort((a, b) => a.start - b.start);
}

/** For each global slot, the uid of the piece covering it, or null. */
export function occupancy(board: Board, defs: Defs): (string | null)[] {
  const slots: (string | null)[] = new Array(totalSlots(board)).fill(null);
  for (const p of placements(board, defs)) {
    for (let s = p.start; s <= p.end && s < slots.length; s++) slots[s] = p.uid;
  }
  return slots;
}

/** The first problem with the board, or null when the arrangement is legal. */
export function findProblem(board: Board, defs: Defs): string | null {
  const len = board.sectionLength;
  const seen = new Set<string>();
  for (let owner = 0; owner < board.sections.length; owner++) {
    const section = board.sections[owner];
    for (const uid of [...section.placed.map((p) => p.uid), ...section.bench]) {
      const piece = board.pieces[uid];
      if (!piece) return `Unknown piece ${uid}.`;
      if (piece.owner !== owner) return `${defOf(board, defs, uid).name} belongs to another player.`;
      if (seen.has(uid)) return `${defOf(board, defs, uid).name} is in two places.`;
      seen.add(uid);
    }
    for (const p of section.placed) {
      const def = defOf(board, defs, p.uid);
      if (!Number.isInteger(p.start) || p.start < 0 || p.start + def.length > len) {
        return `${def.name} does not fit inside the section there.`;
      }
    }
  }
  const placed = placements(board, defs);
  for (let i = 1; i < placed.length; i++) {
    const a = placed[i - 1];
    const b = placed[i];
    if (b.start <= a.end) return `${b.def.name} overlaps ${a.def.name}.`;
    if (b.start === a.end + 1 && a.def.right !== b.def.left) {
      return `${a.def.name} ends in ${a.def.right}, but ${b.def.name} starts with ${b.def.left}.`;
    }
  }
  return null;
}

function cloneBoard(board: Board): Board {
  return {
    sectionLength: board.sectionLength,
    pieces: board.pieces,
    sections: board.sections.map((s) => ({
      placed: s.placed.map((p) => ({ ...p })),
      bench: [...s.bench],
    })),
  };
}

function lift(board: Board, uid: string): void {
  for (const section of board.sections) {
    section.placed = section.placed.filter((p) => p.uid !== uid);
    section.bench = section.bench.filter((b) => b !== uid);
  }
}

function finish(board: Board, defs: Defs): OpResult<Board> {
  for (const section of board.sections) section.placed.sort((a, b) => a.start - b.start);
  const problem = findProblem(board, defs);
  return problem ? { ok: false, reason: problem } : { ok: true, value: board };
}

function ownerOf(board: Board, uid: string): PieceInstance {
  const piece = board.pieces[uid];
  if (!piece) throw new Error(`Unknown piece ${uid}`);
  return piece;
}

/** Where a piece is now: its local start slot, or null when it is on the bench. */
export function locate(board: Board, uid: string): { owner: number; start: number | null } {
  const owner = ownerOf(board, uid).owner;
  const placed = board.sections[owner].placed.find((p) => p.uid === uid);
  return { owner, start: placed ? placed.start : null };
}

/** Put a piece on its owner's section at a local slot, from the bench or from elsewhere on the track. */
export function movePiece(board: Board, defs: Defs, uid: string, start: number): OpResult<Board> {
  const next = cloneBoard(board);
  const owner = ownerOf(board, uid).owner;
  lift(next, uid);
  next.sections[owner].placed.push({ uid, start });
  return finish(next, defs);
}

/** Take a piece off the track and put it on its owner's bench. */
export function benchPiece(board: Board, defs: Defs, uid: string): OpResult<Board> {
  const where = locate(board, uid);
  if (where.start === null) return { ok: false, reason: 'That piece is already on the bench.' };
  const next = cloneBoard(board);
  lift(next, uid);
  next.sections[where.owner].bench.push(uid);
  return finish(next, defs);
}

/**
 * Exchange two pieces of the same owner. Two track pieces trade start slots.
 * A track piece and a bench piece trade places: the bench piece takes the
 * other's start slot.
 */
export function swapPieces(board: Board, defs: Defs, a: string, b: string): OpResult<Board> {
  if (a === b) return { ok: false, reason: 'Pick two different pieces.' };
  const wa = locate(board, a);
  const wb = locate(board, b);
  if (wa.owner !== wb.owner) return { ok: false, reason: 'You can only swap your own pieces.' };
  if (wa.start === null && wb.start === null) {
    return { ok: false, reason: 'Both pieces are on the bench.' };
  }
  const next = cloneBoard(board);
  const section = next.sections[wa.owner];
  const benchIndexA = section.bench.indexOf(a);
  const benchIndexB = section.bench.indexOf(b);
  lift(next, a);
  lift(next, b);
  const put = (uid: string, start: number | null, benchIndex: number) => {
    if (start === null) section.bench.splice(Math.max(0, benchIndex), 0, uid);
    else section.placed.push({ uid, start });
  };
  put(a, wb.start, benchIndexB);
  put(b, wa.start, benchIndexA);
  return finish(next, defs);
}

/** Every local slot the piece could legally start at in its owner's section. */
export function legalStarts(board: Board, defs: Defs, uid: string): number[] {
  const def = defOf(board, defs, uid);
  const out: number[] = [];
  for (let start = 0; start + def.length <= board.sectionLength; start++) {
    if (movePiece(board, defs, uid, start).ok) out.push(start);
  }
  return out;
}

/** An empty board with every piece on its owner's bench. */
export function emptyBoard(sectionLength: number, hands: PieceInstance[][]): Board {
  const pieces: Record<string, PieceInstance> = {};
  const sections = hands.map((hand) => {
    for (const piece of hand) pieces[piece.uid] = piece;
    return { placed: [], bench: hand.map((p) => p.uid) };
  });
  return { sectionLength, pieces, sections };
}
