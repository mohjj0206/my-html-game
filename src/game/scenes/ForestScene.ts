import Phaser from "phaser";
import { changeCharacterClass, CLASS_LABELS, createCharacter, type Character, type CharacterClass } from "../../core/character/character";
import { monsterAttack, playerAttack, skillForClass, skillLabel } from "../../core/combat/combat";
import { createMonster, type MonsterId, type MonsterState } from "../../core/combat/monsters";
import { grantExperience, rollLoot } from "../../core/progression/progression";
import { equipItem, useConsumable } from "../../core/inventory/items";
import { createQuestJournal, recordForestMonsterDefeat, type QuestJournal } from "../../core/quests/quests";
import { saveBrowserGame } from "../../adapters/browserSave";
import type { PlayerLocation } from "../../core/save/save";
import { AI_AGENT_DEFINITIONS, advanceAiWorldByElapsedTime, agentActivityLabel, createAiWorld, type AiWorldState, type Agent } from "../../core/ai/agents";
import { decideMonsterBehavior } from "../../core/ai/monsterBrain";
import { dismissPlayerParty, findPlayerPartyFormationTile, type PlayerPartyState } from "../../core/ai/playerParty";
import { orderCompanionsForAction, resolveCompanionGuard, resolveCompanionOffense, selectCompanionGuard, cycleCompanionTactic, companionTacticLabel } from "../../core/ai/companionCombat";
import { awardPartyExperience } from "../../core/ai/companionProgression";
import { equipCompanionItem } from "../../core/ai/companionEquipment";
import { getPartyMemberStatuses, nextPartyCombatTactic, selectMostInjuredPartyMember, setPartyCombatTactic } from "../../core/ai/partyManagement";
import { nextPlayerTile, type MoveDirection } from "../../core/player/movement";
import { findPath } from "../../core/world/pathfinding";
import { FOREST_MAP, FOREST_SLIME_START, FOREST_START, isForestWalkable } from "../../core/world/forest";
import { chooseForestEncounterSpawn, forestMonsterForWave, scaleMonsterForWave } from "../../core/world/encounters";
import { getWorldAtmosphere } from "../../core/world/atmosphere";
import { getWorldWeather } from "../../core/world/weather";
import { tileToScreen, TILE_HALF_HEIGHT, TILE_HALF_WIDTH, WORLD_ORIGIN_X, WORLD_ORIGIN_Y, type TilePoint } from "../../core/world/map";

const keyOf = (p: TilePoint): string => `${p.col},${p.row}`;
const distance = (a: TilePoint, b: TilePoint): number => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
const CLASSES: CharacterClass[] = ["warrior", "mage", "ranger"];

export class ForestScene extends Phaser.Scene {
  private character!: Character;
  private playerTile: TilePoint = { ...FOREST_START };
  private player!: Phaser.GameObjects.Container;
  private monster!: Phaser.GameObjects.Container;
  private monsterHpBar!: Phaser.GameObjects.Rectangle;
  private monsterState!: MonsterState;
  private monsterId: MonsterId = "slime";
  private monsterTile: TilePoint = { ...FOREST_SLIME_START };
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<"W" | "A" | "S" | "D" | "Q" | "ONE" | "C" | "R" | "E" | "P" | "I" | "B" | "G" | "X" | "V" | "H" | "T" | "M", Phaser.Input.Keyboard.Key>;
  private statusText!: Phaser.GameObjects.Text;
  private monsterText!: Phaser.GameObjects.Text;
  private logText!: Phaser.GameObjects.Text;
  private inventoryText!: Phaser.GameObjects.Text;
  private inventoryOpen = false;
  private questJournal!: QuestJournal;
  private questText!: Phaser.GameObjects.Text;
  private logs: string[] = [];
  private nextPlayerMoveAt = 0;
  private nextMonsterTurnAt = 0;
  private nextAttackAt = 0;
  private readonly moveInterval = 150;
  private readonly attackCooldown = 520;
  private wave = 1;
  private monsterTurnCount = 0;
  private monsterHome: TilePoint = { ...FOREST_SLIME_START };
  private aiWorld!: AiWorldState;
  private playerParty: PlayerPartyState | null = null;
  private selectedPartyMemberId: string | null = null;
  private aiPanel!: Phaser.GameObjects.Text;
  private aiActors = new Map<string, Phaser.GameObjects.Container>();
  private nextAiTickAt = 0;
  private playedAiBattles = new Set<string>();
  private partyWindow: Phaser.GameObjects.Container | null = null;
  private atmosphereOverlay!: Phaser.GameObjects.Rectangle;
  private atmosphereSignature = "";
  private weatherOverlay!: Phaser.GameObjects.Rectangle;
  private weatherLines: Phaser.GameObjects.Line[] = [];
  private weatherSignature = "";

  constructor() { super("ForestScene"); }

