import { describe, expect, it } from "vitest";
import { createCharacter } from "../../src/core/character/character";
import { acceptForestPatrol, createQuestJournal, FOREST_PATROL_QUEST, recordForestMonsterDefeat } from "../../src/core/quests/quests";

describe("森林清剿委託", () => {
  it("starts available and can be accepted once", () => {
    const journal = createQuestJournal();
    expect(journal.forestPatrol.status).toBe("available");
    const accepted = acceptForestPatrol(journal);
    expect(accepted.forestPatrol.status).toBe("active");
    expect(acceptForestPatrol(accepted)).toEqual(accepted);
  });

  it("tracks defeats and grants the reward exactly once at the target", () => {
    let character = createCharacter();
    let journal = acceptForestPatrol(createQuestJournal());
    for (let i = 0; i < FOREST_PATROL_QUEST.targetDefeats - 1; i += 1) {
      const result = recordForestMonsterDefeat(character, journal);
      character = result.character;
      journal = result.journal;
      expect(result.completedNow).toBe(false);
    }
    const completed = recordForestMonsterDefeat(character, journal);
    expect(completed.completedNow).toBe(true);
    expect(completed.journal.forestPatrol.status).toBe("completed");
    expect(completed.character.gold).toBe(FOREST_PATROL_QUEST.goldReward);
    expect(completed.character.xp).toBe(FOREST_PATROL_QUEST.xpReward);
    const repeated = recordForestMonsterDefeat(completed.character, completed.journal);
    expect(repeated.completedNow).toBe(false);
    expect(repeated.character.gold).toBe(completed.character.gold);
    expect(repeated.character.xp).toBe(completed.character.xp);
  });

  it("does not progress or reward an unaccepted quest", () => {
    const character = createCharacter();
    const journal = createQuestJournal();
    const result = recordForestMonsterDefeat(character, journal);
    expect(result.journal).toEqual(journal);
    expect(result.character).toBe(character);
  });
});
