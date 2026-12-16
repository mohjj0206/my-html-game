import type { TilePoint } from "./map";
import { findPath } from "./pathfinding";
import { FOREST_MAP, FOREST_SLIME_START, isForestWalkable } from "./forest";
import { createMonster, type MonsterId, type MonsterState } from "../combat/monsters";

const tileDistance = (a: TilePoint, b: TilePoint): number =>
  Math.abs(a.col - b.col) + Math.abs(a.row - b.row);

const tileKey = (tile: TilePoint): string => `${tile.col},${tile.row}`;

/** Select a reachable spawn tile away from the player and existing forest residents. */
export function chooseForestEncounterSpawn(
  playerTile: TilePoint,
  occupiedTiles: readonly TilePoint[] = [],
  random: () => number = Math.random
): TilePoint {
  const occupied = new Set(occupiedTiles.map(tileKey));
  const candidates: TilePoint[] = [];
  FOREST_MAP.forEach((line, row) => {
    for (let col = 0; col < line.length; col += 1) {
      const tile = { col, row };
      if (!isForestWalkable(col, row) || occupied.has(tileKey(tile))) continue;
      if (tileDistance(playerTile, tile) < 4) continue;
      if (findPath(playerTile, tile, isForestWalkable).length === 0) continue;
      candidates.push(tile);
    }
  });
  candidates.sort((a, b) => a.row - b.row || a.col - b.col);
  if (candidates.length === 0) return { ...FOREST_SLIME_START };
  const value = Math.max(0, Math.min(0.999999, random()));
  return { ...candidates[Math.floor(value * candidates.length)] };
}

/** Keep early waves approachable; introduce a tougher wolf encounter every third wave. */
export function forestMonsterForWave(wave: number): MonsterId {
  return Math.max(1, Math.floor(wave)) % 3 === 0 ? "wolf" : "slime";
}

/** Scale encounter stats in small steps so later waves remain progressively challenging. */
export function scaleMonsterForWave(monster: MonsterState, wave: number): MonsterState {
  const tier = Math.max(0, Math.floor((Math.max(1, wave) - 1) / 3));
  if (tier === 0) return { ...monster };
  const maxHp = Math.round(monster.maxHp * (1 + tier * 0.12));
  return {
    ...monster,
    maxHp,
    hp: maxHp,
    attack: monster.attack + tier * 2,
    defense: monster.defense + Math.floor(tier / 2),
    xpReward: monster.xpReward + tier * 8,
    goldMin: monster.goldMin + tier,
    goldMax: monster.goldMax + tier * 2
  };
}
