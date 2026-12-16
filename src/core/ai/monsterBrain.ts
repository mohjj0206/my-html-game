import type { TilePoint } from "../world/map";
export type MonsterBehavior="patrol"|"chase"|"attack"|"retreat";
export interface MonsterDecision {behavior:MonsterBehavior;target:TilePoint;reason:string;}
const distance=(a:TilePoint,b:TilePoint)=>Math.abs(a.col-b.col)+Math.abs(a.row-b.row);
export function decideMonsterBehavior(monster:TilePoint,player:TilePoint,home:TilePoint,turn:number,hp:number,maxHp:number):MonsterDecision {
 const range=distance(monster,player);
 if(hp<=maxHp*0.12&&range>1)return {behavior:"retreat",target:home,reason:"受傷過重，退回巢穴"};
 if(range<=2)return {behavior:"attack",target:player,reason:"玩家進入攻擊距離"};
 if(range<=7)return {behavior:"chase",target:player,reason:"察覺玩家並追擊"};
 const patrol=[{col:home.col+1,row:home.row},{col:home.col+1,row:home.row+1},{col:home.col,row:home.row+1},home][turn%4];
 return {behavior:"patrol",target:patrol,reason:"在領地附近巡邏"};
}