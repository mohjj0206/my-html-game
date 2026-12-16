import type { TilePoint } from "../world/map";

export interface ResidentDefinition {
  id: string;
  name: string;
  role: string;
  color: number;
  start: TilePoint;
  route: TilePoint[];
  greeting: string;
}

export const VILLAGE_RESIDENTS: ResidentDefinition[] = [
  {
    id: "lia",
    name: "莉亞",
    role: "村莊藥草師",
    color: 0xb9a0d4,
    start: { col: 7, row: 8 },
    route: [{ col: 7, row: 8 }, { col: 8, row: 7 }, { col: 9, row: 8 }, { col: 8, row: 9 }],
    greeting: "早安，旅人！森林邊緣最近長出新的月光草。若你要前往幽暗森林，記得留意自己的傷勢。"
  },
  {
    id: "torn",
    name: "托恩",
    role: "村莊守衛",
    color: 0xc69a68,
    start: { col: 13, row: 9 },
    route: [{ col: 13, row: 9 }, { col: 14, row: 8 }, { col: 15, row: 9 }, { col: 14, row: 10 }],
    greeting: "我是托恩，負責晨曦村的巡邏。村外的林地還算平靜，但天黑後別離開道路太遠。"
  },
  {
    id: "milo",
    name: "米洛",
    role: "旅行商人",
    color: 0x83a9b5,
    start: { col: 8, row: 12 },
    route: [{ col: 8, row: 12 }, { col: 9, row: 11 }, { col: 10, row: 12 }, { col: 9, row: 13 }],
    greeting: "嘿！我走過不少地方。等你準備好離開村子，我可以告訴你幾條比較安全的路。"
  }
];
