import Phaser from "phaser";
import {
  isWalkable, tileKindAt, tileToScreen, TILE_HALF_HEIGHT,
  TILE_HALF_WIDTH, VILLAGE_MAP, WORLD_ORIGIN_X, WORLD_ORIGIN_Y
} from "../../core/world/map";

type Direction = "up" | "right" | "down" | "left";
const DIRECTIONS: Record<Direction, { col: number; row: number }> = {
  up: { col: -1, row: -1 },
  right: { col: 1, row: -1 },
  down: { col: 1, row: 1 },
  left: { col: -1, row: 1 }
};

export class BootScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Container;
  private playerTile = { col: 10, row: 8 };
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<"W" | "A" | "S" | "D", Phaser.Input.Keyboard.Key>;
  private nextMoveAt = 0;
  private readonly moveInterval = 145;

  constructor() { super("BootScene"); }

  create(): void {
    this.cameras.main.setBackgroundColor("#182820");
    this.drawWorld();
    this.drawResidents();
    this.createPlayer();
    this.createHud();
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.keys = {
        W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D)
      };
    }
  }

  update(time: number): void {
    if (!this.cursors || !this.keys || time < this.nextMoveAt) return;
    const keyboard = Phaser.Input.Keyboard;
    let direction: Direction | null = null;
    if (keyboard.JustDown(this.cursors.up) || keyboard.JustDown(this.keys.W)) direction = "up";
    else if (keyboard.JustDown(this.cursors.right) || keyboard.JustDown(this.keys.D)) direction = "right";
    else if (keyboard.JustDown(this.cursors.down) || keyboard.JustDown(this.keys.S)) direction = "down";
    else if (keyboard.JustDown(this.cursors.left) || keyboard.JustDown(this.keys.A)) direction = "left";
    if (direction) this.movePlayer(direction, time);
  }

  private drawWorld(): void {
    const graphics = this.add.graphics();
    const tiles: Array<{ col: number; row: number; depth: number }> = [];
    VILLAGE_MAP.forEach((line, row) => {
      for (let col = 0; col < line.length; col += 1) tiles.push({ col, row, depth: col + row });
    });
    tiles.sort((a, b) => a.depth - b.depth || a.col - b.col);

    for (const tile of tiles) {
      const center = tileToScreen(tile);
      const kind = tileKindAt(tile.col, tile.row);
      const colors = kind === "path" ? [0x9a8054, 0x8b7149] : kind === "tree" ? [0x244b37, 0x1e422f] : [0x527b4c, 0x466e43];
      graphics.fillStyle((tile.col + tile.row) % 2 === 0 ? colors[0] : colors[1], 1);
      graphics.lineStyle(1, 0x1d3528, 0.48);
      graphics.beginPath();
      graphics.moveTo(center.x, center.y - TILE_HALF_HEIGHT);
      graphics.lineTo(center.x + TILE_HALF_WIDTH, center.y);
      graphics.lineTo(center.x, center.y + TILE_HALF_HEIGHT);
      graphics.lineTo(center.x - TILE_HALF_WIDTH, center.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();
      if (kind === "tree" && tile.col > 0 && tile.row > 0) this.addTree(center.x, center.y - 7).setDepth(center.y + 4);
    }

    const well = tileToScreen({ col: 10, row: 7 });
    this.add.circle(well.x, well.y + 2, 10, 0x263a36).setDepth(well.y + 5);
    this.add.circle(well.x, well.y, 7, 0x9aa99a).setDepth(well.y + 6);
    this.add.circle(well.x, well.y - 1, 4, 0x416e79).setDepth(well.y + 7);
    this.add.text(WORLD_ORIGIN_X - 13, WORLD_ORIGIN_Y + 95, "晨曦村", {
      fontFamily: "Georgia, serif", fontSize: "17px", color: "#f2dfb5",
      stroke: "#263b2d", strokeThickness: 3
    }).setOrigin(0.5).setDepth(800);
  }

  private addTree(x: number, y: number): Phaser.GameObjects.Container {
    const tree = this.add.container(x, y);
    tree.add(this.add.ellipse(0, 17, 22, 8, 0x14261d, 0.42));
    tree.add(this.add.rectangle(0, 8, 6, 17, 0x674a31));
    tree.add(this.add.triangle(0, -5, 0, -24, -15, 5, 15, 5, 0x1c3d2d));
    tree.add(this.add.triangle(0, -15, 0, -34, -12, -7, 12, -7, 0x315c3c));
    tree.add(this.add.circle(-4, -17, 3, 0x527b4c, 0.75));
    return tree;
  }

  private drawResidents(): void {
    const residents = [
      { col: 7, row: 8, name: "莉亞", color: 0xb9a0d4 },
      { col: 13, row: 9, name: "托恩", color: 0xc69a68 },
      { col: 8, row: 12, name: "米洛", color: 0x83a9b5 }
    ];
    for (const resident of residents) {
      const point = tileToScreen(resident);
      const npc = this.add.container(point.x, point.y - 3);
      npc.add(this.add.ellipse(0, 10, 17, 7, 0x14231b, 0.45));
      npc.add(this.add.circle(0, 0, 7, resident.color).setStrokeStyle(2, 0x26382d));
      npc.add(this.add.circle(0, -8, 4, 0xe7c9a2));
      npc.add(this.add.text(0, -23, resident.name, {
        fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#f1e7d0",
        stroke: "#1a2b20", strokeThickness: 3
      }).setOrigin(0.5));
      npc.setDepth(point.y + 20);
    }
  }

  private createPlayer(): void {
    const point = tileToScreen(this.playerTile);
    this.player = this.add.container(point.x, point.y - 4);
    this.player.add(this.add.ellipse(0, 13, 20, 8, 0x101c16, 0.55));
    this.player.add(this.add.circle(0, 0, 9, 0xe1c16f).setStrokeStyle(2, 0x4b3822));
    this.player.add(this.add.circle(0, -10, 5, 0xf2d8b4).setStrokeStyle(1, 0x654d37));
    this.player.add(this.add.triangle(0, 2, -7, -1, 7, -1, 0, 12, 0x547aab));
    this.player.add(this.add.text(0, -29, "冒險者", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#fff1c8",
      stroke: "#1a2b20", strokeThickness: 3
    }).setOrigin(0.5));
    this.player.setDepth(point.y + 30);
  }

  private createHud(): void {
    const panel = this.add.graphics().setScrollFactor(0).setDepth(2000);
    panel.fillStyle(0x14231d, 0.88);
    panel.fillRoundedRect(14, 14, 216, 66, 8);
    panel.lineStyle(1, 0xc5a66c, 0.55);
    panel.strokeRoundedRect(14, 14, 216, 66, 8);
    this.add.text(27, 24, "晨曦村 · 安全區域", {
      fontFamily: "Georgia, serif", fontSize: "14px", color: "#ead7aa"
    }).setScrollFactor(0).setDepth(2001);
    this.add.text(27, 48, "WASD / 方向鍵　移動", {
      fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#b8c7b8"
    }).setScrollFactor(0).setDepth(2001);
    this.add.text(16, 516, "M2 ALPHA · 等角地圖 / 格線碰撞 / 本機操作", {
      fontFamily: "monospace", fontSize: "10px", color: "#c7b88f",
      backgroundColor: "#14231dcc", padding: { x: 8, y: 5 }
    }).setOrigin(0, 1).setScrollFactor(0).setDepth(2001);
  }

  private movePlayer(direction: Direction, time: number): void {
    const delta = DIRECTIONS[direction];
    const target = { col: this.playerTile.col + delta.col, row: this.playerTile.row + delta.row };
    this.nextMoveAt = time + this.moveInterval;
    if (!isWalkable(target.col, target.row)) return;
    this.playerTile = target;
    const point = tileToScreen(target);
    this.tweens.add({
      targets: this.player, x: point.x, y: point.y - 4, duration: 115, ease: "Sine.Out",
      onStart: () => this.player.setDepth(point.y + 30)
    });
  }
}
