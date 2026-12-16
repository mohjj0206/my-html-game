import Phaser from "phaser";
import { createCharacter } from "../../core/character/character";
import { AI_AGENT_DEFINITIONS, advanceAiWorldByElapsedTime, agentActivityLabel, createAiWorld, settleAiOffline, type AiWorldState, type Agent } from "../../core/ai/agents";
import { buildPlayerGreeting, interactWithAgent, relationshipLabel, type PlayerInteractionChoice } from "../../core/ai/social";
import { dismissPlayerParty, findPlayerCompanionFollowTile, inviteAgentToPlayerParty, PLAYER_PARTY_LIMIT, type PlayerPartyState } from "../../core/ai/playerParty";
import { acceptForestPatrol, createQuestJournal, FOREST_PATROL_QUEST, questStatusText, type QuestJournal } from "../../core/quests/quests";
import { loadBrowserSave, saveBrowserGame } from "../../adapters/browserSave";
import { VILLAGE_RESIDENTS, type ResidentDefinition } from "../../core/actors/residents";
import { nextPlayerTile, type MoveDirection } from "../../core/player/movement";
import { findPath } from "../../core/world/pathfinding";
import { FOREST_START } from "../../core/world/forest";
import { getWorldAtmosphere } from "../../core/world/atmosphere";
import { getWorldWeather } from "../../core/world/weather";
import {
  isWalkable, tileKindAt, tileToScreen, TILE_HALF_HEIGHT,
  TILE_HALF_WIDTH, VILLAGE_MAP, WORLD_ORIGIN_X, WORLD_ORIGIN_Y,
  type TilePoint
} from "../../core/world/map";

interface ResidentActor {
  definition: ResidentDefinition;
  tile: TilePoint;
  routeIndex: number;
  nextMoveAt: number;
  sprite: Phaser.GameObjects.Container;
}

const keyOf = (point: TilePoint): string => `${point.col},${point.row}`;

