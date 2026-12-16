import Phaser from "phaser";
import { GAME_CONFIG } from "./game/config";
import { BootScene } from "./game/scenes/BootScene";
import "./styles.css";
const game = new Phaser.Game({ ...GAME_CONFIG, parent: "game", scene: [BootScene] });
window.addEventListener("beforeunload", () => game.destroy(true));
