import type { TilePoint } from "./map";

const DIRECTIONS: readonly TilePoint[] = [
  { col: -1, row: -1 },
  { col: 1, row: -1 },
  { col: 1, row: 1 },
  { col: -1, row: 1 }
];

const keyOf = ({ col, row }: TilePoint): string => `${col},${row}`;
const sameTile = (a: TilePoint, b: TilePoint): boolean => a.col === b.col && a.row === b.row;

/** Breadth-first path search on the four isometric movement directions. */
export function findPath(
  start: TilePoint,
  goal: TilePoint,
  isOpen: (col: number, row: number) => boolean,
  blocked: ReadonlySet<string> = new Set()
): TilePoint[] {
  if (sameTile(start, goal)) return [];
  if (!isOpen(goal.col, goal.row) || blocked.has(keyOf(goal))) return [];

  const queue: TilePoint[] = [start];
  const visited = new Set<string>([keyOf(start)]);
  const previous = new Map<string, string>();
  const points = new Map<string, TilePoint>([[keyOf(start), start]]);
  let found = false;

  for (let cursor = 0; cursor < queue.length && !found; cursor += 1) {
    const current = queue[cursor];
    for (const direction of DIRECTIONS) {
      const next = { col: current.col + direction.col, row: current.row + direction.row };
      const nextKey = keyOf(next);
      if (visited.has(nextKey) || blocked.has(nextKey) || !isOpen(next.col, next.row)) continue;
      visited.add(nextKey);
      previous.set(nextKey, keyOf(current));
      points.set(nextKey, next);
      if (sameTile(next, goal)) {
        found = true;
        break;
      }
      queue.push(next);
    }
  }

  if (!found) return [];
  const path: TilePoint[] = [];
  let cursor = keyOf(goal);
  while (cursor !== keyOf(start)) {
    const point = points.get(cursor);
    const parent = previous.get(cursor);
    if (!point || !parent) return [];
    path.unshift(point);
    cursor = parent;
  }
  return path;
}
