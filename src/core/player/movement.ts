import type { TilePoint } from "../world/map";

export type MoveDirection = "up" | "right" | "down" | "left";

const DELTAS: Record<MoveDirection, TilePoint> = {
  up: { col: -1, row: -1 },
  right: { col: 1, row: -1 },
  down: { col: 1, row: 1 },
  left: { col: -1, row: 1 }
};

/** Returns the next tile, or null when terrain or world bounds block movement. */
export function nextPlayerTile(
  current: TilePoint,
  direction: MoveDirection,
  isOpen: (col: number, row: number) => boolean
): TilePoint | null {
  const delta = DELTAS[direction];
  const next = { col: current.col + delta.col, row: current.row + delta.row };
  return isOpen(next.col, next.row) ? next : null;
}
