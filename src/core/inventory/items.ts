import type { Character } from "../character/character";

export type EquipmentSlot = "weapon" | "armor";
export type ItemDefinition =
  | { name: string; kind: "equipment"; slot: EquipmentSlot; attackBonus: number; defenseBonus: number; description: string }
  | { name: string; kind: "consumable"; hpRestore: number; mpRestore: number; description: string }
  | { name: string; kind: "material"; description: string };

export const ITEMS: Record<string, ItemDefinition> = {
  "鐵劍": { name: "鐵劍", kind: "equipment", slot: "weapon", attackBonus: 4, defenseBonus: 0, description: "攻擊力 +4" },
  "木弓": { name: "木弓", kind: "equipment", slot: "weapon", attackBonus: 2, defenseBonus: 0, description: "攻擊力 +2" },
  "皮革護甲": { name: "皮革護甲", kind: "equipment", slot: "armor", attackBonus: 0, defenseBonus: 3, description: "防禦力 +3" },
  "治療藥水": { name: "治療藥水", kind: "consumable", hpRestore: 45, mpRestore: 0, description: "恢復 45 點生命" },
  "魔力藥水": { name: "魔力藥水", kind: "consumable", hpRestore: 0, mpRestore: 35, description: "恢復 35 點魔力" },
  "黏液核心": { name: "黏液核心", kind: "material", description: "帶有微弱魔力的素材" },
  "野狼毛皮": { name: "野狼毛皮", kind: "material", description: "可用於製作皮革裝備的素材" },
  "精英徽記": { name: "精英徽記", kind: "material", description: "擊敗森林菁英怪物後取得的特殊憑證" }
};

export function isEquipmentItem(name: string): boolean {
  return ITEMS[name]?.kind === "equipment";
}

export function equipItem(character: Character, itemName: string): { character: Character; success: boolean; message: string } {
  const item = ITEMS[itemName];
  if (!item || item.kind !== "equipment") {
    return { character, success: false, message: "這件物品無法裝備。" };
  }
  if (!character.inventory.includes(itemName)) {
    return { character, success: false, message: "背包中沒有這件裝備。" };
  }
  const previousName = character.equipment[item.slot];
  const previous = previousName ? ITEMS[previousName] : undefined;
  const previousAttack = previous?.kind === "equipment" ? previous.attackBonus : 0;
  const previousDefense = previous?.kind === "equipment" ? previous.defenseBonus : 0;
  const nextInventory = character.inventory.filter((name, index) => name !== itemName || index !== character.inventory.indexOf(itemName));
  if (previousName) nextInventory.push(previousName);
  return {
    success: true,
    message: previousName ? `已裝備 ${itemName}，卸下的 ${previousName} 放回背包。` : `已裝備 ${itemName}。`,
    character: {
      ...character,
      equipment: { ...character.equipment, [item.slot]: itemName },
      attack: character.attack - previousAttack + item.attackBonus,
      defense: character.defense - previousDefense + item.defenseBonus,
      inventory: nextInventory
    }
  };
}

export function useConsumable(character: Character, itemName: string): { character: Character; success: boolean; message: string } {
  const item = ITEMS[itemName];
  if (!item || item.kind !== "consumable") {
    return { character, success: false, message: "這件物品不是消耗品。" };
  }
  if (!character.inventory.includes(itemName)) {
    return { character, success: false, message: `背包中沒有${itemName}。` };
  }
  const next = {
    ...character,
    hp: Math.min(character.maxHp, character.hp + item.hpRestore),
    mp: Math.min(character.maxMp, character.mp + item.mpRestore),
    inventory: character.inventory.filter((name, index) => name !== itemName || index !== character.inventory.indexOf(itemName))
  };
  return { character: next, success: true, message: `使用${itemName}，恢復生命 ${next.hp - character.hp}、魔力 ${next.mp - character.mp}。` };
}
