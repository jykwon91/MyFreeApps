-- MGA Herbalists, the memory: who has been seen gathering herbs.
--
-- The game has no call that tells an addon another player's professions (not for your faction, not for the other),
-- and Forever hides the combat log from addons. The one honest signal left is a player starting an herb-gathering
-- cast that you can see: as your target, your mouseover, a nameplate or a groupmate. So this can never say who is
-- an herbalist in advance, only that someone just started gathering, and it remembers that for the next time.
--
-- Saved in MGAHerbalistsDB = { version, settings = { enabled, sound, watch },
--   restore = { [cvar] = value before watching }, heard = { own, others } (cast spell IDs, no names), seen = { ["Name-Realm"] = entry } } with
--   entry = { name, faction ("Horde" | "Alliance" | nil), seen (time), zone, alerted (time) }

MGAHerbalists = {}
local M = MGAHerbalists

-- Every rank of the gathering cast: OPEN_LOCK on lock type 2 (herbs) in Spell/SpellEffect of both the Forever
-- (wowf 1.60.1.71427) and Classic Era (1.15.9.71313) clients. The skill ranks themselves (2372, 2373, 3571, 11994)
-- and the passive "Herbalism +n" (9134, 13614) are never cast on a plant, so they are not here.
M.GATHER_SPELL_IDS = { [2366] = true, [2368] = true, [2369] = true, [2371] = true, [3570] = true, [11993] = true }
-- The cast is "Herb Gathering" in Classic Era and "Herbalism" in Forever's English client; other languages are
-- learned from the IDs above at login (M.LearnNames).
M.GATHER_SPELL_NAMES = { ["Herb Gathering"] = true, ["Herbalism"] = true }

M.EXPIRE_AFTER = 30 * 24 * 60 * 60 -- an herbalist not seen gathering for this long is forgotten
M.MAX_ENTRIES = 1000 -- the oldest sighting goes first
M.ALERT_AGAIN = 10 * 60 -- a known herbalist is announced again after this long

M.HORDE, M.ALLIANCE = "Horde", "Alliance"
M.FACTION_OF_RACE = {
  Human = "Alliance", Dwarf = "Alliance", NightElf = "Alliance", Gnome = "Alliance", Draenei = "Alliance",
  Orc = "Horde", Scourge = "Horde", Tauren = "Horde", Troll = "Horde", BloodElf = "Horde",
}

-- A value the client hides from addons is "secret": it can't be compared or stored. Anything it may hide goes
-- through here first; a secret one comes back as nil.
local function open(value)
  if issecretvalue and issecretvalue(value) then return nil end
  return value
end

function M.DB()
  MGAHerbalistsDB = MGAHerbalistsDB or {}
  local d = MGAHerbalistsDB
  d.version = d.version or 1
  d.settings = d.settings or {}
  if d.settings.enabled == nil then d.settings.enabled = true end
  if d.settings.sound == nil then d.settings.sound = true end
  if d.settings.watch == nil then d.settings.watch = true end
  d.restore = d.restore or {}
  d.heard = d.heard or { own = {}, others = {} }
  d.seen = d.seen or {}
  return d
end

-- Names ----------------------------------------------------------------------------------------------------

local learnedNames = {}

-- The gathering spell's name in the game's own language.
function M.LearnNames()
  local nameOf = (C_Spell and C_Spell.GetSpellName) or GetSpellInfo
  for id in pairs(M.GATHER_SPELL_IDS) do
    local name = open(nameOf(id))
    if type(name) == "string" and name ~= "" then learnedNames[name] = true end
  end
end

-- By spell ID first, which holds in every language; a cast known only by name (the game gave no ID) is matched on
-- the English and learned names.
function M.IsGatherSpell(spellID, spellName)
  spellID, spellName = open(spellID), open(spellName)
  if type(spellID) == "number" and M.GATHER_SPELL_IDS[spellID] then return true end
  if type(spellName) ~= "string" then return false end
  return M.GATHER_SPELL_NAMES[spellName] == true or learnedNames[spellName] == true
end

-- Who -------------------------------------------------------------------------------------------------------

local function ownRealm()
  if GetNormalizedRealmName then return GetNormalizedRealmName() end
  return (GetRealmName():gsub("[%s%-]", ""))
end

