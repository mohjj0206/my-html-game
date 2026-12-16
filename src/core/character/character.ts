import { ITEMS, type EquipmentSlot } from "../inventory/items";

export type CharacterClass = "warrior" | "mage" | "ranger";

export interface Character {
  name: string;
  classId: CharacterClass;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  attack: number;
  defense: number;
  magic: number;
  gold: number;
  inventory: string[];
  equipment: Record<EquipmentSlot, string | null>;
}

const CLASS_STATS: Record<CharacterClass, Pick<Character, "maxHp" | "maxMp" | "attack" | "defense" | "magic">> = {
  warrior: { maxHp: 130, maxMp: 35, attack: 17, defense: 9, magic: 4 },
  mage: { maxHp: 82, maxMp: 100, attack: 8, defense: 4, magic: 19 },
  ranger: { maxHp: 100, maxMp: 65, attack: 14, defense: 6, magic: 9 }
};

export const CLASS_LABELS: Record<CharacterClass, string> = {
  warrior: "戰士",
  mage: "法師",
  ranger: "遊俠"
};

export function createCharacter(classId: CharacterClass = "warrior", name = "冒險者"): Character {
  const stats = CLASS_STATS[classId];
  return {
    name, classId, level: 1, xp: 0, xpToNext: 100,
    hp: stats.maxHp, maxHp: stats.maxHp, mp: stats.maxMp, maxMp: stats.maxMp,
    attack: stats.attack, defense: stats.defense, magic: stats.magic,
    gold: 0, inventory: [], equipment: { weapon: null, armor: null }
  };
}

export function changeCharacterClass(character: Character, classId: CharacterClass): Character {
  const fresh = createCharacter(classId, character.name);
  const weapon = character.equipment.weapon ? ITEMS[character.equipment.weapon] : undefined;
  const armor = character.equipment.armor ? ITEMS[character.equipment.armor] : undefined;
  const weaponBonus = weapon?.kind === "equipment" ? weapon.attackBonus : 0;
  const armorBonus = armor?.kind === "equipment" ? armor.defenseBonus : 0;
  return {
    ...fresh,
    level: character.level,
    xp: character.xp,
    xpToNext: character.xpToNext,
    hp: fresh.maxHp,
    mp: fresh.maxMp,
    gold: character.gold,
    inventory: [...character.inventory],
    equipment: { ...character.equipment },
    attack: fresh.attack + Math.max(0, character.level - 1) * 2 + weaponBonus,
    defense: fresh.defense + Math.floor(Math.max(0, character.level - 1) / 2) + armorBonus,
    magic: fresh.magic + Math.max(0, character.level - 1) * 2
  };
}
