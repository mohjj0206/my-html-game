import type { TilePoint } from "./map";

export const FOREST_MAP = [
  "TTTTTTTTTTTTTTTTTTTT",
  "TGGGGGGGGGGGGGGGGGGT",
  "TGGGGGGGGPPPGGGGGGGT",
  "TGGGGGGGGPGGGGGGGGGT",
  "TGGGGGGGGPGGGGGGGGGT",
  "TGGGGGGGGPPPPPPGGGGT",
  "TGGGGGGGGGGGGGPGGGGT",
  "TGGGGGGGGGGGGGPGGGGT",
  "TGGGGGGGGGGGGGPGGGGT",
  "TGGGGGGGGPPPPPPGGGGT",
  "TGGGGGGGGPGGGGGGGGGT",
  "TGGGGGGGGPGGGGGGGGGT",
  "TGGGGGGGGPPPPPPGGGGT",
  "TGGGGGGGGGGGGGGGGGGT",
  "TGGGGGGGGGGGGGGGGGGT",
  "TTTTTTTTTTTTTTTTTTTT"
] as const;

export const FOREST_START: TilePoint = { col: 8, row: 8 };
export const FOREST_RETURN: TilePoint = { col: 8, row: 8 };
export const FOREST_SLIME_START: TilePoint = { col: 12, row: 8 };

export function isForestWalkable(col: number, row: number): boolean {
  return row >= 0 && row < FOREST_MAP.length &&
    col >= 0 && col < FOREST_MAP[row].length &&
    FOREST_MAP[row][col] !== "T" && FOREST_MAP[row][col] !== "W";
}
