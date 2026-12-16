import { createCharacter, type Character } from "../character/character";
import { playerAttack, monsterAttack, skillForClass } from "../combat/combat";
import { createMonster, type MonsterId } from "../combat/monsters";
import { grantExperience } from "../progression/progression";
import type { Agent } from "./agents";
export interface PartyCombatResult { won:boolean; rounds:number; monsterName:string; xp:number; members:Array<{agent:Agent;character:Character}>; events:string[]; }
function characterFor(agent:Agent):Character {
 const base=createCharacter(agent.classId,agent.name), level=agent.adventureLevel??1;
 return {...base,level,xp:(agent.adventureXp??0)%(level*100),xpToNext:level*100,hp:Math.max(1,Math.floor(base.maxHp*(0.25+agent.stamina/135))),mp:Math.floor(base.maxMp*0.7),attack:base.attack+(level-1)*2,defense:base.defense+Math.floor((level-1)/2),magic:base.magic+(level-1)*2};
}
export function simulatePartyCombat(agents:readonly [Agent,Agent],monsterId:MonsterId):PartyCombatResult {
 const members=agents.map(agent=>({agent,character:characterFor(agent)})), monster=createMonster(monsterId), events:string[]=[];
 const order=[...members].sort((a,b)=>{const rank=(id:Agent["classId"])=>id==="warrior"?0:id==="ranger"?1:2;return rank(a.agent.classId)-rank(b.agent.classId)||a.agent.id.localeCompare(b.agent.id);});
 let rounds=0;
 while(monster.hp>0&&members.some(member=>member.character.hp>0)&&rounds<12){
  rounds++;
  for(const member of order){if(member.character.hp<=0||monster.hp<=0)continue;const skill=rounds%2===1?skillForClass(member.agent.classId):undefined;const hit=playerAttack(member.character,monster,skill);member.character=hit.character;Object.assign(monster,hit.monster);events.push(member.agent.name+(skill?"施放職業技能":"普通攻擊")+"，造成 "+hit.damage+" 傷害。");}
  if(monster.hp<=0)break;
  const alive=members.filter(member=>member.character.hp>0);
  const target=alive.find(member=>member.agent.classId==="warrior")??alive.slice().sort((a,b)=>a.character.hp-b.character.hp||a.agent.id.localeCompare(b.agent.id))[0];
  if(target){const hit=monsterAttack(target.character,monster);target.character=hit.character;events.push(monster.name+"反擊"+target.agent.name+"，造成 "+hit.damage+" 傷害。");}
 }
 const won=monster.hp<=0;events.push(won?"隊伍擊敗"+monster.name+"。":"隊伍體力耗盡，撤退整補。");
 return {won,rounds,monsterName:monster.name,xp:won?monster.xpReward:0,members,events};
}