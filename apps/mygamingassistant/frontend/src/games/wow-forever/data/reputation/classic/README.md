# Reputation rewards — Classic sources

`reputationRewardSources.json` says where each reputation reward was sold or
given in Classic (vendors with their place, quest rewards), lists the Classic
reputation items no WoW Forever client has shown (`items`, same columns as the
Forever file), and how each faction's standing was earned in Classic: the
quests that give it (`quest_template` `RewRepFaction*`) and the creatures whose
kill gives it up to a standing (`creature_onkill_reputation`).

Derived from [cmangos classic-db](https://github.com/cmangos/classic-db) at
commit `ec4f596146be6467ea93c57397858e329e2db852` (`item_template`, `npc_vendor`, `npc_vendor_template`,
`creature_template`, `creature`, `quest_template`, `creature_onkill_reputation`),
licensed GPL-3.0 — see `LICENSE`. No cmangos code is used. Written by
`python -m scripts.wow_reputation.rewards_build`; never hand-edit.