  create(): void {
    this.character = (this.registry.get("playerCharacter") as Character | undefined) ?? createCharacter("warrior");
    this.registry.set("playerCharacter", this.character);
    this.questJournal = (this.registry.get("questJournal") as QuestJournal | undefined) ?? createQuestJournal();
    this.registry.set("questJournal", this.questJournal);
    this.aiWorld = (this.registry.get("aiWorld") as AiWorldState | undefined) ?? createAiWorld();
    this.playerParty = (this.registry.get("playerParty") as PlayerPartyState | null | undefined) ?? null;
    if(this.playerParty){const ids=new Set(this.playerParty.memberIds);this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>ids.has(agent.id)?{...agent,zone:"forest" as const,tile:{col:9+this.playerParty!.memberIds.indexOf(agent.id),row:8},activity:"explore" as const,state:"traveling" as const}:agent)};}
    this.registry.set("aiWorld", this.aiWorld);
    const savedLocation=this.registry.get("playerLocation") as PlayerLocation | undefined;
    this.playerTile=savedLocation?.zone==="forest"&&isForestWalkable(savedLocation.tile.col,savedLocation.tile.row)?{...savedLocation.tile}:{...FOREST_START};
    this.logs = ["你踏入幽暗森林。史萊姆在樹影間蠢動。", "Q 普通攻擊｜1 職業技能｜C 切換職業｜R 返回村莊"];
    this.cameras.main.setBackgroundColor("#17251d");
    this.drawForest();
    this.createActors();
    this.syncAiActors(true);
    this.createHud();
    this.createAiPanel();
    this.createAtmosphereOverlay();
    this.createWeatherEffects();
    this.configureInput();
    this.cameras.main.setBounds(0, 0, 960, 540);
    this.cameras.main.setZoom(1.12);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.refreshHud();
  }

  update(time: number): void {
    if (!this.cursors || !this.keys) return;
    this.updateAtmosphere();
    this.updateWeather();
    this.updateAiWorld(time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.R)) {
      this.returnToVillage();
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.M)) this.togglePartyWindow();
    if (this.partyWindow) return;
    if (Phaser.Input.Keyboard.JustDown(this.keys.C)) this.cycleClass();
    if (Phaser.Input.Keyboard.JustDown(this.keys.I)) { this.inventoryOpen = !this.inventoryOpen; this.refreshHud(); }
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.equipFirstItem();
    if (Phaser.Input.Keyboard.JustDown(this.keys.B)) this.cyclePartyMember();
    if (Phaser.Input.Keyboard.JustDown(this.keys.G)) this.equipFirstCompanionItem();
    if (Phaser.Input.Keyboard.JustDown(this.keys.X)) this.dismissSelectedCompanion();
    if (Phaser.Input.Keyboard.JustDown(this.keys.V)) this.cycleSelectedCompanionTactic();
    if (Phaser.Input.Keyboard.JustDown(this.keys.H)) this.selectMostInjuredCompanion();
    if (Phaser.Input.Keyboard.JustDown(this.keys.T)) this.cyclePartyTactic();
    if (Phaser.Input.Keyboard.JustDown(this.keys.P)) this.useFirstPotion();
    if (time >= this.nextPlayerMoveAt) {
      const direction = this.readDirection();
      if (direction) this.movePlayer(direction, time);
    }
    if (time >= this.nextAttackAt && Phaser.Input.Keyboard.JustDown(this.keys.Q)) this.attack(false, time);
    if (time >= this.nextAttackAt && Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.attack(true, time);
    if (this.monsterState.hp > 0 && time >= this.nextMonsterTurnAt) this.monsterTurn(time);
  }

  private configureInput(): void {
    if (!this.input.keyboard) return;
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = {
      W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      X: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X),
      V: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.V),
      H: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.H),
      T: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T),
      M: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M),
      Q: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      ONE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      C: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C),
      R: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      E: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      P: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P),
      I: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.I),
      B: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.B),
      G: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G),
      D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D)
    };
  }

  private readDirection(): MoveDirection | null {
    if (this.cursors.up.isDown || this.keys.W.isDown) return "up";
    if (this.cursors.right.isDown || this.keys.D.isDown) return "right";
    if (this.cursors.down.isDown || this.keys.S.isDown) return "down";
    if (this.cursors.left.isDown || this.keys.A.isDown) return "left";
    return null;
  }

  private drawForest(): void {
    const graphics = this.add.graphics().setDepth(-100);
    const tiles: TilePoint[] = [];
    FOREST_MAP.forEach((line, row) => {
      for (let col = 0; col < line.length; col += 1) tiles.push({ col, row });
    });
    tiles.sort((a, b) => a.col + a.row - (b.col + b.row) || a.col - b.col);
    for (const tile of tiles) {
      const center = tileToScreen(tile);
      const kind = FOREST_MAP[tile.row][tile.col];
      const color = kind === "T" ? 0x25402d : kind === "P" ? 0x746448 : 0x36583a;
      graphics.fillStyle(color + ((tile.col + tile.row) % 2 ? 0x030303 : 0), 1);
      graphics.lineStyle(1, 0x182c20, 0.6);
      graphics.beginPath();
      graphics.moveTo(center.x, center.y - TILE_HALF_HEIGHT);
      graphics.lineTo(center.x + TILE_HALF_WIDTH, center.y);
      graphics.lineTo(center.x, center.y + TILE_HALF_HEIGHT);
      graphics.lineTo(center.x - TILE_HALF_WIDTH, center.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();
      if (kind === "T" && tile.col > 0 && tile.row > 0) this.addForestTree(center.x, center.y - 6).setDepth(center.y + 5);
    }
    this.add.text(WORLD_ORIGIN_X - 5, WORLD_ORIGIN_Y + 82, "幽暗森林", {
      fontFamily: "Georgia, serif", fontSize: "18px", color: "#e3d4a8", stroke: "#17251d", strokeThickness: 4
    }).setOrigin(0.5).setDepth(900);
  }

  private addForestTree(x: number, y: number): Phaser.GameObjects.Container {
    const tree = this.add.container(x, y);
    tree.add(this.add.ellipse(0, 18, 25, 9, 0x101b14, 0.5));
    tree.add(this.add.rectangle(0, 8, 7, 20, 0x57432f));
    tree.add(this.add.triangle(0, -7, 0, -29, -18, 6, 18, 6, 0x1b3425));
    tree.add(this.add.triangle(0, -19, 0, -43, -14, -8, 14, -8, 0x2b4a30));
    return tree;
  }

  private createActors(): void {
    const playerPoint = tileToScreen(this.playerTile);
    this.player = this.add.container(playerPoint.x, playerPoint.y - 4);
    this.player.add(this.add.ellipse(0, 13, 20, 8, 0x101c16, 0.55));
    this.player.add(this.add.circle(0, 0, 9, 0xe1c16f).setStrokeStyle(2, 0x4b3822));
    this.player.add(this.add.circle(0, -10, 5, 0xf2d8b4));
    this.player.add(this.add.triangle(0, 2, -7, -1, 7, -1, 0, 12, 0x547aab));
    this.player.add(this.add.text(0, -28, this.character.name, { fontSize: "10px", color: "#fff1c8", stroke: "#17251d", strokeThickness: 3 }).setOrigin(0.5));
    this.player.setDepth(playerPoint.y + 30);
    this.spawnMonster();
  }

  private spawnMonster(): void {
    this.monsterId = forestMonsterForWave(this.wave);
    const occupied = this.aiWorld.agents
      .filter(agent => agent.zone === "forest" && (agent.companionHp ?? 1) > 0)
      .map(agent => agent.tile);
    this.monsterHome = chooseForestEncounterSpawn(this.playerTile, occupied);
    this.monsterTile = { ...this.monsterHome };
    this.monsterState = scaleMonsterForWave(createMonster(this.monsterId), this.wave);
    this.monsterTurnCount = 0;
    const point = tileToScreen(this.monsterTile);
    this.monster = this.add.container(point.x, point.y - 3);
    this.monster.add(this.add.ellipse(0, 10, 23, 8, 0x101b14, 0.5));
    if (this.monsterState.elite) {
      const aura = this.add.ellipse(0, 0, 38, 29, 0xe4b85e, 0.12).setStrokeStyle(2, 0xf3d17c, 0.9);
      this.monster.add(aura);
      this.tweens.add({ targets: aura, alpha: 0.35, scale: 1.18, duration: 720, yoyo: true, repeat: -1 });
      this.addLog(`第 ${this.wave} 波：菁英敵人現身！擊敗牠可取得精英徽記。`);
    }
    if (this.monsterId === "slime") {
      this.monster.add(this.add.ellipse(0, 0, 20, 15, this.monsterState.color).setStrokeStyle(2, 0x34513a));
      this.monster.add(this.add.circle(-5, -2, 2, 0x203323));
      this.monster.add(this.add.circle(5, -2, 2, 0x203323));
    } else {
      this.monster.add(this.add.ellipse(0, 0, 23, 15, this.monsterState.color).setStrokeStyle(2, 0x3c3934));
      this.monster.add(this.add.triangle(-7, -9, 0, -9, -6, -21, 2, -12, 0x77776d));
      this.monster.add(this.add.triangle(7, -9, 0, -9, 6, -21, -2, -12, 0x77776d));
      this.monster.add(this.add.circle(-5, -2, 2, 0x9b4236));
      this.monster.add(this.add.circle(5, -2, 2, 0x9b4236));
    }
    this.monster.add(this.add.text(0, -25, this.monsterState.name, { fontSize: "10px", color: "#f2d7c5", stroke: "#17251d", strokeThickness: 3 }).setOrigin(0.5));
    this.monster.add(this.add.rectangle(0, -36, 48, 7, 0x17251d, 0.95));
    this.monsterHpBar = this.add.rectangle(-21, -36, 42, 3, 0xe56b5f).setOrigin(0, 0.5);
    this.monster.add(this.monsterHpBar);
    this.updateMonsterHpBar();
    this.monster.setDepth(point.y + 20);
    this.nextMonsterTurnAt = 0;
  }

  private createHud(): void {
    const panel = this.add.graphics().setScrollFactor(0).setDepth(2000);
    panel.fillStyle(0x14231d, 0.94);
    panel.fillRoundedRect(12, 12, 350, 94, 8);
    panel.lineStyle(1, 0xc5a66c, 0.6);
    panel.strokeRoundedRect(12, 12, 350, 94, 8);
    this.statusText = this.add.text(25, 22, "", {
      fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#e8e1cd", lineSpacing: 5
    }).setScrollFactor(0).setDepth(2001);
    this.monsterText = this.add.text(25, 116, "", {
      fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#f1c1a4",
      backgroundColor: "#14231dcc", padding: { x: 8, y: 6 }
    }).setScrollFactor(0).setDepth(2001);
    const controls = this.add.text(16, 520, "WASD 移動｜Q 攻擊｜1 技能｜B 選隊友｜H 選最傷隊友｜V 個人戰術｜T 全隊戰術｜M 隊伍管理｜G 隊友裝備｜X 離隊｜E 裝備｜P 藥水｜I 背包｜C 職業｜R 返回", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#f2dfb5",
      backgroundColor: "#14231dcc", padding: { x: 8, y: 6 }
    }).setOrigin(0, 1).setScrollFactor(0).setDepth(2001);
    this.questText = this.add.text(390, 18, "", {
      fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#e8e1cd",
      backgroundColor: "#14231df2", padding: { x: 10, y: 9 },
      wordWrap: { width: 185 }
    }).setScrollFactor(0).setDepth(2002);
    this.inventoryText = this.add.text(590, 18, "", {
      fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#e8e1cd",
      backgroundColor: "#14231df2", padding: { x: 10, y: 9 }, lineSpacing: 5,
      wordWrap: { width: 320 }
    }).setScrollFactor(0).setDepth(2002).setVisible(false);
    this.logText = this.add.text(16, 430, "", {
      fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#e5e3d8",
      backgroundColor: "#14231de8", padding: { x: 9, y: 8 }, lineSpacing: 4,
      wordWrap: { width: 520 }
    }).setScrollFactor(0).setDepth(2001);
    void controls;

    const makeActionButton = (x: number, label: string, action: () => void, fill: string): void => {
      const button = this.add.text(x, 510, label, {
        fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#fff0c8",
        backgroundColor: fill, padding: { x: 10, y: 9 }
      }).setOrigin(1, 1).setScrollFactor(0).setDepth(2100).setInteractive({ useHandCursor: true });
      button.on("pointerdown", action);
      button.on("pointerover", () => button.setStyle({ backgroundColor: "#9a7040" }));
      button.on("pointerout", () => button.setStyle({ backgroundColor: fill }));
    };
    makeActionButton(690, "普通攻擊 Q", () => this.attack(false, this.time.now), "#75542ddd");
    makeActionButton(818, "職業技能 1", () => this.attack(true, this.time.now), "#4d6585dd");
    makeActionButton(944, "返回村莊 R", () => this.returnToVillage(), "#365b43dd");
  }

  private returnToVillage(): void {
    this.registry.set("playerCharacter", this.character);
    this.movePartyMemberToZone("village");
    const villageLocation = { zone: "village" as const, tile: { col: 10, row: 8 } };
    this.registry.set("playerLocation", villageLocation);
    saveBrowserGame(this.character, this.questJournal, this.aiWorld, this.playerParty, villageLocation);
    this.scene.start("BootScene");
  }

  private createAiPanel(): void {
    this.aiPanel = this.add.text(680, 14, "", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#dce8d5",
      backgroundColor: "#14231de8", padding: { x: 9, y: 8 }, lineSpacing: 3,
      wordWrap: { width: 245 }
    }).setScrollFactor(0).setDepth(2003);
    this.refreshAiPanel();
  }

  private createAtmosphereOverlay(): void {
    this.atmosphereOverlay = this.add.rectangle(480, 270, 960, 540, 0x24365f, 0)
      .setScrollFactor(0)
      .setDepth(1500);
    this.updateAtmosphere();
  }

  private createWeatherEffects(): void {
    this.weatherOverlay = this.add.rectangle(480, 270, 960, 540, 0x77899a, 0)
      .setScrollFactor(0)
      .setDepth(1501);
    for (let index = 0; index < 24; index += 1) {
      const x = (index * 83) % 960;
      const line = this.add.line(0, -24, x, 0, x + 9, 22, 0xb8d5e2, 0.42)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(1502)
        .setVisible(false);
      this.weatherLines.push(line);
      this.tweens.add({ targets: line, y: 560, duration: 680 + (index % 6) * 95, delay: index * 55, repeat: -1 });
    }
    this.updateWeather();
  }

  private updateWeather(): void {
    if (!this.weatherOverlay || !this.aiWorld) return;
    const weather = getWorldWeather(this.aiWorld.worldMinute);
    const signature = weather.kind + ":" + weather.tint + ":" + weather.alpha;
    if (signature === this.weatherSignature) return;
    this.weatherOverlay.setFillStyle(weather.tint, weather.alpha);
    for (const line of this.weatherLines) line.setVisible(weather.rain);
    this.weatherSignature = signature;
  }

  private updateAtmosphere(): void {
    if (!this.atmosphereOverlay || !this.aiWorld) return;
    const atmosphere = getWorldAtmosphere(this.aiWorld.worldMinute);
    const signature = atmosphere.color + ":" + atmosphere.alpha.toFixed(3);
    if (signature === this.atmosphereSignature) return;
    this.atmosphereOverlay.setFillStyle(atmosphere.color, atmosphere.alpha);
    this.atmosphereSignature = signature;
  }

  private updateAiWorld(time: number): void {
    if (time < this.nextAiTickAt) return;
    this.nextAiTickAt = time + 5000;
    const previous = this.aiWorld;
    const before=this.aiWorld;
    this.aiWorld = advanceAiWorldByElapsedTime(this.aiWorld,Date.now());
    if(this.aiWorld===before)return;
    if(this.playerParty){const ids=new Set(this.playerParty.memberIds),companions=before.agents.filter(agent=>ids.has(agent.id));this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>{const companion=companions.find(item=>item.id===agent.id);if(!companion)return agent;const resting=companion.activity==="rest"||(companion.companionHp??1)<=0;return {...agent,zone:"forest" as const,tile:{...companion.tile},activity:resting?"rest" as const:"social" as const,state:resting?"resting" as const:"idle" as const};})};}
    this.registry.set("aiWorld", this.aiWorld);
    saveBrowserGame(this.character, this.questJournal, this.aiWorld, this.playerParty, {zone:"forest",tile:{...this.playerTile}});
    this.refreshAiPanel();
    this.syncAiActors();
    for (const agent of this.aiWorld.agents) {
      const oldAgent = previous.agents.find(item => item.id === agent.id);
      if (agent.partyId && agent.lastHuntMinute !== undefined && agent.lastHuntMinute !== oldAgent?.lastHuntMinute) {
        const battleKey = `${agent.partyId}:${agent.lastHuntMinute}`;
        if (!this.playedAiBattles.has(battleKey)) {
          this.playedAiBattles.add(battleKey);
          this.animateAiPartyBattle(agent);
        }
      }
    }
  }

  private syncAiActors(initial = false): void {
    const visible = new Set(this.aiWorld.agents.filter(agent => agent.zone === "forest").map(agent => agent.id));
    for (const [id, sprite] of this.aiActors) {
      if (!visible.has(id)) { sprite.destroy(); this.aiActors.delete(id); }
    }
    for (const agent of this.aiWorld.agents) {
      if (agent.zone !== "forest") continue;
      const point = tileToScreen(agent.tile);
      let sprite = this.aiActors.get(agent.id);
      if (!sprite) {
        const definition = AI_AGENT_DEFINITIONS.find(item => item.id === agent.id);
        const color = agent.color ?? definition?.color ?? 0x8dbb83;
        sprite = this.add.container(point.x, point.y - 3);
        sprite.add(this.add.ellipse(0, 10, 17, 7, 0x101b14, 0.46));
        sprite.add(this.add.circle(0, 0, 7, color).setStrokeStyle(2, 0x25382d));
        sprite.add(this.add.circle(0, -8, 4, 0xe7c9a2));
        sprite.add(this.add.text(0, -23, agent.name, {fontFamily:"Arial, sans-serif",fontSize:"9px",color:"#f1e7d0",stroke:"#17251d",strokeThickness:3}).setOrigin(0.5));
        const partyMarker=this.add.text(10,-15,"隊",{fontFamily:"Arial, sans-serif",fontSize:"8px",color:"#f6d88d",stroke:"#17251d",strokeThickness:2}).setOrigin(0.5).setVisible(Boolean(agent.partyId)||Boolean(this.playerParty?.memberIds.includes(agent.id)));
        sprite.add(partyMarker); sprite.setData("partyMarker",partyMarker); sprite.setData("lastHuntMinute",agent.lastHuntMinute);
        sprite.setDepth(point.y + 18);
        this.aiActors.set(agent.id, sprite);
      } else {
        const marker=sprite.getData("partyMarker") as Phaser.GameObjects.Text | undefined;
        marker?.setVisible(Boolean(agent.partyId)||Boolean(this.playerParty?.memberIds.includes(agent.id)));
        if (agent.lastHuntMinute!==undefined && sprite.getData("lastHuntMinute")!==agent.lastHuntMinute && !initial) {
          this.tweens.add({targets:sprite,scale:1.2,duration:150,yoyo:true});
        }
        sprite.setData("lastHuntMinute",agent.lastHuntMinute);
        if (sprite.x !== point.x || sprite.y !== point.y - 3) {
        this.tweens.add({targets:sprite,x:point.x,y:point.y-3,duration:initial?0:380,ease:"Sine.InOut",onStart:()=>sprite?.setDepth(point.y+18)});
        }
      }
    }
  }

  private refreshAiPanel(): void {
    if (!this.aiPanel || !this.aiWorld) return;
    const agents = this.aiWorld.agents.filter(agent => agent.zone === "forest");
    const lines = agents.map(agent => { const teammate = agent.partyId ? this.aiWorld.agents.find(other => other.id !== agent.id && other.partyId === agent.partyId) : undefined; const bond = teammate ? (agent.relationships?.[teammate.id] ?? 0) : 0; return `${agent.name} · ${agentActivityLabel(agent.activity)} · 勝場 ${agent.adventureWins ?? 0}${teammate ? ` · 隊友 ${teammate.name}（默契 ${bond}）` : ""}`; });
    const latest=this.aiWorld.agents.filter(agent=>agent.lastHuntSummary).sort((a,b)=>(b.lastHuntMinute??-1)-(a.lastHuntMinute??-1))[0];
    const battleLog=latest?.lastHuntEvents?.slice(-3).join("\\n");
    const rewards=latest?`累計 ${latest.adventureXp??0} EXP｜${latest.adventureGold??0} 金幣`:"";
    const loot=latest?.adventureLoot?.length?`\n戰利品：${latest.adventureLoot.slice(-3).join("、")}`:"";
    const latestSocial=this.aiWorld.agents.filter(agent=>agent.lastDialogue).sort((a,b)=>(b.lastSocialMinute??-1)-(a.lastSocialMinute??-1))[0];
    const socialLine=latestSocial?`\n\n最近交流：${latestSocial.lastDialogue}`:"";
    this.aiPanel.setText(`森林中的自主冒險者 ${agents.length} 名\n${lines.length ? lines.join("\n") : "目前沒有 AI 冒險者在森林。"}${latest?`\n\n最近戰報：${latest.lastHuntSummary}\n${rewards}${loot}${battleLog?`\n${battleLog}`:""}`:""}${socialLine}`);
  }

  private animateAiPartyBattle(agent:Agent):void {
    if(!agent.partyId)return;
    const members=this.aiWorld.agents.filter(member=>member.partyId===agent.partyId&&member.zone==="forest");
    if(members.length!==2)return;
    const actors=members.map(member=>({member,sprite:this.aiActors.get(member.id)})).filter(item=>item.sprite);
    if(actors.length!==2)return;
    const centerX=(actors[0].sprite!.x+actors[1].sprite!.x)/2;
    const centerY=(actors[0].sprite!.y+actors[1].sprite!.y)/2-10;
    const target=this.add.container(centerX,centerY).setDepth(2400);
    target.add(this.add.circle(0,0,13,0x8b493b).setStrokeStyle(2,0xe8bd82));
    target.add(this.add.text(0,0,"魔物",{fontSize:"8px",color:"#fff0d0"}).setOrigin(0.5));
    const events=agent.lastHuntEvents??[];
    events.forEach((event,index)=>{
      this.time.delayedCall(index*230,()=>{
        if(!target.active)return;
        const attacker=actors.find(item=>event.startsWith(item.member.name));
        const defender=actors.find(item=>event.includes("反擊"+item.member.name));
        const actor=attacker??defender;
        if(!actor?.sprite?.active)return;
        const sprite=actor.sprite;
        const damage=event.match(/造成\s+(\d+)\s+傷害/)?.[1];
        const healing=event.match(/恢復\s+(\d+)\s+HP\s+給(.+)。/);
        if(attacker){
          this.tweens.add({targets:sprite,x:sprite.x+(centerX-sprite.x)*0.28,y:sprite.y+(centerY-sprite.y)*0.28,duration:105,yoyo:true,ease:"Quad.Out"});
          target.setAlpha(0.55);this.time.delayedCall(100,()=>target.active&&target.setAlpha(1));
        }else{
          sprite.setAlpha(0.45);this.time.delayedCall(120,()=>sprite.active&&sprite.setAlpha(1));
        }
        if(damage){
          const label=this.add.text(attacker?centerX:sprite.x,attacker?centerY-22:sprite.y-28,"-"+damage,{fontSize:"12px",color:"#ffe4a5",stroke:"#38251d",strokeThickness:3}).setOrigin(0.5).setDepth(2501);
          this.tweens.add({targets:label,y:label.y-20,alpha:0,duration:420,onComplete:()=>label.destroy()});
        }
        if(healing){
          const recipient=actors.find(item=>item.member.name===healing[2]);
          const label=this.add.text(recipient?.sprite?.x??sprite.x,(recipient?.sprite?.y??sprite.y)-30,"+"+healing[1]+" HP",{fontSize:"11px",color:"#a9efb0",stroke:"#18321e",strokeThickness:3}).setOrigin(0.5).setDepth(2501);
          this.tweens.add({targets:label,y:label.y-18,alpha:0,duration:520,onComplete:()=>label.destroy()});
        }
      });
    });
    this.time.delayedCall(events.length*230+650,()=>{
      if(!target.active)return;
      const result=this.add.text(target.x,target.y-30,agent.lastHuntWon?"勝利！":"撤退整補",{fontSize:"11px",color:agent.lastHuntWon?"#f7d98d":"#e6b4a5",stroke:"#17251d",strokeThickness:3}).setOrigin(0.5).setDepth(2502);
      this.tweens.add({targets:result,y:result.y-18,alpha:0,duration:700,onComplete:()=>result.destroy()});
      this.time.delayedCall(900,()=>target.destroy());
    });
  }


  private movePartyMemberToZone(zone:"village"|"forest"):void{
    if(!this.playerParty)return;
    const ids=new Set(this.playerParty.memberIds);
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>ids.has(item.id)?{...item,zone,tile:{col:9+this.playerParty!.memberIds.indexOf(item.id),row:8},activity:"social" as const,state:"idle" as const}:item)};
    this.registry.set("aiWorld",this.aiWorld);
  }

  private updatePartyFollow():void{
    if(!this.playerParty)return;
    const ids=new Set(this.playerParty.memberIds),updates=new Map<string,TilePoint>();
    for(const agent of this.aiWorld.agents.filter(item=>ids.has(item.id)&&item.zone==="forest")){
      const occupied=[...this.aiWorld.agents.filter(item=>item.id!==agent.id&&item.zone==="forest").map(item=>updates.get(item.id)??item.tile),this.playerTile,this.monsterTile];
      const target=findPlayerPartyFormationTile(agent.classId,{zone:"forest",tile:this.playerTile},this.monsterTile,occupied);
      if(!target)continue;
      const path=findPath(agent.tile,target,isForestWalkable,new Set(occupied.map(keyOf)));
      if(path.length)updates.set(agent.id,path[0]);
    }
    if(!updates.size)return;
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>updates.has(item.id)?{...item,tile:updates.get(item.id)!}:item)};
    this.syncAiActors();
  }

  private movePlayer(direction: MoveDirection, time: number): void {
    this.nextPlayerMoveAt = time + this.moveInterval;
    const target = nextPlayerTile(this.playerTile, direction, isForestWalkable);
    if (!target || keyOf(target) === keyOf(this.monsterTile)) return;
    this.playerTile = target;
    this.updatePartyFollow();
    const point = tileToScreen(target);
    this.tweens.add({ targets: this.player, x: point.x, y: point.y - 4, duration: 110, ease: "Sine.Out", onStart: () => this.player.setDepth(point.y + 30) });
  }

  private attack(useSkill: boolean, time: number): void {
    if (time < this.nextAttackAt || this.monsterState.hp <= 0) return;
    if (distance(this.playerTile, this.monsterTile) > 2) {
      this.addLog("敵人還在攻擊範圍之外，靠近一些。");
      return;
    }
    const skillId = useSkill ? skillForClass(this.character.classId) : undefined;
    const result = playerAttack(this.character, this.monsterState, skillId);
    this.character = result.character;
    this.monsterState = result.monster;
    this.updateMonsterHpBar();
    this.addLog(result.message);
    this.showCombatImpact(this.monster, result.damage);
    const companions=this.playerParty?orderCompanionsForAction(this.aiWorld.agents.filter(agent=>this.playerParty?.memberIds.includes(agent.id)&&agent.zone==="forest"),this.character.hp/this.character.maxHp):[];
    if(result.damage>0&&companions.length&&this.monsterState.hp>0){
      const updated=new Map<string,Agent>();
      for(const companion of companions){
        if(this.monsterState.hp<=0)break;
        const support=resolveCompanionOffense(companion,this.character,this.monsterState,companion.tile,this.playerTile,this.monsterTile,this.aiWorld.worldMinute);
        this.character=support.player;this.monsterState=support.monster;updated.set(companion.id,support.agent);
        if(support.message){
          this.addLog(support.message);
          const label=this.add.text(this.monster.x,this.monster.y-38,support.kind==="heal"?"+"+support.amount+" HP":companion.name+" -"+support.amount,{fontSize:"11px",color:"#a9efb0",stroke:"#17251d",strokeThickness:3}).setOrigin(0.5).setDepth(2501);
          this.tweens.add({targets:label,y:label.y-18,alpha:0,duration:450,onComplete:()=>label.destroy()});
        }
      }
      if(updated.size)this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>updated.get(agent.id)??agent)};
    }
    this.nextAttackAt = time + this.attackCooldown;
    if (this.monsterState.hp <= 0) this.resolveVictory();
    this.refreshHud();
  }

  private monsterTurn(time: number): void {
    this.nextMonsterTurnAt = time + 1450;
    this.monsterTurnCount += 1;
    const decision = decideMonsterBehavior(this.monsterTile, this.playerTile, this.monsterHome, this.monsterTurnCount, this.monsterState.hp, this.monsterState.maxHp);
    if (decision.behavior === "attack") {
      const result = monsterAttack(this.character, this.monsterState);
      const companions=this.playerParty?this.aiWorld.agents.filter(agent=>this.playerParty?.memberIds.includes(agent.id)&&agent.zone==="forest"):[];
      const guarder=selectCompanionGuard(companions,this.playerTile);
      let actualDamage=result.damage;
      if(guarder){
        const guard=resolveCompanionGuard(guarder,this.character,result.damage,guarder.tile,this.playerTile,this.aiWorld.worldMinute);
        this.character=guard.player;actualDamage=Math.max(0,result.damage-guard.prevented);
        this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>agent.id===guarder.id?guard.agent:agent)};
        if(guard.message)this.addLog(guard.message);
      }else this.character=result.character;
      this.addLog(`${this.monsterState.name}反擊，造成 ${actualDamage} 點傷害。`);
      if(actualDamage>0)this.showCombatImpact(this.player, actualDamage);
      if (this.character.hp <= 0) {
        this.character = { ...this.character, hp: Math.max(1, Math.floor(this.character.maxHp * 0.5)), mp: Math.max(0, Math.floor(this.character.maxMp * 0.5)) };
        this.playerTile = { ...FOREST_START };
        const point = tileToScreen(this.playerTile);
        this.player.setPosition(point.x, point.y - 4);
        this.addLog("你在森林邊緣甦醒，失去意識前的戰鬥已結束。");
      }
    } else {
      const path = findPath(this.monsterTile, decision.target, isForestWalkable);
      if (path.length > 0) {
        const next = path[0];
        this.monsterTile = { ...next };
        const point = tileToScreen(next);
        this.tweens.add({ targets: this.monster, x: point.x, y: point.y - 3, duration: 400, ease: "Sine.InOut", onStart: () => this.monster.setDepth(point.y + 20) });
      }
    }
    this.refreshHud();
  }

  private updateMonsterHpBar(): void {
    if (!this.monsterHpBar || !this.monsterState) return;
    const ratio = Math.max(0, Math.min(1, this.monsterState.hp / this.monsterState.maxHp));
    this.monsterHpBar.setDisplaySize(42 * ratio, 3);
    this.monsterHpBar.setVisible(ratio > 0);
  }

  private showCombatImpact(target:Phaser.GameObjects.Container,damage:number):void {
    target.setAlpha(0.62); this.time.delayedCall(110,()=>target.setAlpha(1));
    const label=this.add.text(target.x,target.y-34,"-"+damage,{fontFamily:"Arial, sans-serif",fontSize:"15px",color:"#ffe7a8",stroke:"#2a1c18",strokeThickness:3}).setOrigin(0.5).setDepth(2500);
    this.tweens.add({targets:label,y:label.y-28,alpha:0,duration:520,onComplete:()=>label.destroy()});
    this.tweens.add({targets:target,x:target.x+4,duration:45,yoyo:true,repeat:1});
  }

  private resolveVictory(): void {
    const reward = grantExperience(this.character, this.monsterState.xpReward);
    this.character = reward.character;
    const questResult = recordForestMonsterDefeat(this.character, this.questJournal);
    this.character = questResult.character;
    this.questJournal = questResult.journal;
    this.registry.set("questJournal", this.questJournal);
    if (questResult.message) this.addLog(questResult.message);
    const loot = rollLoot(this.monsterState);
    if (this.playerParty) {
      const partyProgress = awardPartyExperience(this.aiWorld.agents, this.playerParty.memberIds, this.monsterState.xpReward);
      this.aiWorld = { ...this.aiWorld, agents: partyProgress.agents };
      const earned = Object.entries(partyProgress.shares).map(([id, xp]) => {
        const member = this.aiWorld.agents.find(agent => agent.id === id);
        return member ? member.name + " +" + xp + " EXP" : "";
      }).filter(Boolean);
      if (earned.length) this.addLog("隊伍經驗分配：" + earned.join("、") + "。");
      partyProgress.levelUps.forEach(message => this.addLog(message + "，能力提升！"));
    }
    this.character.gold += loot.gold;
    if (loot.item) this.character.inventory = [...this.character.inventory, loot.item];
    this.addLog(`擊敗${this.monsterState.name}！獲得 ${this.monsterState.xpReward} EXP、${loot.gold} 金幣。`);
    if (loot.item) this.addLog(`拾取物品：${loot.item}。`);
    if (reward.levelsGained > 0) this.addLog(`升級！目前等級 Lv.${this.character.level}，生命與魔力已恢復。`);
    this.monster.destroy();
    this.wave += 1;
    this.time.delayedCall(700, () => {
      this.spawnMonster();
      this.addLog(`第 ${this.wave} 波：新的敵人出現了。`);
      this.refreshHud();
    });
  }

  private togglePartyWindow(): void {
    if (this.partyWindow) {
      this.partyWindow.destroy(true);
      this.partyWindow = null;
      return;
    }
    this.refreshPartyWindow();
  }

  private refreshPartyWindow(): void {
    this.partyWindow?.destroy(true);
    const panel = this.add.container(0, 0).setScrollFactor(0).setDepth(3000);
    this.partyWindow = panel;
    const shade = this.add.rectangle(480, 270, 960, 540, 0x07110d, 0.68);
    const frame = this.add.graphics();
    frame.fillStyle(0x172a21, 0.98);
    frame.fillRoundedRect(170, 62, 620, 416, 14);
    frame.lineStyle(2, 0xc7a96f, 0.9);
    frame.strokeRoundedRect(170, 62, 620, 416, 14);
    panel.add([shade, frame]);
    panel.add(this.add.text(198, 82, "冒險隊伍管理", { fontFamily: "Georgia, serif", fontSize: "22px", color: "#f3d99e" }));
    panel.add(this.add.text(198, 112, "管理同行成員、戰術姿態與裝備；隊伍最多三人。", { fontSize: "12px", color: "#cbd8c9" }));
    const makeButton = (x: number, y: number, label: string, callback: () => void, width = 76) => {
      const button = this.add.text(x, y, label, { fontSize: "11px", color: "#fff1cf", backgroundColor: "#49664d", padding: { x: 8, y: 6 } })
        .setInteractive({ useHandCursor: true });
      button.on("pointerdown", callback);
      button.setData("buttonWidth", width);
      panel.add(button);
      return button;
    };
    makeButton(718, 80, "關閉 ×", () => this.togglePartyWindow(), 58);
    const statuses = getPartyMemberStatuses(this.aiWorld.agents, this.playerParty);
    if (!statuses.length) {
      panel.add(this.add.text(205, 205, "目前尚無同行隊友。\n在晨曦村與熟識的居民交談，邀請他加入冒險。", {
        fontSize: "14px", color: "#e5e0cf", lineSpacing: 9
      }));
    } else {
      statuses.forEach((status, index) => {
        const y = 150 + index * 94;
        const card = this.add.graphics();
        card.fillStyle(status.agent.id === this.selectedPartyMemberId ? 0x405a43 : 0x263c31, 0.96);
        card.fillRoundedRect(194, y, 572, 82, 8);
        card.lineStyle(1, status.agent.id === this.selectedPartyMemberId ? 0xe6c77f : 0x607565, 0.8);
        card.strokeRoundedRect(194, y, 572, 82, 8);
        panel.add(card);
        const role = ({ warrior: "戰士", mage: "法師", ranger: "遊俠" } as const)[status.agent.classId];
        const equipment = status.agent.equipment;
        panel.add(this.add.text(210, y + 9,
          `${status.agent.name}${status.agent.id === this.selectedPartyMemberId ? " ★" : ""}｜${role} Lv.${status.agent.adventureLevel ?? 1}${status.downed ? "｜昏迷" : ""}`,
          { fontSize: "13px", color: "#f4e5bd" }));
        panel.add(this.add.text(210, y + 34,
          `HP ${status.hp}/${status.maxHp}　MP ${status.mp}/${status.maxMp}　體力 ${status.stamina}　戰術 ${companionTacticLabel(status.tactic)}`,
          { fontSize: "11px", color: status.downed ? "#e9a69b" : "#d4e4d1" }));
        panel.add(this.add.text(210, y + 56,
          `武器：${equipment?.weapon ?? "無"}　護甲：${equipment?.armor ?? "無"}`,
          { fontSize: "10px", color: "#c2cbbd" }));
        makeButton(575, y + 10, "選取", () => {
          this.selectedPartyMemberId = status.agent.id;
          this.addLog("目前選取隊友：" + status.agent.name + "。");
          this.refreshHud(); this.refreshPartyWindow();
        }, 52);
        makeButton(635, y + 10, "切戰術", () => {
          const current = this.aiWorld.agents.find(agent => agent.id === status.agent.id);
          if (!current) return;
          const updated = cycleCompanionTactic(current);
          this.aiWorld = { ...this.aiWorld, agents: this.aiWorld.agents.map(agent => agent.id === current.id ? updated : agent) };
          this.addLog(current.name + " 的戰術改為「" + companionTacticLabel(updated.combatTactic) + "」。");
          this.refreshHud(); this.refreshPartyWindow();
        }, 65);
        makeButton(710, y + 10, "交付裝備", () => {
          const itemName = this.character.inventory.find(name => ["鐵劍", "木弓", "皮革護甲"].includes(name));
          if (!itemName) { this.addLog("背包中沒有可交付的裝備。"); return; }
          const result = equipCompanionItem(status.agent, this.character.inventory, itemName);
          if (!result.success) { this.addLog(result.message); return; }
          this.character = { ...this.character, inventory: result.playerInventory };
          this.aiWorld = { ...this.aiWorld, agents: this.aiWorld.agents.map(agent => agent.id === status.agent.id ? result.agent : agent) };
          this.addLog(result.message);
          this.refreshHud(); this.refreshPartyWindow();
        }, 74);
        makeButton(710, y + 48, "離開隊伍", () => {
          const current = this.aiWorld.agents.find(agent => agent.id === status.agent.id);
          if (!current || !this.playerParty) return;
          const result = dismissPlayerParty(this.playerParty, current, this.aiWorld.worldMinute);
          if (!result.accepted) { this.addLog(result.reason); return; }
          this.playerParty = result.state;
          this.aiWorld = { ...this.aiWorld, agents: this.aiWorld.agents.map(agent => agent.id === current.id ? { ...result.agent, activity: "social" as const, state: "idle" as const } : agent) };
          this.selectedPartyMemberId = this.playerParty?.memberIds[0] ?? null;
          this.addLog(result.reason);
          this.syncAiActors(); this.refreshHud(); this.refreshPartyWindow();
        }, 74);
      });
    }
    panel.add(this.add.text(198, 446, "快捷鍵：B 切換隊友｜H 選擇最需要照顧者｜T 全隊戰術｜M 關閉視窗", {
      fontSize: "11px", color: "#d5c49d"
    }));
  }

  private cyclePartyMember(): void {
    const members=this.playerParty?this.aiWorld.agents.filter(agent=>this.playerParty?.memberIds.includes(agent.id)):[];
    if(!members.length){this.addLog("目前沒有可管理的隊友。");return;}
    const index=members.findIndex(agent=>agent.id===this.selectedPartyMemberId);
    const selected=members[(index+1)%members.length];
    this.selectedPartyMemberId=selected.id;
    this.addLog("目前選取隊友："+selected.name+"。");
    this.refreshHud();
  }

  private selectMostInjuredCompanion(): void {
    const selected=selectMostInjuredPartyMember(this.aiWorld.agents,this.playerParty);
    if(!selected){this.addLog("目前沒有可管理的隊友。");return;}
    this.selectedPartyMemberId=selected.id;
    const status=getPartyMemberStatuses(this.aiWorld.agents,this.playerParty).find(item=>item.agent.id===selected.id);
    this.addLog("已選取最需要照顧的隊友："+selected.name+"（HP "+(status?.hp??0)+"/"+(status?.maxHp??0)+(status?.downed?"，昏迷":"")+"）。");
    this.refreshHud();
  }

  private cyclePartyTactic(): void {
    const members=this.playerParty?.memberIds??[];
    if(!members.length){this.addLog("目前沒有可設定戰術的隊友。");return;}
    const selected=this.aiWorld.agents.find(agent=>agent.id===this.selectedPartyMemberId)??this.aiWorld.agents.find(agent=>agent.id===members[0]);
    const tactic=nextPartyCombatTactic(selected?.combatTactic);
    this.aiWorld={...this.aiWorld,agents:setPartyCombatTactic(this.aiWorld.agents,this.playerParty,tactic)};
    this.addLog("全隊戰術已統一切換為「"+companionTacticLabel(tactic)+"」。");
    this.refreshHud();
  }

  private cycleSelectedCompanionTactic(): void {
    const selected=this.playerParty?.memberIds.includes(this.selectedPartyMemberId??"")?this.aiWorld.agents.find(agent=>agent.id===this.selectedPartyMemberId):undefined;
    if(!selected){this.addLog("請先按 B 選擇一名隊友。");return;}
    const updated=cycleCompanionTactic(selected);
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>agent.id===selected.id?updated:agent)};
    this.addLog(selected.name+" 的戰術改為「"+companionTacticLabel(updated.combatTactic)+"」。");
    this.refreshHud();
  }

  private dismissSelectedCompanion(): void {
    const selected=this.playerParty?.memberIds.includes(this.selectedPartyMemberId??"")?this.aiWorld.agents.find(agent=>agent.id===this.selectedPartyMemberId):undefined;
    if(!this.playerParty||!selected){this.addLog("請先按 B 選擇一名隊友。");return;}
    const result=dismissPlayerParty(this.playerParty,selected,this.aiWorld.worldMinute);
    if(!result.accepted){this.addLog(result.reason);return;}
    this.playerParty=result.state;
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>agent.id===selected.id?{...result.agent,activity:"social" as const,state:"idle" as const}:agent)};
    this.selectedPartyMemberId=this.playerParty?.memberIds[0]??null;
    this.addLog(result.reason);
    this.syncAiActors();
    this.refreshHud();
  }

  private equipFirstCompanionItem(): void {
    const members=this.playerParty?this.aiWorld.agents.filter(agent=>this.playerParty?.memberIds.includes(agent.id)):[];
    if(!members.length){this.addLog("目前沒有可裝備的隊友。");return;}
    const selected=members.find(agent=>agent.id===this.selectedPartyMemberId)??members[0];
    const itemName=this.character.inventory.find(name=>["鐵劍","木弓","皮革護甲"].includes(name));
    if(!itemName){this.addLog("背包中沒有可交給隊友的裝備。");return;}
    const result=equipCompanionItem(selected,this.character.inventory,itemName);
    if(!result.success){this.addLog(result.message);return;}
    this.character={...this.character,inventory:result.playerInventory};
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>agent.id===selected.id?result.agent:agent)};
    this.addLog(result.message);
    this.refreshHud();
  }

  private equipFirstItem(): void {
    const itemName = this.character.inventory.find(name => name === "鐵劍" || name === "皮革護甲");
    if (!itemName) { this.addLog("背包中沒有可裝備的武器或護甲。"); return; }
    const result = equipItem(this.character, itemName);
    this.character = result.character;
    this.addLog(result.message);
    this.refreshHud();
  }

  private useFirstPotion(): void {
    const itemName = this.character.inventory.find(name => name === "治療藥水" || name === "魔力藥水");
    if (!itemName) { this.addLog("背包中沒有可使用的藥水。"); return; }
    const result = useConsumable(this.character, itemName);
    this.character = result.character;
    this.addLog(result.message);
    this.refreshHud();
  }

  private cycleClass(): void {
    const index = CLASSES.indexOf(this.character.classId);
    const nextClass = CLASSES[(index + 1) % CLASSES.length];
    this.character = changeCharacterClass(this.character, nextClass);
    this.addLog(`職業已切換為${CLASS_LABELS[nextClass]}，等級與背包保留。`);
    this.refreshHud();
  }

  private addLog(message: string): void {
    this.logs.push(message);
    this.logs = this.logs.slice(-5);
    this.logText?.setText(this.logs.join("\n"));
  }

  private refreshHud(): void {
    if (!this.statusText || !this.monsterText) return;
    this.registry.set("playerCharacter", this.character);
    this.registry.set("questJournal", this.questJournal);
    saveBrowserGame(this.character, this.questJournal, this.aiWorld, this.playerParty, {zone:"forest",tile:{...this.playerTile}});
    const quest = this.questJournal.forestPatrol;
    const questProgress = quest.status === "active"
      ? `清剿進度：${quest.defeats}/3\n完成獎勵：60 EXP、30 金幣`
      : quest.status === "completed" ? "委託已完成，獎勵已領取。" : "尚未接取，返回晨曦村找莉亞。";
    this.questText?.setText(`冒險委託｜森林邊境清剿\n${questProgress}`);
    const skill = skillForClass(this.character.classId);
    const partyStatuses=getPartyMemberStatuses(this.aiWorld.agents,this.playerParty);
    const companions=partyStatuses.map(status=>status.agent);
    const partyLine=partyStatuses.length?"\n隊伍 "+partyStatuses.length+"/3："+partyStatuses.map(status=>status.agent.name+(status.agent.id===this.selectedPartyMemberId?"★":"")+"("+({warrior:"戰",mage:"法",ranger:"遊"}[status.agent.classId])+" Lv."+(status.agent.adventureLevel??1)+" HP "+status.hp+"/"+status.maxHp+(status.downed?"昏迷":"")+" MP "+status.mp+"/"+status.maxMp+" 戰術 "+companionTacticLabel(status.tactic)+" 裝備 "+(status.agent.equipment?.weapon??"無")+"/"+(status.agent.equipment?.armor??"無")+" 體 "+status.stamina+")").join("｜"):"\n隊伍：目前沒有隊友";
    this.statusText.setText(
      `${this.character.name}｜${CLASS_LABELS[this.character.classId]}｜Lv.${this.character.level}\n` +
      `HP ${this.character.hp}/${this.character.maxHp}　MP ${this.character.mp}/${this.character.maxMp}\n` +
      `EXP ${this.character.xp}/${this.character.xpToNext}　金幣 ${this.character.gold}\n` +
      `技能：${skillLabel(skill)}${partyLine}`
    );
    const weapon = this.character.equipment.weapon ?? "無";
    const armor = this.character.equipment.armor ?? "無";
    this.inventoryText.setVisible(this.inventoryOpen);
    this.inventoryText.setText(
      `背包（${this.character.inventory.length}）\n${this.character.inventory.length ? this.character.inventory.map((item, index) => `${index + 1}. ${item}`).join("\n") : "目前沒有物品"}\n\n玩家裝備\n武器：${weapon}\n護甲：${armor}\n\n隊友：${companions.find(agent=>agent.id===this.selectedPartyMemberId)?.name??companions[0]?.name??"未選擇"}\nB 切換隊友｜H 選最傷隊友｜M 管理隊伍｜G 交付裝備｜V 個人戰術｜T 全隊戰術｜X 離隊｜E 自己裝備｜P 使用藥水`
    );
    const targetDistance = distance(this.playerTile, this.monsterTile);
    this.monsterText.setText(this.monsterState.hp > 0
      ? `目標：${this.monsterState.name}　HP ${this.monsterState.hp}/${this.monsterState.maxHp}　波次 ${this.wave}\n距離：${targetDistance} 格　${targetDistance <= 2 ? "已進入攻擊範圍" : "請靠近至 2 格內"}`
      : "敵人已被擊敗，正在尋找下一個目標……");
  }
}
