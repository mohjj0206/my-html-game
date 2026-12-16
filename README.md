# 異界紀元｜Chronicles of the Living Realm

**一個永遠有人冒險的世界。**

《異界紀元》是一款原創奇幻世界的 2D 等角視角 MUD。玩家將進入艾瑟蘭大陸，與具有自主生活、目標、關係與記憶的 AI 冒險者共同探索世界。

## 目前進度
- [x] M1 專案骨架與技術基線
- [ ] M2 等角地圖、角色移動與碰撞
- [ ] M3 基礎戰鬥與角色成長
- [ ] M4 AI 居民自主行為
- [ ] M5 AI 社會與玩家互動
- [ ] M6 世界持久化與離線模擬
- [ ] M7 整合驗收
- [ ] M8 Alpha 部署

## 本機開發
需要 Node.js 20 或更新版本。執行 npm install、npm run dev 即可啟動本機開發伺服器。正式建置請執行 npm run build。

完整設計原則請見 docs/architecture.md。

## 安全提醒
前端只放公開設定。任何資料庫 service-role key、LLM API key 或伺服器秘密都不得提交到此公開 Repository。
