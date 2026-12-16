/** Pure world rules: no Phaser, Electron, browser or cloud dependencies. */
export const TILE_HALF_WIDTH = 24;
export const TILE_HALF_HEIGHT = 12;
export const WORLD_ORIGIN_X = 480;
export const WORLD_ORIGIN_Y = 58;

export const VILLAGE_MAP = [
  "TTTTTTTTTTTTTTTTTTTTTT",
  "TGGGGGGGGGGGGGGGGGGGGT",
  "TGGGGGGGGGGGGGGGGGGGGT",
  "TGGGGGGGPPPPPPPPGGGGGT",
  "TGGGGGGGPGGGGGGPGGGGGT",
  "TGGGGGGGPGGGGPPPPGGGGT",
  "TGGGGGGGPGGGGGGGPGGGGT",
  "TGGGGGGGPPPPPPPPPGGGGT",
  "TGGGGGGGGGGGGGGGPGGGGT",
  "TGGGGGGGGGGGGGGGPGGGGT",
  "TGGGGGGGPPPPPPPPPGGGGT",
  "TGGGGGGGPGGGGGGGGGGGGT",
  "TGGGGGGGPGGGGGGGGGGGGT",
  "TGGGGGGGPPPPPPPPGGGGGT",
  "TGGGGGGGGGGGGGGGGGGGGT",
  "TGGGGGGGGGGGGGGGGGGGGT",
  "TGGGGGGGGGGGGGGGGGGGGT",
  "TTTTTTTTTTTTTTTTTTTTTT"
] as const;

export type TileKind = "grass" | "path" | "tree" | "water";
export interface TilePoint { col: number; row: number; }

export function tileKindAt(col: number, row: number): TileKind {
  const value = VILLAGE_MAP[row]?.[col];
  if (value === "P") return "path";
  if (value === "T") return "tree";
  if (value === "W") return "water";
  return "grass";
}

export function isWalkable(col: number, row: number): boolean {
  return col >= 0 && row >= 0 && row < VILLAGE_MAP.length &&
    col < VILLAGE_MAP[row].length &&
    tileKindAt(col, row) !== "tree" && tileKindAt(col, row) !== "water";
}

export function tileToScreen(point: TilePoint): { x: number; y: number } {
  return {
    x: WORLD_ORIGIN_X + (point.col - point.row) * TILE_HALF_WIDTH,
    y: WORLD_ORIGIN_Y + (point.col + point.row) * TILE_HALF_HEIGHT
  };
}

export function screenToTile(x: number, y: number): TilePoint {
  const isoX = (x - WORLD_ORIGIN_X) / TILE_HALF_WIDTH;
  const isoY = (y - WORLD_ORIGIN_Y) / TILE_HALF_HEIGHT;
  return {
    col: Math.round((isoX + isoY) / 2),
    row: Math.round((isoY - isoX) / 2)
  };
}
