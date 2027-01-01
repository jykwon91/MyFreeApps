import type { RaidEntry, RaidGroups, RaidPage } from "@mygamingassistant/api-client/wow/types/raid";

export const RAID_WEB_ID = "0123456789abcdef0123456789abcdef";
export const RAID_TEST_TITLE = "Test Raid";
export const RAID_DISCORD_URL = "https://discord.example/channels/1/2/3";
const DAY_MS = 86_400_000;
const SECOND_MS = 1_000;

/** A player as the page lists them: "Test Character <n>". */
export function testRaidEntry(n: number, patch: Partial<RaidEntry> = {}): RaidEntry {
  return {
    id: `signup-${n}`,
    number: n,
    name: `Test Character ${n}`,
    wow_class: "warrior",
    spec: "Protection Warrior",
    icon: "warrior_protection",
    role_group: "tank",
    late: false,
    queued: false,
    ...patch,
  };
}

/** The raid as `GET /wow/raids/{web_id}` answers it, starting three days from now: "Test Raid", open, with a tank column, a mage column and the three lists. */
export function testRaidPage(patch: Partial<RaidPage> = {}): RaidPage {
  const startsAt = Math.floor((Date.now() + 3 * DAY_MS) / SECOND_MS);
  return {
    web_id: RAID_WEB_ID,
    title: RAID_TEST_TITLE,
    raid_key: "onyxia",
    raid_name: "Onyxia's Lair",
    leader_name: "Test Character 1",
    starts_at: new Date(startsAt * SECOND_MS).toISOString(),
    closes_at: new Date((startsAt - 7_200) * SECOND_MS).toISOString(),
    state: "open",
    cancel_reason: null,
    size_cap: 40,
    seats_taken: 3,
    late: 1,
    queued: 1,
    color: "#e67e22",
    banner_url: "/api/discord/raid-banners/onyxia.png?v=test",
    discord_url: RAID_DISCORD_URL,
    description: [
      { kind: "text", text: "Bring fire resistance. Ask " },
      { kind: "mention", text: "@Test Role" },
      { kind: "text", text: " about invites." },
    ],
    roles: [
      { role: "tank", label: "Tanks", icon: "role_tank", count: 1, limit: 2 },
      { role: "ranged", label: "Ranged", icon: "role_ranged", count: 2, limit: null },
    ],
    columns: [
      { key: "tank", label: "Tanks", icon: "role_tank", count: 1, limit: 2, entries: [testRaidEntry(1, { late: true })] },
      {
        key: "mage",
        label: "Mage",
        icon: "mage",
        count: 2,
        limit: null,
        entries: [testRaidEntry(2, { wow_class: "mage", spec: "Frost Mage", icon: "mage_frost", role_group: "ranged" }), testRaidEntry(3, { wow_class: "mage", spec: null, icon: "mage", role_group: "ranged", queued: true })],
      },
    ],
    lists: [
      { status: "tentative", label: "Tentative", icon: "status_tentative", entries: [testRaidEntry(4, { number: null })] },
      { status: "bench", label: "Bench", icon: "status_bench", entries: [testRaidEntry(5, { number: null })] },
      { status: "absence", label: "Absence", icon: "status_absence", entries: [testRaidEntry(6, { number: null }), testRaidEntry(7, { number: null })] },
    ],
    groups: null,
    icons_version: "test",
    ...patch,
  };
}

/** The leader's groups: group 1 holds the tank, group 2 a mage; one seated player is in none. */
export function testRaidGroups(patch: Partial<RaidGroups> = {}): RaidGroups {
  return {
    groups: [
      { number: 1, entries: [testRaidEntry(1, { number: null })] },
      { number: 2, entries: [testRaidEntry(2, { number: null, wow_class: "mage", spec: "Frost Mage", icon: "mage_frost" })] },
    ],
    unplaced: 1,
    updated_at: new Date().toISOString(),
    ...patch,
  };
}
