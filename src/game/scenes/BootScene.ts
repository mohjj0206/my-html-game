import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
export class BootScene extends Phaser.Scene {
  constructor() { super("BootScene"); }
  create(): void {
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;
    const backdrop = this.add.graphics();
    backdrop.fillGradientStyle(0x284b3d, 0x284b3d, 0x17251f, 0x17251f, 1);
    backdrop.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.add.circle(centerX, centerY - 42, 104, 0xd4b879, 0.07);
    this.add.circle(centerX, centerY - 42, 72, 0xd4b879, 0.08);
    const title = this.add.text(centerX, centerY - 42, "晨 曦 村", {
      fontFamily: "Georgia, serif", fontSize: "42px", color: "#f3e6c7", letterSpacing: 12
    }).setOrigin(0.5);
    this.add.text(centerX, centerY + 18, "艾瑟蘭大陸 · 世界核心已啟動", {
      fontFamily: "Arial, sans-serif", fontSize: "16px", color: "#c3d0c2"
    }).setOrigin(0.5);
    this.add.text(centerX, centerY + 72, "等角地圖與冒險者系統將於下一階段加入", {
      fontFamily: "Arial, sans-serif", fontSize: "13px", color: "#91a397"
    }).setOrigin(0.5);
    this.add.text(18, this.scale.height - 18, "ALPHA FOUNDATION · 0.1", {
      fontFamily: "monospace", fontSize: "10px", color: "#9bad9f"
    }).setOrigin(0, 1);
    this.tweens.add({ targets: title, alpha: { from: 0.72, to: 1 }, duration: 2200, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }
}
