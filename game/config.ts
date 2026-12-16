import Phaser from "phaser";
export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;
export const GAME_CONFIG: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO, width: GAME_WIDTH, height: GAME_HEIGHT,
  backgroundColor: "#17251f",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, pixelArt: false, roundPixels: true },
  physics: { default: "arcade", arcade: { debug: false } }
};