export class BootScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Container;
  private playerTile: TilePoint = { col: 10, row: 8 };
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<"W" | "A" | "S" | "D" | "ONE" | "TWO" | "THREE" | "FOUR" | "FIVE" | "SIX", Phaser.Input.Keyboard.Key>;
  private interactKey!: Phaser.Input.Keyboard.Key;
  private escapeKey!: Phaser.Input.Keyboard.Key;
  private forestKey!: Phaser.Input.Keyboard.Key;
  private residents: ResidentActor[] = [];
  private questJournal!: QuestJournal;
  private aiWorld!: AiWorldState;
  private playerParty: PlayerPartyState | null = null;
  private aiPanel!: Phaser.GameObjects.Text;
  private aiActors = new Map<string, Phaser.GameObjects.Container>();
  private nextAiTickAt = 0;
  private dialoguePanel!: Phaser.GameObjects.Container;
  private dialogueText!: Phaser.GameObjects.Text;
  private dialogueChoiceButtons: Phaser.GameObjects.Text[] = [];
  private promptText!: Phaser.GameObjects.Text;
  private questTracker!: Phaser.GameObjects.Text;
  private dialogueOpen = false;
  private dialogueAgentId: string | null = null;
  private nextPlayerMoveAt = 0;
  private readonly moveInterval = 145;
  private readonly residentMoveInterval = 2400;
  private atmosphereOverlay!: Phaser.GameObjects.Rectangle;
  private atmosphereSignature = "";
  private weatherOverlay!: Phaser.GameObjects.Rectangle;
  private weatherLines: Phaser.GameObjects.Line[] = [];
  private weatherSignature = "";

  constructor() { super("BootScene"); }

  create(): void {
    const saved = loadBrowserSave();
    if (!this.registry.get("playerCharacter")) this.registry.set("playerCharacter", saved?.character ?? createCharacter("warrior"));
    if (!this.registry.get("questJournal")) this.registry.set("questJournal", saved?.quests ?? createQuestJournal());
    this.questJournal = this.registry.get("questJournal") as QuestJournal;
    this.aiWorld = settleAiOffline(saved?.aiWorld ?? createAiWorld(), Date.now());
    this.playerParty = saved?.playerParty ?? null;
    const playerLocation=saved?.playerLocation??{zone:"village" as const,tile:{col:10,row:8}};
    this.registry.set("playerLocation",playerLocation);
    if(playerLocation.zone==="village")this.playerTile=isWalkable(playerLocation.tile.col,playerLocation.tile.row)?{...playerLocation.tile}:{col:10,row:8};
    this.registry.set("playerParty",this.playerParty);
    this.registry.set("aiWorld", this.aiWorld);
    saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, playerLocation);
    if(playerLocation.zone==="forest"){
      this.scene.start("ForestScene");
      return;
    }
    this.cameras.main.setBackgroundColor("#182820");
    this.drawWorld();
    this.createResidents();
    this.syncAiActors(true);
    this.createPlayer();
    this.createHud();
    this.createAiPanel();
    this.createAtmosphereOverlay();
    this.createWeatherEffects();
    this.createDialoguePanel();
    this.configureInput();
    this.cameras.main.setBounds(0, 0, 960, 540);
    this.cameras.main.setZoom(1.16);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
  }

  update(time: number): void {
    if (!this.cursors || !this.keys) return;
    this.updateAtmosphere();
    this.updateWeather();
    if (this.dialogueOpen) {
      if (this.dialogueAgentId) {
        if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.chooseAgentDialogue("ask");
        else if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.chooseAgentDialogue("help");
        else if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.chooseAgentDialogue("praise");
        else if (Phaser.Input.Keyboard.JustDown(this.keys.FOUR)) this.chooseAgentDialogue("insult");
        else if (Phaser.Input.Keyboard.JustDown(this.keys.FIVE)) this.inviteDialogueAgent();
        else if (Phaser.Input.Keyboard.JustDown(this.keys.SIX)) this.dismissDialogueAgent();
        else if (Phaser.Input.Keyboard.JustDown(this.escapeKey) || Phaser.Input.Keyboard.JustDown(this.interactKey)) this.closeDialogue();
      } else if (Phaser.Input.Keyboard.JustDown(this.escapeKey) || Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.closeDialogue();
      }
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.forestKey)) {
      this.enterForest();
      return;
    }
    this.updatePrompt();
    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) this.interactWithNearestResident();
    if (time >= this.nextPlayerMoveAt) {
      const direction = this.readDirection();
      if (direction) this.movePlayer(direction, time);
    }
    this.updateResidents(time);
    this.updateAiWorld(time);
  }

  private refreshQuestTracker(): void {
    if (!this.questTracker || !this.questJournal) return;
    const progress = this.questJournal.forestPatrol;
    const objective = progress.status === "available"
      ? "① 找到藥草師莉亞，按 E 接取委託。\n② 接取後前往幽暗森林。"
      : progress.status === "active"
        ? "擊敗森林怪物：" + progress.defeats + "/3\n完成後自動獲得 60 EXP、30 金幣。"
        : "委託已完成！村莊邊境暫時安全。";
    this.questTracker.setText("冒險目標｜森林邊境清剿\n" + objective);
  }

  private enterForest(): void {
    this.movePartyMemberToZone("forest");
    const forestLocation = { zone: "forest" as const, tile: { ...FOREST_START } };
    this.registry.set("playerLocation", forestLocation);
    saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, forestLocation);
    this.scene.start("ForestScene");
  }

  private configureInput(): void {
    if (!this.input.keyboard) return;
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = {
      W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      ONE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      TWO: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      THREE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      FOUR: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      FIVE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
      SIX: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SIX)
    };
    this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.escapeKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.forestKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
  }

  private readDirection(): MoveDirection | null {
    if (this.cursors.up.isDown || this.keys.W.isDown) return "up";
    if (this.cursors.right.isDown || this.keys.D.isDown) return "right";
    if (this.cursors.down.isDown || this.keys.S.isDown) return "down";
    if (this.cursors.left.isDown || this.keys.A.isDown) return "left";
    return null;
  }

  private drawWorld(): void {
    const graphics = this.add.graphics().setDepth(-100);
    const tiles: TilePoint[] = [];
    VILLAGE_MAP.forEach((line, row) => {
      for (let col = 0; col < line.length; col += 1) tiles.push({ col, row });
    });
    tiles.sort((a, b) => a.col + a.row - (b.col + b.row) || a.col - b.col);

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
      if (kind === "tree" && tile.col > 0 && tile.row > 0) {
        this.addTree(center.x, center.y - 7).setDepth(center.y + 4);
      }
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

  private createResidents(): void {
    this.residents = VILLAGE_RESIDENTS.map(definition => {
      const point = tileToScreen(definition.start);
      const sprite = this.add.container(point.x, point.y - 3);
      sprite.add(this.add.ellipse(0, 10, 17, 7, 0x14231b, 0.45));
      sprite.add(this.add.circle(0, 0, 7, definition.color).setStrokeStyle(2, 0x26382d));
      sprite.add(this.add.circle(0, -8, 4, 0xe7c9a2));
      sprite.add(this.add.text(0, -23, definition.name, {
        fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#f1e7d0",
        stroke: "#1a2b20", strokeThickness: 3
      }).setOrigin(0.5));
      const interactionMarker = this.add.text(12, -32, "E", {
        fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#fff4c9",
        backgroundColor: "#78572c", padding: { x: 4, y: 2 }, stroke: "#1a2b20", strokeThickness: 2
      }).setOrigin(0.5).setVisible(false);
      sprite.add(interactionMarker);
      sprite.setData("interactionMarker", interactionMarker);
      sprite.setDepth(point.y + 20);
      return { definition, tile: { ...definition.start }, routeIndex: 0, nextMoveAt: 0, sprite };
    });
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
    panel.fillStyle(0x14231d, 0.9);
    panel.fillRoundedRect(14, 14, 250, 76, 8);
    panel.lineStyle(1, 0xc5a66c, 0.55);
    panel.strokeRoundedRect(14, 14, 250, 76, 8);
    this.add.text(27, 23, "晨曦村 · 安全區域", {
      fontFamily: "Georgia, serif", fontSize: "14px", color: "#ead7aa"
    }).setScrollFactor(0).setDepth(2001);
    this.add.text(27, 47, "Lv.1 冒險者　HP 100 / 100", {
      fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#c4d1c4"
    }).setScrollFactor(0).setDepth(2001);
    this.add.text(27, 66, "WASD 移動　E 交談　F 前往幽暗森林", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#9eb29f"
    }).setScrollFactor(0).setDepth(2001);

    this.promptText = this.add.text(16, 520, "先找莉亞接取委託｜靠近居民後按 E 交談", {
      fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#fff0c8",
      backgroundColor: "#14231df2", padding: { x: 11, y: 8 }
    }).setOrigin(0, 1).setScrollFactor(0).setDepth(2001);

    const trackerBackground = this.add.graphics().setScrollFactor(0).setDepth(2000);
    trackerBackground.fillStyle(0x14231d, 0.94);
    trackerBackground.fillRoundedRect(14, 104, 286, 112, 9);
    trackerBackground.lineStyle(1, 0xc5a66c, 0.65);
    trackerBackground.strokeRoundedRect(14, 104, 286, 112, 9);
    this.questTracker = this.add.text(29, 118, "", {
      fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#f0e6cc",
      lineSpacing: 6, wordWrap: { width: 256 }
    }).setScrollFactor(0).setDepth(2001);
    this.refreshQuestTracker();

    const forestButton = this.add.text(944, 510, "進入幽暗森林  F  →", {
      fontFamily: "Arial, sans-serif", fontSize: "13px", color: "#fff0c8",
      backgroundColor: "#75542ddd", padding: { x: 14, y: 10 }
    }).setOrigin(1, 1).setScrollFactor(0).setDepth(2100).setInteractive({ useHandCursor: true });
    forestButton.on("pointerdown", () => this.enterForest());
    forestButton.on("pointerover", () => forestButton.setStyle({ backgroundColor: "#9a7040" }));
    forestButton.on("pointerout", () => forestButton.setStyle({ backgroundColor: "#75542ddd" }));
  }

  private createAiPanel(): void {
    this.aiPanel = this.add.text(680, 14, "", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#dce8d5",
      backgroundColor: "#14231de8", padding: { x: 9, y: 8 }, lineSpacing: 4,
      wordWrap: { width: 245 }
    }).setScrollFactor(0).setDepth(2002);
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
    const before=this.aiWorld;
    this.aiWorld = advanceAiWorldByElapsedTime(this.aiWorld,Date.now());
    if(this.aiWorld===before)return;
    if(this.playerParty){const ids=new Set(this.playerParty.memberIds),companions=before.agents.filter(agent=>ids.has(agent.id));this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(agent=>{const companion=companions.find(item=>item.id===agent.id);return companion?{...agent,zone:"village" as const,tile:{...companion.tile},activity:"social" as const,state:"idle" as const}:agent;})};}
    this.registry.set("aiWorld", this.aiWorld);
    saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, {zone:"village",tile:{...this.playerTile}});
    this.refreshAiPanel();
    this.syncAiActors();
  }

  private syncAiActors(initial = false): void {
    const visible = new Set(this.aiWorld.agents.filter(agent => agent.zone === "village").map(agent => agent.id));
    for (const [id, sprite] of this.aiActors) {
      if (!visible.has(id)) { sprite.destroy(); this.aiActors.delete(id); }
    }
    for (const agent of this.aiWorld.agents) {
      if (agent.zone !== "village") continue;
      const point = tileToScreen(agent.tile);
      let sprite = this.aiActors.get(agent.id);
      if (!sprite) {
        const definition = AI_AGENT_DEFINITIONS.find(item => item.id === agent.id);
        const color = agent.color ?? definition?.color ?? 0x8dbb83;
        sprite = this.add.container(point.x, point.y - 3);
        sprite.add(this.add.ellipse(0, 10, 17, 7, 0x14231b, 0.42));
        sprite.add(this.add.circle(0, 0, 7, color).setStrokeStyle(2, 0x25382d));
        sprite.add(this.add.circle(0, -8, 4, 0xe7c9a2));
        sprite.add(this.add.text(0, -23, agent.name, {fontFamily:"Arial, sans-serif",fontSize:"9px",color:"#f1e7d0",stroke:"#1a2b20",strokeThickness:3}).setOrigin(0.5));
        const partyMarker=this.add.text(10,-15,"隊",{fontFamily:"Arial, sans-serif",fontSize:"8px",color:"#f6d88d",stroke:"#1a2b20",strokeThickness:2}).setOrigin(0.5).setVisible(Boolean(agent.partyId)||Boolean(this.playerParty?.memberIds.includes(agent.id)));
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
    const lines = this.aiWorld.agents.map(agent => `${agent.name}｜${agent.zone === "village" ? "晨曦村" : "幽暗森林"} · ${agentActivityLabel(agent.activity)} · 體力 ${agent.stamina} · 勝場 ${agent.adventureWins ?? 0} · 金幣 ${agent.adventureGold ?? 0}${agent.partyId ? " · 組隊" : ""}${agent.relationships?.player ? ` · 你：${relationshipLabel(agent.relationships.player)}` : ""}`);
    const hour = String(Math.floor(this.aiWorld.worldMinute / 60)).padStart(2, "0");
    const minute = String(this.aiWorld.worldMinute % 60).padStart(2, "0");
    const latest=this.aiWorld.agents.filter(agent=>agent.lastHuntSummary).sort((a,b)=>(b.lastHuntMinute??-1)-(a.lastHuntMinute??-1))[0];
    const party=this.playerParty?this.aiWorld.agents.filter(agent=>this.playerParty?.memberIds.includes(agent.id)):[];
    const partyLine=party.length?`\n\n玩家隊伍 ${party.length}/3：${party.map(agent=>`${agent.name}（${agent.classId==="warrior"?"戰士":agent.classId==="mage"?"法師":"遊俠"} HP ${agent.companionHp??0} MP ${agent.companionMp??0}）`).join("、")}`:"\n\n玩家隊伍：尚未組隊";
    this.aiPanel.setText(`自主冒險者 ${this.aiWorld.agents.length} 名\n世界時間 ${hour}:${minute}${partyLine}\n\n${lines.join("\n")}${latest?`\n\n最近戰報：${latest.lastHuntSummary}`:""}`);
  }

  private createDialoguePanel(): void {
    this.dialoguePanel = this.add.container(18, 335).setScrollFactor(0).setDepth(3000).setVisible(false);
    const background = this.add.graphics();
    background.fillStyle(0x111d19, 0.97);
    background.fillRoundedRect(0, 0, 540, 190, 10);
    background.lineStyle(1, 0xc7aa6d, 0.85);
    background.strokeRoundedRect(0, 0, 540, 190, 10);
    const hint = this.add.text(518, 12, "E / ESC 關閉", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#9eb29f"
    }).setOrigin(1, 0);
    const name = this.add.text(18, 14, "", {
      fontFamily: "Georgia, serif", fontSize: "17px", color: "#e6ca91"
    });
    this.dialogueText = this.add.text(18, 48, "", {
      fontFamily: "Arial, sans-serif", fontSize: "13px", color: "#e4e7dc",
      lineSpacing: 7, wordWrap: { width: 500 }
    });
    this.dialoguePanel.add([background, name, this.dialogueText, hint]);
    const choices = [
      { label: "詢問近況", action: () => this.chooseAgentDialogue("ask") },
      { label: "提供協助", action: () => this.chooseAgentDialogue("help") },
      { label: "給予稱讚", action: () => this.chooseAgentDialogue("praise") },
      { label: "出言不遜", action: () => this.chooseAgentDialogue("insult") },
      { label: "邀請同行", action: () => this.inviteDialogueAgent() },
      { label: "邀請離隊", action: () => this.dismissDialogueAgent() }
    ];
    this.dialogueChoiceButtons = choices.map((choice, index) => {
      const button = this.add.text(18 + index * 86, 151, choice.label, {
        fontFamily: "Arial, sans-serif", fontSize: "10px", color: "#fff1cf",
        backgroundColor: "#49664d", padding: { x: 7, y: 7 }
      }).setInteractive({ useHandCursor: true }).setVisible(false);
      button.on("pointerdown", choice.action);
      button.on("pointerover", () => button.setStyle({ backgroundColor: "#718b5e" }));
      button.on("pointerout", () => button.setStyle({ backgroundColor: "#49664d" }));
      this.dialoguePanel.add(button);
      return button;
    });
    this.dialoguePanel.setData("nameLabel", name);
  }

  private nearestResident(): ResidentActor | null {
    const nearby = this.residents
      .map(resident => ({
        resident,
        distance: Math.abs(resident.tile.col - this.playerTile.col) + Math.abs(resident.tile.row - this.playerTile.row)
      }))
      .filter(item => item.distance <= 4)
      .sort((a, b) => a.distance - b.distance);
    return nearby[0]?.resident ?? null;
  }

  private nearestAiAgent(): Agent | null {
    return this.aiWorld.agents
      .map(agent => ({ agent, distance: Math.abs(agent.tile.col - this.playerTile.col) + Math.abs(agent.tile.row - this.playerTile.row) }))
      .filter(item => item.agent.zone === "village" && item.distance <= 3)
      .sort((a, b) => a.distance - b.distance || a.agent.id.localeCompare(b.agent.id))[0]?.agent ?? null;
  }

  private updatePrompt(): void {
    const resident = this.nearestResident();
    const agent = this.nearestAiAgent();
    this.residents.forEach(item => {
      const marker = item.sprite.getData("interactionMarker") as Phaser.GameObjects.Text | undefined;
      marker?.setVisible(item === resident);
      if (marker) marker.setText(item.definition.id === "lia" && this.questJournal.forestPatrol.status === "available" ? "!" : "E");
    });
    this.promptText.setText(resident
      ? resident.definition.id === "lia" && this.questJournal.forestPatrol.status === "available"
        ? "委託發布者：莉亞！靠近後按 E 接取森林清剿"
        : `按 E 與 ${resident.definition.name}（${resident.definition.role}）交談`
      : agent ? `按 E 與 ${agent.name} 交談（自主居民）` : questStatusText(this.questJournal));
  }

  private interactWithNearestResident(): void {
    const resident = this.nearestResident();
    if (!resident) { this.interactWithNearestAiAgent(); return; }
    this.dialogueAgentId = null;
    this.dialogueChoiceButtons.forEach(button => button.setVisible(false));
    const nameLabel = this.dialoguePanel.getData("nameLabel") as Phaser.GameObjects.Text;
    nameLabel.setText(`${resident.definition.name} · ${resident.definition.role}`);
    if (resident.definition.id === "lia" && this.questJournal.forestPatrol.status === "available") {
      this.questJournal = acceptForestPatrol(this.questJournal);
      this.registry.set("questJournal", this.questJournal);
      this.refreshQuestTracker();
      const character = this.registry.get("playerCharacter");
      saveBrowserGame(character, this.questJournal, this.aiWorld, this.playerParty, {zone:"village",tile:{...this.playerTile}});
      this.dialogueText.setText(`${resident.definition.greeting}\n\n【委託：${FOREST_PATROL_QUEST.title}】\n${FOREST_PATROL_QUEST.description}\n目標：擊敗 ${FOREST_PATROL_QUEST.targetDefeats} 隻怪物。獎勵：${FOREST_PATROL_QUEST.xpReward} EXP、${FOREST_PATROL_QUEST.goldReward} 金幣。\n\n${questStatusText(this.questJournal)}`);
    } else {
      this.dialogueText.setText(`${resident.definition.greeting}\n\n${questStatusText(this.questJournal)}`);
    }
    this.dialoguePanel.setVisible(true);
    this.dialogueOpen = true;
  }

  private interactWithNearestAiAgent(): void {
    const agent=this.nearestAiAgent();
    if(!agent)return;
    this.dialogueAgentId=agent.id;
    const nameLabel=this.dialoguePanel.getData("nameLabel") as Phaser.GameObjects.Text;
    const score=agent.relationships?.player??0;
    nameLabel.setText(`${agent.name} · ${agent.persona} · ${relationshipLabel(score)}`);
    this.dialogueText.setText(`${buildPlayerGreeting(agent)}\n\n選擇下方互動，對方會記住你的態度；關係良好時可以邀請同行。`);
    this.dialogueChoiceButtons.forEach(button => button.setVisible(true));
    this.dialoguePanel.setVisible(true);
    this.dialogueOpen=true;
  }

  private chooseAgentDialogue(choice:PlayerInteractionChoice):void {
    if(!this.dialogueAgentId)return;
    const agent=this.aiWorld.agents.find(item=>item.id===this.dialogueAgentId);
    if(!agent)return;
    const result=interactWithAgent(agent,choice,this.aiWorld.worldMinute);
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>item.id===agent.id?result.agent:item)};
    this.registry.set("aiWorld",this.aiWorld);
    const nameLabel=this.dialoguePanel.getData("nameLabel") as Phaser.GameObjects.Text;
    nameLabel.setText(`${agent.name} · ${relationshipLabel(result.relationship)}`);
    this.dialogueText.setText(`${result.response}\n\n${result.accepted?"彼此關係："+relationshipLabel(result.relationship)+"（"+(result.relationship>=0?"+":"")+(result.relationship-(agent.relationships?.player??0))+"）": "你們剛談過，對方希望稍後再聊。"}\n\n你仍可邀請同行或讓隊友離隊。`);
    this.dialogueChoiceButtons.forEach((button, index) => button.setVisible(index >= 4));
    saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, {zone:"village",tile:{...this.playerTile}});
    this.dialogueAgentId=null;
    this.refreshAiPanel();
  }

  private closeDialogue(): void {
    this.dialoguePanel.setVisible(false);
    this.dialogueChoiceButtons.forEach(button => button.setVisible(false));
    this.dialogueOpen = false;
    this.dialogueAgentId = null;
    saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, {zone:"village",tile:{...this.playerTile}});
  }

  private movePlayer(direction: MoveDirection, time: number): void {
    this.nextPlayerMoveAt = time + this.moveInterval;
    const target = nextPlayerTile(this.playerTile, direction, isWalkable);
    if (!target) return;
    if (this.residents.some(resident => keyOf(resident.tile) === keyOf(target))) return;
    this.playerTile = target;
    this.updatePartyFollow();
    const point = tileToScreen(target);
    this.tweens.add({
      targets: this.player, x: point.x, y: point.y - 4, duration: 115, ease: "Sine.Out",
      onStart: () => this.player.setDepth(point.y + 30)
    });
  }


  private inviteDialogueAgent(): void {
    if(!this.dialogueAgentId)return;
    const agent=this.aiWorld.agents.find(item=>item.id===this.dialogueAgentId);
    if(!agent)return;
    const result=inviteAgentToPlayerParty(agent,{zone:"village",tile:this.playerTile},this.aiWorld.worldMinute,this.playerParty);
    this.dialogueText.setText(result.reason+"\\n\\n"+(result.accepted?"隊伍成員："+(result.state?.memberIds.length??0)+"/"+PLAYER_PARTY_LIMIT+"。按 6 可讓目前交談的隊友離隊。":"可以先透過交談建立信任，再嘗試邀請。")+"\\n\\nE / ESC 關閉");
    if(result.accepted){
      this.playerParty=result.state;
      this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>item.id===agent.id?result.agent:item)};
      this.registry.set("aiWorld",this.aiWorld);
      this.registry.set("playerParty",this.playerParty);
      this.refreshAiPanel();
      saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, {zone:"village",tile:{...this.playerTile}});
    }
  }

  private dismissDialogueAgent(): void {
    if(!this.dialogueAgentId||!this.playerParty?.memberIds.includes(this.dialogueAgentId)){
      this.dialogueText.setText("這位居民目前不是你的隊友。\\n\\nE / ESC 關閉");return;
    }
    const agent=this.aiWorld.agents.find(item=>item.id===this.dialogueAgentId);
    if(!agent)return;
    const result=dismissPlayerParty(this.playerParty,agent,this.aiWorld.worldMinute);
    this.playerParty=result.state;
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>item.id===agent.id?result.agent:item)};
    this.registry.set("aiWorld",this.aiWorld);
    this.registry.set("playerParty",this.playerParty);
    this.dialogueText.setText(result.reason+"\\n\\nE / ESC 關閉");
    this.refreshAiPanel();
    saveBrowserGame(this.registry.get("playerCharacter"), this.questJournal, this.aiWorld, this.playerParty, {zone:"village",tile:{...this.playerTile}});
  }

  private movePartyMemberToZone(zone:"village"|"forest"):void{
    if(!this.playerParty)return;
    const ids=new Set(this.playerParty.memberIds);
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>ids.has(item.id)?{...item,zone,tile:{col:9+this.playerParty!.memberIds.indexOf(item.id),row:8},activity:"explore" as const,state:"traveling" as const}:item)};
    this.registry.set("aiWorld",this.aiWorld);
  }

  private updatePartyFollow():void{
    if(!this.playerParty)return;
    const ids=new Set(this.playerParty.memberIds),updates=new Map<string,TilePoint>();
    for(const agent of this.aiWorld.agents.filter(item=>ids.has(item.id)&&item.zone==="village")){
      const occupied=[...this.residents.map(item=>item.tile),...this.aiWorld.agents.filter(item=>item.id!==agent.id&&item.zone==="village").map(item=>updates.get(item.id)??item.tile),this.playerTile];
      const target=findPlayerCompanionFollowTile({zone:"village",tile:this.playerTile},occupied);
      if(!target)continue;
      const path=findPath(agent.tile,target,isWalkable,new Set(occupied.map(keyOf)));
      if(path.length)updates.set(agent.id,path[0]);
    }
    if(!updates.size)return;
    this.aiWorld={...this.aiWorld,agents:this.aiWorld.agents.map(item=>updates.has(item.id)?{...item,tile:updates.get(item.id)!}:item)};
    this.syncAiActors();
  }

  private updateResidents(time: number): void {
    for (const resident of this.residents) {
      if (time < resident.nextMoveAt) continue;
      resident.nextMoveAt = time + this.residentMoveInterval;
      const route = resident.definition.route;
      const destination = route[(resident.routeIndex + 1) % route.length];
      const blocked = new Set<string>([
        keyOf(this.playerTile),
        ...this.residents.filter(other => other !== resident).map(other => keyOf(other.tile))
      ]);
      const path = findPath(resident.tile, destination, isWalkable, blocked);
      const next = path[0];
      if (!next) continue;
      resident.tile = next;
      if (keyOf(next) === keyOf(destination)) resident.routeIndex = (resident.routeIndex + 1) % route.length;
      const point = tileToScreen(next);
      this.tweens.add({
        targets: resident.sprite, x: point.x, y: point.y - 3, duration: 430, ease: "Sine.InOut",
        onStart: () => resident.sprite.setDepth(point.y + 20)
      });
    }
  }
}
