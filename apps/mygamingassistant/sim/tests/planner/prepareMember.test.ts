import { describe, expect, it } from 'vitest';
import { guildCraftables } from '../../src/planner/craftables';
import { prepareMember } from '../../src/planner/prepareMember';
import { memberFromPreset } from '../memberFromPreset';
import { DATA } from './syntheticGuild';

const prepared = (talents: [] | undefined) => {
  const member = memberFromPreset('warlock_smds', talents ? { talents } : {});
  const result = prepareMember(member, [], guildCraftables([], DATA), DATA);
  if (!result.ok) throw new Error(result.reasons.join('\n'));
  return result;
};

describe('prepareMember', () => {
  it("carries what the profile assumes into the member's numbers", () => {
    expect(prepared([]).notCounted.assumptions).toEqual([
      "No talent points are spent, so the talents are the SM/DS preset's.",
    ]);
    expect(prepared(undefined).notCounted.assumptions).toEqual([]);
  });
});
