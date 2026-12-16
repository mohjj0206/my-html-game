# 異界紀元｜技術架構與開發原則

## 產品方向
2D 等角視角奇幻 MUD，原創世界「艾瑟蘭大陸」。AI 冒險者具有人格、日程、目標與自主行動；世界在玩家離線時以有限度、冪等的時間結算持續演化。

## 架構約束
- Core 使用純 TypeScript，不直接依賴 Phaser、Electron、Supabase 或瀏覽器 DOM。
- Phaser 僅負責呈現、輸入與動畫；傷害、經驗、掉落與獎勵由遊戲核心決定。
- 本機單機不依賴雲端或 LLM 金鑰；LLM 只用於自然語言互動，不裁定遊戲數值。
- GitHub Pages 只託管前端；持續運作的雲端世界必須由獨立 Node.js 服務負責。

## AI 行為
- Utility AI + 有限狀態機負責日程、休息、採集、探索、狩獵與返回。
- AI 狩獵呼叫與玩家相同的 `playerAttack`、`monsterAttack`、`grantExperience`、`rollLoot` 核心規則。
- 每次遭遇以 agent ID 與遭遇 ID 建立可重現的隨機序列；同一輸入必須產生相同戰鬥結果與掉落。
- 森林中正在狩獵的 AI 以穩定排序配成雙人小隊；無配對者仍可獨立行動。
- AI 個人戰績、經驗、金幣與掉落清單保存在世界狀態；存檔解析接受缺少新增欄位的舊版 AI 個體，並以預設值相容。

## 離線與持久化
- 存檔具版本號與欄位驗證；離線結算上限 8 小時。
- 同一時間戳重複登入不會重複推進模擬。
- Browser localStorage 是目前原型 Adapter；Electron/SQLite 與雲端 Postgres 尚未實作。

## 里程碑
- M1 專案骨架與 CI。
- M2 等角地圖、角色移動、碰撞與場景。
- M3 戰鬥、技能、掉落、任務與存檔。
- M4 AI 人格、Utility AI、日程、自主狩獵與基礎組隊。
- M5 AI 記憶、關係、對話與玩家互動。
- M6 Electron Portable、SQLite、雲端持久化與世界服務。
- M7 整合、效能、安全與端到端驗收。
- M8 Alpha 部署。

## 驗收底線
`npm run typecheck`、`npm run test` 與 `npm run build` 必須通過；獎勵必須由核心規則計算，離線結算必須有上限；前端不得包含私密金鑰。