-- The saved key is always "Name-Realm"; the name shown drops your own realm.
local function identity(unit)
  if open(UnitExists(unit)) ~= true or open(UnitIsPlayer(unit)) ~= true then return nil end
  if open(UnitIsUnit(unit, "player")) == true then return nil end
  local guid = open(UnitGUID(unit))
  local name, realm = UnitName(unit)
  name, realm = open(name), open(realm)
  if type(guid) ~= "string" or type(name) ~= "string" or name == "" then return nil end
  if type(realm) ~= "string" or realm == "" then realm = ownRealm() end
  local shown = realm == ownRealm() and name or (name .. "-" .. realm)
  return guid, name .. "-" .. realm, shown
end

-- "Horde" or "Alliance" for a player unit: what the unit says, else the race the GUID belongs to; nil when neither
-- is readable.
function M.Faction(unit, guid)
  local group = open(UnitFactionGroup and UnitFactionGroup(unit))
  if group == M.HORDE or group == M.ALLIANCE then return group end
  local raceFile = guid and GetPlayerInfoByGUID and select(4, GetPlayerInfoByGUID(guid))
  return M.FACTION_OF_RACE[open(raceFile)]
end

local function where()
  local zone, sub = GetRealZoneText() or "", GetSubZoneText() or ""
  if zone == "" then return sub ~= "" and sub or nil end
  if sub ~= "" and sub ~= zone then return zone .. " - " .. sub end
  return zone
end

-- What the game lets us hear ------------------------------------------------------------------------------

M.MAX_OWN_SPELLS = 50

-- Tallies cast spell IDs, no names: your own (to check the gathering IDs above against this client) and other
-- players' (to check the game reports their casts at all).
function M.Hear(unit, spellID)
  spellID = open(spellID)
  local heard = M.DB().heard
  if unit == "player" then
    local count = 0
    for _ in pairs(heard.own) do count = count + 1 end
    if type(spellID) == "number" and count < M.MAX_OWN_SPELLS then heard.own[spellID] = true end
  elseif identity(unit) then
    local key = type(spellID) == "number" and spellID or "hidden"
    heard.others[key] = (heard.others[key] or 0) + 1
  end
end

-- Remembering ----------------------------------------------------------------------------------------------

local function prune(seen, now)
  local count, oldestKey = 0, nil
  for key, entry in pairs(seen) do
    if now - entry.seen > M.EXPIRE_AFTER then
      seen[key] = nil
    else
      count = count + 1
      if not oldestKey or entry.seen < seen[oldestKey].seen then oldestKey = key end
    end
  end
  if count > M.MAX_ENTRIES then seen[oldestKey] = nil end
end

-- A player unit started casting spellID (or spellName). Returns the entry and whether to announce them: true the
-- first time, and again once ALERT_AGAIN has passed; a gather cast after another one moments ago is quiet.
function M.Note(unit, spellID, spellName, now)
  if not M.IsGatherSpell(spellID, spellName) then return nil, false end
  local guid, key, shown = identity(unit)
  if not guid then return nil, false end
  local seen = M.DB().seen
  local entry = seen[key]
  local announce = entry == nil or now - entry.alerted >= M.ALERT_AGAIN
  if not entry then
    entry = { name = shown, alerted = now }
    seen[key] = entry
  end
  entry.seen, entry.zone = now, where()
  entry.faction = M.Faction(unit, guid) or entry.faction
  if announce then entry.alerted = now end
  prune(seen, now)
  return entry, announce
end

-- A unit you have just looked at (target, mouseover, nameplate) that is already mid-cast when you see it.
function M.SightCast(unit, now)
  if open(UnitExists(unit)) ~= true then return nil, false end
  local name, _, _, _, _, _, _, _, spellID = UnitCastingInfo(unit)
  return M.Note(unit, spellID, name, now)
end

-- The remembered herbalist behind a player unit, or nil.
function M.Lookup(unit, now)
  local guid, key = identity(unit)
  local entry = guid and M.DB().seen[key]
  if entry and now - entry.seen <= M.EXPIRE_AFTER then return entry end
  return nil
end

-- Remembered herbalists, newest first.
function M.List(now)
  local list = {}
  for _, entry in pairs(M.DB().seen) do
    if now - entry.seen <= M.EXPIRE_AFTER then table.insert(list, entry) end
  end
  table.sort(list, function(a, b) return a.seen > b.seen end)
  return list
end

function M.Clear()
  M.DB().seen = {}
end
