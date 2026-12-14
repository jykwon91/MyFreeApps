-- MGA Buffs — a reminder, out of combat, when a buff you want is missing or about to run out, or your gear breaks.
--
--   Pet:       Warlocks and Hunters who can summon or call one: no pet out, or a dead one. Quiet while
--              mounted or on a flight, and for a Warlock who sacrificed their demon.
--   Armor:     Demon Skin / Demon Armor (Warlock), Frost / Ice / Mage Armor (Mage), Inner Fire (Priest).
--   Soulstone: Warlocks from level 18 — your Soulstone on someone in the group running out, none
--              on anyone while a stone in your bags is ready, or no stone in your bags at all.
--   Food:      Well Fed (and the few foods whose buff has another name). Quiet while you eat.
--   Healthstone: none in your bags. Warlocks who know Create Healthstone make one; everyone else
--              asks the Warlock in the group.
--   Weapon stone: Warlocks who know Create Firestone or Create Spellstone: no temporary
--              main-hand enchant (use the stone in your bags, or make one), or one running out.
--   Group:     Fortitude, Arcane Intellect (not Warriors or Rogues), Mark of the Wild and a Paladin
--              Blessing — only when a Priest, Mage, Druid or Paladin is in your group (or you are
--              one), naming who to ask.
--   Party:     when you can cast one of those (or Divine Spirit), who in your group is missing it.
--              Out-of-range members are counted, not named.
--   Durability: anything you're wearing at 0 durability, so giving you no stats until repaired.
--
-- Warnings show in a small movable list with icons. A new one also flashes mid-screen with a
-- sound. In combat, dead or a ghost, the list hides: buffs wait until you can do something.
--
-- Three things are loud in combat too, in their own big movable banner (never the list):
--   Mycosis (Ancient of Decay, Hyjal Summit): while you have it, move out of the group and then get
--              dispelled. Priests, Paladins and Shamans who know a cure also see who else has it.
--              The client may hide debuffs from addons in a boss fight: then this can't see it, and
--              says so once in Hyjal Summit.
--   Subjugate Demon: only while a demon you subjugated is your pet. A countdown from `demonlead`
--              seconds out (and half that, and 5), each with a flash and sound, then "Demon broke
--              free!" if it goes. A demon you summoned never counts.
--   Soulstone in combat (Warlocks from level 18): the moment a ready stone in your bags could go on
--              a living, near, friendly player (and none of yours is on a living groupmate), once
--              each time that becomes true; and your stone on a groupmate running out, counted down
--              from `stonelead` seconds. Anything the client hides from addons in combat stays silent.
--   Neither reads the combat log.
--
-- Everything is set in the MGA settings window (the minimap button's right-click, or Options >
-- AddOns > MGA; MGAHub.lua builds it, this addon fills its Buffs section). The commands below
-- are shortcuts for the same settings.
--
--   /mgabuffs                 open the options
--   /mgabuffs status          what's on, and what's missing right now
--   /mgabuffs armor           turn a check off or on (also: pet, soulstone, healthstone, stone, food, group, party, durability)
--   /mgabuffs minutes 5       warn this many minutes before a buff runs out (1-30, default 3)
--   /mgabuffs sound           turn the sound and mid-screen flash off or on (sound on | sound off)
--   /mgabuffs demonalert      the Subjugate Demon countdown (demonalert on | off), demonlead 30 (10-120 s)
--   /mgabuffs mycosis         the Mycosis alert (mycosis on | off), mycosis test shows and sounds it
--   /mgabuffs stonecombat     the in-combat Soulstone alerts (stonecombat on | off), stonelead 120 (30-600 s)
--   /mgabuffs unlock | lock   drag the list somewhere else, then lock it
--   /mgabuffs reset           put the list back where it started

local ADDON = "MGA Buffs"
local PREFIX = "|cff33aaff" .. ADDON .. ":|r "
local TICK_SECONDS = 1
local MAX_ROWS = 12
local ROW_HEIGHT = 26
local ICON_SIZE = 22
local SOULSTONE_LEVEL = 18
-- A pet put away by mounting takes a moment to come back after you land.
local PET_RETURN_SECONDS = 3
local SOULSTONE_SECONDS = 30 * 60
local FOOD_ICON = "Interface\\Icons\\Spell_Misc_Food"
local CHECKS = { "durability", "pet", "armor", "soulstone", "healthstone", "stone", "food", "group", "party" }
local DEFAULTS = { mycosis = true, demonalert = true, stonecombat = true, demonlead = 30, stonelead = 120, durability = true, pet = true, armor = true, soulstone = true, healthstone = true, stone = true, food = true, group = true, party = true, minutes = 3, sound = true, locked = true }
local PARTY_NAMES_SHOWN = 3
local BROKEN_ICON = "Interface\\Icons\\Trade_BlackSmithing"
-- Inventory slot ids of everything that can wear out.
local DURABILITY_SLOTS = {
  { 1, "head" }, { 3, "shoulders" }, { 5, "chest" }, { 6, "waist" }, { 7, "legs" }, { 8, "feet" }, { 9, "wrists" },
  { 10, "hands" }, { 16, "main hand" }, { 17, "off hand" }, { 18, "ranged" },
}
local DEFAULT_POINT = { "TOP", "TOP", 0, -140 }
local DEFAULT_ALERT_POINT = { "TOP", "TOP", 0, -260 }
local ALERT_WIDTH = 640
local ALERT_LINES = 3
local ALERT_LINE_HEIGHT = 40
local ALERT_FONT_SIZE = 30
local DEMON_LEAD_RANGE = { 10, 120 }
local STONE_LEAD_RANGE = { 30, 600 }
local LEAD_STEP = 5
-- The last warning always comes at 5 seconds, whatever the lead.
local FINAL_WARNING_SECONDS = 5
-- A pet gone this long (not a loading screen) means the demon is gone.
local DEMON_GONE_SECONDS = 2
local DEMON_LOADING_SECONDS = 6
-- The demon never showed up after the cast: nothing was subjugated, so say nothing.
local DEMON_NEVER_ARRIVED_SECONDS = 4
-- Still your pet this long past its expected end: the timer was wrong, so stop quietly.
local DEMON_OVERRUN_SECONDS = 10
local BROKE_FREE_SHOWN_SECONDS = 10
-- An item's cooldown this short is the global cooldown, not a used stone.
local GLOBAL_COOLDOWN_SECONDS = 2
local COOLDOWN_EVENT_THROTTLE = 0.5

local WARN = { 1, 0.82, 0 }
local URGENT = { 1, 0.35, 0.25 }

-- Names and ids from the WoW Forever client files (build 1.60.1.70888).
local ARMOR = {
  WARLOCK = { names = { "Demon Armor", "Demon Skin" }, icon = 136185, label = function(level) return level < 20 and "Demon Skin" or "Demon Armor" end },
  MAGE = { names = { "Mage Armor", "Ice Armor", "Frost Armor" }, icon = 135843, label = function() return "Frost, Ice or Mage Armor" end },
  PRIEST = { names = { "Inner Fire" }, icon = 135926, minLevel = 12, label = function() return "Inner Fire" end },
}
-- `spells`: knowing any one means you can have a pet.
local PET = {
  WARLOCK = { spells = { 688, 697, 712, 713, 691 }, icon = 136218, text = "No demon out: summon one" },
  HUNTER = { spells = { 883 }, icon = 132161, text = "No pet out: Call Pet or Revive Pet" },
}
-- What Demonic Sacrifice leaves on you: that Warlock has no demon on purpose.
local SACRIFICE_BUFFS = { ["Burning Shadow"] = true, ["Fel Stamina"] = true, ["Touch of Fire"] = true, ["Fel Energy"] = true }
local SOULSTONE_ITEMS = { 16896, 16895, 16893, 16892, 5232 } -- Major first: the best stone in your bags wins
local SOULSTONE_BUFFS = { [20707] = true, [20762] = true, [20763] = true, [20764] = true, [20765] = true }
local SOULSTONE_BUFF = "Soulstone Resurrection"
local SOULSTONE_ICON = 136210
local CREATE_SOULSTONE = { 693, 20752, 20755, 20756, 20757 }
local FOOD_BUFFS = { ["Well Fed"] = true, ["Increased Healing Power"] = true, ["Increased Spell Damage"] = true, ["Increased Stamina"] = true }
local EATING = { ["Food"] = true, ["Drink"] = true }
-- Every Healthstone rank, and the Improved Healthstone talent's versions of each (same names, own ids).
local HEALTHSTONE_ITEMS = { 5512, 19004, 19005, 5511, 19006, 19007, 5509, 19008, 19009, 5510, 19010, 19011, 9421, 19012, 19013 }
local HEALTHSTONE_ICON = 135230
local HEALTHSTONE_LEVEL = 10
local CREATE_HEALTHSTONE = { 6201, 6202, 5699, 11729, 11730, 11731, 20018, 23517, 23518, 23519, 23520, 23521, 23522, 23813, 23814, 23815, 23816, 23817, 23818, 23819, 23820, 23821, 28023 }
-- Firestone and Spellstone enchant the main-hand weapon (Forever); they are not off-hand items. Their item ids
-- aren't in the client export, so a stone in your bags is found by name ("Lesser Firestone", "Major Spellstone").
local CREATE_FIRESTONE = { 6366, 17951, 17952, 17953 }
local CREATE_SPELLSTONE = { 2362, 17727, 17728 }
local FIRESTONE_ICON = 134085
local SPELLSTONE_ICON = 134131
-- `spells`: every id the client has under the buff's names, so knowing any rank counts as being able to cast it.
-- `casterOnly`: a talent nobody else can see you have, so only the caster is reminded.
-- `noExpiring`: a 5-minute buff would always read as "running out", so only a missing one is shown.
local GROUP_BUFFS = {
  { label = "Fortitude", class = "PRIEST", names = { "Power Word: Fortitude", "Prayer of Fortitude" }, icon = 135987,
    spells = { 1243, 1244, 1245, 2791, 10937, 10938, 10939, 10940, 13864, 23947, 23948, 21562, 21564, 450086 } },
  { label = "Arcane Intellect", class = "MAGE", names = { "Arcane Intellect", "Arcane Brilliance" }, icon = 135932, manaOnly = true,
    spells = { 1459, 1460, 1461, 10156, 10157, 13326, 16876, 364161, 23028 } },
  { label = "Mark of the Wild", class = "DRUID", names = { "Mark of the Wild", "Gift of the Wild" }, icon = 136078,
    spells = { 1126, 5232, 5234, 5286, 5287, 6756, 8907, 8908, 9884, 9885, 16878, 24752, 364163, 1291335, 21849, 21850 } },
  -- Forever's client has no Blessing of Salvation (only a test copy), so it isn't listed.
  { label = "Blessing", class = "PALADIN", icon = 135906, noExpiring = true,
    names = { "Blessing of Might", "Blessing of Wisdom", "Blessing of Kings", "Blessing of Light",
      "Greater Blessing of Might", "Greater Blessing of Wisdom", "Greater Blessing of Kings" },
    spells = { 19740, 19834, 19835, 19836, 19837, 19838, 25291, 19742, 19850, 19852, 19853, 19854, 25290, 20217, 26650,
      25782, 25916, 25894, 25918, 25898 } },
  { label = "Divine Spirit", class = "PRIEST", names = { "Divine Spirit", "Prayer of Spirit" }, icon = 135898, manaOnly = true, casterOnly = true,
    spells = { 14752, 14818, 14819, 16875, 27841, 27681 } },
}
local CLASS_LABEL = { PRIEST = "Priest", MAGE = "Mage", DRUID = "Druid", PALADIN = "Paladin" }
-- By class, not current power: a Druid in Bear or Cat form still wants Arcane Intellect.
local NO_MANA = { WARRIOR = true, ROGUE = true }

local function say(message)
  DEFAULT_CHAT_FRAME:AddMessage(PREFIX .. message)
end

-- The game loads saved variables after the addon file runs, so read them late.
local function settings()
  MGABuffsSettings = MGABuffsSettings or {}
  for key, value in pairs(DEFAULTS) do
    if MGABuffsSettings[key] == nil then MGABuffsSettings[key] = value end
  end
  return MGABuffsSettings
end

local function set(list)
  local s = {}
  for _, v in ipairs(list) do s[v] = true end
  return s
end

for _, armor in pairs(ARMOR) do armor.nameSet = set(armor.names) end
for _, buff in ipairs(GROUP_BUFFS) do buff.nameSet = set(buff.names) end
local TOGGLE_SET = set(CHECKS)
TOGGLE_SET.mycosis, TOGGLE_SET.demonalert, TOGGLE_SET.stonecombat = true, true, true

-- A unit that just joined may not have its name loaded yet.
local function nameOf(unit)
  return UnitName(unit) or "someone"
end

-- The client hides ("secret") aura data from addons in some places and refuses the read outright.
-- True while your own buffs are hidden, so the chat note is said once each time hiding starts.
local hidden = false

local function isSecret(value)
  return issecretvalue ~= nil and issecretvalue(value) == true
end

-- Calls a client function the way combat needs it: nil when it throws or hands back a hidden
-- value, so the caller stays silent instead of guessing. Returns the first three results.
local function open(fn, ...)
  local ok, a, b, c = pcall(fn, ...)
  if not ok or isSecret(a) or isSecret(b) or isSecret(c) then return nil end
  return a, b, c
end

-- Each helpful aura on a unit as { name, icon, expires, mine, spellId }. Forever runs the modern
-- aura API; older clients only have UnitBuff. `expires` is 0 for a buff without a timer.
-- nil when the client hides that unit's auras: a missing buff can't be told from a hidden one.
local function buffs(unit)
  local list = {}
  for i = 1, 40 do
    local name, icon, expires, source, spellId
    if C_UnitAuras and C_UnitAuras.GetAuraDataByIndex then
      local ok, aura = pcall(C_UnitAuras.GetAuraDataByIndex, unit, i, "HELPFUL")
      if not ok then return nil end
      if aura and (isSecret(aura.name) or isSecret(aura.spellId) or isSecret(aura.expirationTime) or isSecret(aura.sourceUnit)) then return nil end
      if not aura then break end
      name, icon, expires, source, spellId = aura.name, aura.icon, aura.expirationTime, aura.sourceUnit, aura.spellId
    elseif UnitBuff then
      local _
      name, icon, _, _, _, expires, source, _, _, spellId = UnitBuff(unit, i)
      if not name then break end
    else
      break
    end
    local mine = source ~= nil and UnitIsUnit(source, "player")
    table.insert(list, { name = name, icon = icon, expires = expires or 0, mine = mine, spellId = spellId })
  end
  return list
end

local function find(list, names)
  for _, aura in ipairs(list) do
    if names[aura.name] then return aura end
  end
end

local function minutesLeft(aura, now)
  return math.ceil((aura.expires - now) / 60)
end

local function expiring(aura, now)
  return aura.expires > 0 and aura.expires - now <= settings().minutes * 60
end

local function leftText(aura, now)
  local m = minutesLeft(aura, now)
  return m <= 1 and "under a minute left" or (m .. " min left")
end

-- Everyone in your group, you included, as unit ids.
local function groupUnits()
  local units = {}
  if IsInRaid and IsInRaid() then
    for i = 1, GetNumGroupMembers() do table.insert(units, "raid" .. i) end
    return units
  end
  table.insert(units, "player")
  if IsInGroup and IsInGroup() then
    local count = GetNumSubgroupMembers and GetNumSubgroupMembers() or (GetNumGroupMembers() - 1)
    for i = 1, count do table.insert(units, "party" .. i) end
  end
  return units
end

local function classOf(unit)
  local _, class = UnitClass(unit)
  return class
end

local function present(unit)
  return UnitExists(unit) and (not UnitIsConnected or UnitIsConnected(unit)) and not UnitIsDeadOrGhost(unit)
end

-- Every item id in your bags, in one pass. Forever has C_Container; older clients have the globals.
local function bagItems()
  local slotsIn = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  local idAt = (C_Container and C_Container.GetContainerItemID) or GetContainerItemID
  local found = {}
  if not slotsIn or not idAt then return found end
  for bag = 0, NUM_BAG_SLOTS or 4 do
    for slot = 1, slotsIn(bag) or 0 do
      local id = idAt(bag, slot)
      if id then found[id] = true end
    end
  end
  return found
end

-- Clients without a spell check count as knowing it, so the reminder errs on showing.
local function knowsAny(ids)
  local known = IsPlayerSpell or IsSpellKnown
  if not known then return true end
  for _, id in ipairs(ids) do
    if known(id) then return true end
  end
  return false
end

-- Each Firestone or Spellstone in your bags as { name, icon }, by the name inside the item link.
local function bagStones()
  local slotsIn = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  local linkAt = (C_Container and C_Container.GetContainerItemLink) or GetContainerItemLink
  local found = {}
  if not slotsIn or not linkAt then return found end
  for bag = 0, NUM_BAG_SLOTS or 4 do
    for slot = 1, slotsIn(bag) or 0 do
      local name = (linkAt(bag, slot) or ""):match("%[(.-)%]")
      if name and name:match("Firestone$") then
        table.insert(found, { name = name, icon = FIRESTONE_ICON })
      elseif name and name:match("Spellstone$") then
        table.insert(found, { name = name, icon = SPELLSTONE_ICON })
      end
    end
  end
  return found
end

local function hasAny(inBags, itemIds)
  for _, id in ipairs(itemIds) do
    if inBags[id] then return true end
  end
  return false
end

-- Party and raid members answer UnitInRange; a client without it counts everyone as near.
local function near(unit)
  if not UnitInRange then return true end
  local inRange, checked = UnitInRange(unit)
  return inRange or not checked
end

-- Seconds left on an item's cooldown and the cooldown's length; nil when the client won't say.
local function readCooldown(itemId, now)
  local get = (C_Container and C_Container.GetItemCooldown) or (C_Item and C_Item.GetItemCooldown) or GetItemCooldown
  if not get then return 0, 0 end
  local start, duration = open(get, itemId)
  if not start then return nil end
  if start == 0 or not duration then return 0, 0 end
  return math.max(0, start + duration - now), duration
end

-- nil when the client can't say whether you can use the item right now.
local function itemUsable(itemId)
  local get = IsUsableItem or (C_Item and C_Item.IsUsableItem)
  if not get then return true end
  return (open(get, itemId))
end

local petQuietUntil = 0

local function petWarning(myBuffs, now)
  local class = classOf("player")
  local pet = PET[class]
  if not pet or not knowsAny(pet.spells) then return nil end
  if (IsMounted and IsMounted()) or (UnitOnTaxi and UnitOnTaxi("player")) then
    petQuietUntil = now + PET_RETURN_SECONDS
    return nil
  end
  if UnitExists("pet") then
    if not UnitIsDeadOrGhost("pet") then return nil end
    return { key = "pet-dead", icon = pet.icon, text = "Your pet is dead", urgent = true }
  end
  if now < petQuietUntil then return nil end
  -- Hidden buffs might include the sacrifice, so a Warlock is only reminded when they can be read.
  if class == "WARLOCK" and (not myBuffs or find(myBuffs, SACRIFICE_BUFFS)) then return nil end
  return { key = "pet-none", icon = pet.icon, text = pet.text, urgent = true }
end

local function armorWarning(myBuffs, now)
  local armor = ARMOR[classOf("player")]
  local level = UnitLevel("player")
  if not armor or level < (armor.minLevel or 1) then return nil end
  local aura = find(myBuffs, armor.nameSet)
  local label = armor.label(level)
  if not aura then return { key = "armor", icon = armor.icon, text = "No " .. label, urgent = true } end
  if expiring(aura, now) then
    return { key = "armor-expiring", icon = aura.icon or armor.icon, text = aura.name .. ": " .. leftText(aura, now) }
  end
end

local function soulstoneWarning(units, now)
  if classOf("player") ~= "WARLOCK" or UnitLevel("player") < SOULSTONE_LEVEL then return nil end
  for _, unit in ipairs(units) do
    local list = buffs(unit)
    -- Hidden buffs might be holding your stone: say nothing rather than "put it on someone".
    if not list then return nil end
    for _, aura in ipairs(list) do
      if aura.mine and (SOULSTONE_BUFFS[aura.spellId] or aura.name == SOULSTONE_BUFF) then
        -- Some clients don't give other players' buff timers; fall back to when you cast it.
        local cast = settings().lastSoulstoneCast
        if aura.expires == 0 and cast then aura.expires = cast + SOULSTONE_SECONDS end
        if expiring(aura, now) then
          return { key = "soulstone-expiring", icon = aura.icon or SOULSTONE_ICON, text = "Soulstone on " .. nameOf(unit) .. ": " .. leftText(aura, now) }
        end
        return nil
      end
    end
  end
  local inBags = bagItems()
  for _, itemId in ipairs(SOULSTONE_ITEMS) do
    if inBags[itemId] then
      local left = readCooldown(itemId, now)
      if left == nil or left > 0 then return nil end
      local onWho = #units > 1 and "someone" or "yourself"
      return { key = "soulstone-ready", icon = SOULSTONE_ICON, text = "Soulstone ready: put it on " .. onWho, urgent = true }
    end
  end
  if not knowsAny(CREATE_SOULSTONE) then return nil end
  return { key = "soulstone-none", icon = SOULSTONE_ICON, text = "No Soulstone in your bags: Create Soulstone", urgent = true }
end

local function healthstoneWarning(units, inBags)
  if hasAny(inBags, HEALTHSTONE_ITEMS) then return nil end
  if classOf("player") == "WARLOCK" then
    if not knowsAny(CREATE_HEALTHSTONE) then return nil end
    return { key = "healthstone-none", icon = HEALTHSTONE_ICON, text = "No Healthstone in your bags: Create Healthstone", urgent = true }
  end
  for _, unit in ipairs(units) do
    if classOf(unit) == "WARLOCK" and present(unit) and UnitLevel(unit) >= HEALTHSTONE_LEVEL then
      return { key = "healthstone-ask", icon = HEALTHSTONE_ICON, text = "No Healthstone: ask " .. nameOf(unit) .. " (Warlock)" }
    end
  end
end

-- Seconds left on the main-hand temporary enchant; false when there is none, nil when the client can't say.
-- An oil takes the same slot, so any enchant counts: we can't tell which one it is.
local function weaponEnchantLeft()
  if not GetWeaponEnchantInfo then return nil end
  local has, ms = GetWeaponEnchantInfo()
  if not has then return false end
  return (ms or 0) / 1000
end

local function stoneWarning()
  if classOf("player") ~= "WARLOCK" then return nil end
  local fire, shadow = knowsAny(CREATE_FIRESTONE), knowsAny(CREATE_SPELLSTONE)
  if not fire and not shadow then return nil end
  local left = weaponEnchantLeft()
  if left == nil then return nil end
  local icon = fire and FIRESTONE_ICON or SPELLSTONE_ICON
  if left then
    if left > settings().minutes * 60 then return nil end
    local m = math.ceil(left / 60)
    return { key = "stone-expiring", icon = icon, text = "Weapon enchant: " .. (m <= 1 and "under a minute left" or (m .. " min left")) }
  end
  local stones = bagStones()
  if stones[1] then
    return { key = "stone-use", icon = stones[1].icon, text = "Use your " .. stones[1].name .. " on your weapon", urgent = true }
  end
  local which = (fire and shadow) and "a Firestone or Spellstone" or (fire and "a Firestone" or "a Spellstone")
  return { key = "stone-none", icon = icon, text = "No weapon stone: make " .. which, urgent = true }
end

local function foodWarning(myBuffs, now)
  if find(myBuffs, EATING) then return nil end
  local aura = find(myBuffs, FOOD_BUFFS)
  if not aura then return { key = "food", icon = FOOD_ICON, text = "Not Well Fed: eat buff food" } end
  if expiring(aura, now) then
    return { key = "food-expiring", icon = aura.icon or FOOD_ICON, text = aura.name .. ": " .. leftText(aura, now) }
  end
end

local function groupWarnings(units, myBuffs, now)
  local warnings = {}
  local usesMana = not NO_MANA[classOf("player")]
  for _, buff in ipairs(GROUP_BUFFS) do
    if (usesMana or not buff.manaOnly) and not buff.casterOnly then
      local caster
      for _, unit in ipairs(units) do
        if classOf(unit) == buff.class and present(unit) then
          -- You first: if you can cast it yourself, that's the answer.
          if UnitIsUnit(unit, "player") then caster = unit; break end
          caster = caster or unit
        end
      end
      if caster then
        local who = UnitIsUnit(caster, "player") and "cast it" or ("ask " .. nameOf(caster) .. " (" .. CLASS_LABEL[buff.class] .. ")")
        local aura = find(myBuffs, buff.nameSet)
        if not aura then
          table.insert(warnings, { key = "group-" .. buff.class, icon = buff.icon, text = "No " .. buff.label .. ": " .. who })
        elseif expiring(aura, now) and not buff.noExpiring then
          table.insert(warnings, { key = "group-" .. buff.class .. "-expiring", icon = aura.icon or buff.icon, text = buff.label .. ": " .. leftText(aura, now) .. ", " .. who })
        end
      end
    end
  end
  return warnings
end

-- "Bob, Ann, Lee and 2 more"
local function nameList(names)
  local shown = {}
  for i = 1, math.min(#names, PARTY_NAMES_SHOWN) do shown[i] = names[i] end
  local text = table.concat(shown, ", ")
  if #names > PARTY_NAMES_SHOWN then text = text .. " and " .. (#names - PARTY_NAMES_SHOWN) .. " more" end
  return text
end

local function missingText(label, missing, far)
  if #missing == 0 then return label .. " missing on " .. far .. " out of range" end
  local text = label .. " missing on " .. nameList(missing)
  if far > 0 then text = text .. " (+" .. far .. " out of range)" end
  return text
end

-- The buffs you can cast, and who else in the group is missing each one.
local function partyWarnings(units)
  local warnings = {}
  local myClass = classOf("player")
  local auras = {} -- one aura read per unit per tick, however many buffs you cast
  local function aurasOf(unit)
    -- false marks a hidden unit, so it is read once a tick like the rest.
    if auras[unit] == nil then auras[unit] = buffs(unit) or false end
    return auras[unit]
  end
  for _, buff in ipairs(GROUP_BUFFS) do
    if buff.class == myClass and knowsAny(buff.spells) then
      local missing, far = {}, 0
      for _, unit in ipairs(units) do
        local wants = not buff.manaOnly or not NO_MANA[classOf(unit)]
        local list = wants and not UnitIsUnit(unit, "player") and present(unit) and aurasOf(unit)
        if list and not find(list, buff.nameSet) then
          if near(unit) then table.insert(missing, nameOf(unit)) else far = far + 1 end
        end
      end
      if #missing > 0 or far > 0 then
        table.insert(warnings, { key = "party-" .. buff.label, icon = buff.icon, text = missingText(buff.label, missing, far) })
      end
    end
  end
  return warnings
end

local function durabilityWarning()
  if not GetInventoryItemDurability then return nil end
  local broken = {}
  for _, slot in ipairs(DURABILITY_SLOTS) do
    local current, maximum = GetInventoryItemDurability(slot[1])
    if current == 0 and maximum and maximum > 0 then table.insert(broken, slot[2]) end
  end
  if #broken == 0 then return nil end
  -- A key per slot: another piece breaking flashes again, repairing one of several doesn't.
  local keys = {}
  for i, name in ipairs(broken) do keys[i] = "durability-" .. name end
  return { keys = keys, icon = BROKEN_ICON, text = "Broken, repair: " .. table.concat(broken, ", "), urgent = true }
end

-- Everything missing right now, most important first; nil when buffs can't matter (combat, dead).
local function currentWarnings()
  if UnitAffectingCombat("player") or UnitIsDeadOrGhost("player") then return nil end
  local s = settings()
  local now = GetTime()
  local myBuffs = buffs("player")
  hidden = myBuffs == nil
  local units = groupUnits()
  local warnings = {}
  local function add(w) if w then table.insert(warnings, w) end end
  if s.durability then add(durabilityWarning()) end
  if s.pet then add(petWarning(myBuffs, now)) end
  if myBuffs and s.armor then add(armorWarning(myBuffs, now)) end
  if s.soulstone then add(soulstoneWarning(units, now)) end
  if s.healthstone then add(healthstoneWarning(units, bagItems())) end
  if s.stone then add(stoneWarning()) end
  if myBuffs and s.food then add(foodWarning(myBuffs, now)) end
  if myBuffs and s.group then
    for _, w in ipairs(groupWarnings(units, myBuffs, now)) do add(w) end
  end
  if s.party and #units > 1 then
    for _, w in ipairs(partyWarnings(units)) do add(w) end
  end
  return warnings
end

-- The list ------------------------------------------------------------------

local frame = CreateFrame("Frame", "MGABuffsFrame", UIParent)
frame:SetSize(320, ROW_HEIGHT)
frame:SetClampedToScreen(true)
frame:SetMovable(true)
frame:RegisterForDrag("LeftButton")
frame:SetScript("OnDragStart", function(self) self:StartMoving() end)
frame:SetScript("OnDragStop", function(self)
  self:StopMovingOrSizing()
  local point, _, relativePoint, x, y = self:GetPoint()
  settings().point = { point, relativePoint, x, y }
end)
frame:Hide()

local rows = {}
for i = 1, MAX_ROWS do
  local icon = frame:CreateTexture(nil, "ARTWORK")
  icon:SetSize(ICON_SIZE, ICON_SIZE)
  icon:SetPoint("TOPLEFT", frame, "TOPLEFT", 0, -(i - 1) * ROW_HEIGHT)
  local text = frame:CreateFontString(nil, "OVERLAY", "GameFontNormal")
  text:SetPoint("LEFT", icon, "RIGHT", 6, 0)
  text:SetJustifyH("LEFT")
  rows[i] = { icon = icon, text = text }
end

local function place()
  local p = settings().point or DEFAULT_POINT
  frame:ClearAllPoints()
  frame:SetPoint(p[1], UIParent, p[2], p[3], p[4])
end

local shownSignature = nil
local alerted = {}
-- The first check after login or /reload only notes what's missing: the list shows it,
-- without a flash and a sound every time you log in.
local seeded = false

local function render(warnings)
  local unlocked = not settings().locked
  local list = warnings
  if unlocked and #list == 0 then
    list = { { icon = SOULSTONE_ICON, text = "MGA Buffs: drag me, then lock it from the MGA menu" } }
  end
  local parts = {}
  for _, w in ipairs(list) do table.insert(parts, w.text) end
  local signature = table.concat(parts, "|") .. (unlocked and "|unlocked" or "")
  if signature == shownSignature then return end
  shownSignature = signature
  for i, row in ipairs(rows) do
    local w = list[i]
    if w then
      local color = w.urgent and URGENT or WARN
      row.icon:SetTexture(w.icon)
      row.icon:Show()
      row.text:SetTextColor(color[1], color[2], color[3])
      row.text:SetText(w.text)
      row.text:Show()
    else
      row.icon:Hide()
      row.text:SetText("")
      row.text:Hide()
    end
  end
  frame:SetHeight(math.max(1, math.min(#list, MAX_ROWS)) * ROW_HEIGHT)
  frame:EnableMouse(unlocked)
  if #list > 0 then frame:Show() else frame:Hide() end
end

local flashWorks = true
local function flash(text, strong)
  if RaidNotice_AddMessage and RaidWarningFrame then
    RaidNotice_AddMessage(RaidWarningFrame, text, ChatTypeInfo and ChatTypeInfo["RAID_WARNING"] or { r = 1, g = 0.82, b = 0 })
  end
  local kit = SOUNDKIT or {}
  if PlaySound then PlaySound((strong and kit.ALARM_CLOCK_WARNING_3) or kit.RAID_WARNING or 8959) end
end

-- A mid-screen message with a sound, unless the sound setting is off or the flash broke earlier.
-- `strong` picks the louder alarm sound where the client has one.
local function shout(text, strong)
  if not flashWorks or not settings().sound then return end
  local ok, problem = pcall(flash, text, strong)
  if not ok then
    -- The list and banner still work; only the flash and sound stop, for this session.
    flashWorks = false
    say("can't flash reminders mid-screen: " .. tostring(problem) .. ". The list still shows them.")
  end
end

-- A warning that wasn't showing a moment ago flashes mid-screen once, with a sound.
local function alert(warnings)
  local now = {}
  for _, w in ipairs(warnings) do
    local new = false
    for _, key in ipairs(w.keys or { w.key }) do
      now[key] = true
      new = new or not alerted[key]
    end
    if seeded and new then shout(w.text) end
  end
  alerted = now
  seeded = true
end

-- Combat alerts ----------------------------------------------------------------
-- Their own banner, always shown while something is on: unlike the list it stays up in combat.
-- Every read here goes through open()/buffs(): a hidden or refused value means "don't know", and
-- not knowing says nothing.

-- Names and ids from the Forever client (spellbook export): Subjugate Demon ranks 1-3, "Lasts up to 5 min".
local SUBJUGATE_SPELLS = { 1098, 11725, 11726 }
local SUBJUGATE_SET = set(SUBJUGATE_SPELLS)
local SUBJUGATE_NAMES = set({ "Subjugate Demon", "Enslave Demon" })
local DEMON_SECONDS = 5 * 60
-- Summon Imp, Voidwalker, Succubus, Felhunter: a new pet replaces a subjugated one on purpose.
local SUMMON_SET = set({ 688, 697, 712, 691 })
local HEALER_CLASSES = set({ "PRIEST", "PALADIN", "DRUID", "SHAMAN" })

local demon = nil       -- the subjugated demon being timed, or nil
local demonEnded = nil  -- { text, untilTime }: the "broke free" line, shown a while
local stoneReady = false
local stoneFired = {}
local stoneBanner = nil -- { text, color } while a Soulstone alert is up

-- The seconds-left marks that get a flash: the lead, half of it, and 5, largest first.
local function thresholds(lead)
  local list, seen = {}, {}
  for _, t in ipairs({ lead, math.ceil(lead / 2), FINAL_WARNING_SECONDS }) do
    if t <= lead and not seen[t] then
      seen[t] = true
      table.insert(list, t)
    end
  end
  return list
end

-- The smallest mark `remaining` has just passed, once each; nil when there's nothing new.
local function crossed(fired, remaining, lead)
  local hit
  for _, t in ipairs(thresholds(lead)) do
    if remaining <= t and not fired[t] then
      fired[t] = true
      hit = t
    end
  end
  return hit
end

local function clock(seconds)
  local total = math.max(0, math.ceil(seconds))
  return string.format("%d:%02d", math.floor(total / 60), total % 60)
end

local function demonApplies()
  local s = settings()
  return s.demonalert and classOf("player") == "WARLOCK" and knowsAny(SUBJUGATE_SPELLS)
end

-- The Subjugate aura on your pet, if the client lets addons read it in combat.
local function demonAura()
  local list = buffs("pet")
  if not list then return nil end
  for _, aura in ipairs(list) do
    if SUBJUGATE_SET[aura.spellId] or SUBJUGATE_NAMES[aura.name] then return aura end
  end
end

local function startDemon(now)
  demon = { castAt = now, expires = now + DEMON_SECONDS, seen = false, fired = {} }
  demonEnded = nil
end

-- text nil: the demon left without anything to warn about.
local function endDemon(now, text)
  demon = nil
  if not text then return end
  demonEnded = { text = text, untilTime = now + BROKE_FREE_SHOWN_SECONDS }
  shout(text, true)
end

local function demonTick(now)
  if demonEnded and now >= demonEnded.untilTime then demonEnded = nil end
  if not demonApplies() or UnitIsDeadOrGhost("player") then
    demon, demonEnded = nil, nil
    return
  end
  local pet = UnitExists("pet")
  local petDead = pet and UnitIsDeadOrGhost("pet")
  if not demon then
    -- After a /reload there is no cast to see: pick the timer up from the aura when it can be read.
    local aura = pet and not petDead and demonAura()
    if aura and aura.expires > 0 then
      demon = { castAt = now, expires = aura.expires, seen = true, fired = {} }
    end
    return
  end
  if pet then
    demon.seen, demon.absentSince = true, nil
    local aura = demonAura()
    if aura and aura.expires > 0 then demon.expires = aura.expires end
  else
    demon.absentSince = demon.absentSince or now
  end
  if petDead then return endDemon(now, "Your subjugated demon died!") end
  if not pet and not (demon.loadingUntil and now < demon.loadingUntil) then
    if not demon.seen then
      if now - demon.castAt >= DEMON_NEVER_ARRIVED_SECONDS then return endDemon(now, nil) end
    elseif now - demon.absentSince >= DEMON_GONE_SECONDS then
      return endDemon(now, "Demon broke free!")
    end
  end
  local remaining = demon.expires - now
  if pet and remaining < -DEMON_OVERRUN_SECONDS then
    demon = nil
    return
  end
  local hit = crossed(demon.fired, remaining, settings().demonlead)
  if hit and remaining > 0 then
    shout("Demon breaks free in " .. math.ceil(remaining) .. " seconds!", hit <= FINAL_WARNING_SECONDS)
  end
end

-- Someone a stone could go on right now: your friendly player target, else a living groupmate in
-- range (a healer class first), else yourself when you are alone. Nil when there is no one.
local function stoneTarget(units)
  local function fits(unit)
    return present(unit) and (not UnitIsPlayer or UnitIsPlayer(unit)) and (not UnitIsFriend or UnitIsFriend("player", unit)) and near(unit)
  end
  if UnitExists("target") and not UnitIsUnit("target", "player") and fits("target") then return "target" end
  local first
  for _, unit in ipairs(units) do
    if not UnitIsUnit(unit, "player") and fits(unit) then
      if HEALER_CLASSES[classOf(unit)] then return unit end
      first = first or unit
    end
  end
  if first then return first end
  if #units == 1 then return "player" end
end

local function stoneTargetText(unit)
  if unit == "player" then return "yourself" end
  local text = nameOf(unit)
  if unit == "target" then return text .. " (your target)" end
  local class = UnitClass(unit)
  return class and (text .. " (" .. class .. ")") or text
end

-- What the Soulstone is doing for you: { kind = "on", unit, expires } (yours on a living
-- groupmate), { kind = "ready", unit } (nothing on anyone and you can use a stone on `unit`),
-- { kind = "none" }, or nil when the client hides what's needed to tell.
local function stoneState(units, now)
  for _, unit in ipairs(units) do
    local list = buffs(unit)
    if not list then return nil end
    for _, aura in ipairs(list) do
      if aura.mine and (SOULSTONE_BUFFS[aura.spellId] or aura.name == SOULSTONE_BUFF) and present(unit) then
        local expires = aura.expires
        local cast = settings().lastSoulstoneCast
        if expires == 0 and cast then expires = cast + SOULSTONE_SECONDS end
        return { kind = "on", unit = unit, expires = expires }
      end
    end
  end
  local inBags = bagItems()
  for _, itemId in ipairs(SOULSTONE_ITEMS) do
    if inBags[itemId] then
      local left, duration = readCooldown(itemId, now)
      if left == nil then return nil end
      if left > 0 and duration > GLOBAL_COOLDOWN_SECONDS then return { kind = "none" } end
      local usable = itemUsable(itemId)
      if usable == nil then return nil end
      if not usable then return { kind = "none" } end
      local unit = stoneTarget(units)
      if not unit then return { kind = "none" } end
      return { kind = "ready", unit = unit }
    end
  end
  return { kind = "none" }
end

local function stoneTick(now)
  local s = settings()
  stoneBanner = nil
  if not s.stonecombat or not UnitAffectingCombat("player") or UnitIsDeadOrGhost("player")
      or classOf("player") ~= "WARLOCK" or UnitLevel("player") < SOULSTONE_LEVEL then
    stoneReady, stoneFired = false, {}
    return
  end
  local units = groupUnits()
  local state = stoneState(units, now)
  -- Unknown: keep what was said so far, so the alert doesn't repeat when the client shows it again.
  if not state then return end
  if state.kind == "ready" then
    stoneFired = {}
    local text = "Soulstone ready: " .. stoneTargetText(state.unit)
    if not stoneReady then
      stoneReady = true
      shout(text, true)
    end
    stoneBanner = { text = text, color = URGENT }
    return
  end
  stoneReady = false
  if state.kind ~= "on" or state.expires == 0 then
    stoneFired = {}
    return
  end
  local left = state.expires - now
  if left > s.stonelead then
    stoneFired = {}
    return
  end
  if left <= 0 then return end
  local hit = crossed(stoneFired, left, s.stonelead)
  local who = nameOf(state.unit)
  if hit then shout("Soulstone on " .. who .. " runs out in " .. clock(left) .. "!", hit <= FINAL_WARNING_SECONDS) end
  stoneBanner = { text = "Soulstone on " .. who .. ": " .. clock(left), color = left <= s.stonelead / 2 and URGENT or WARN }
end

-- Mycosis ----------------------------------------------------------------------
-- A disease the Ancient of Decay puts on two players in Hyjal Summit. The client files don't carry
-- the spell: the id is from its Wowhead tooltip, and the English name backs it up.
local MYCOSIS_SPELL = 1258971
local MYCOSIS_NAME = "Mycosis"
local MYCOSIS_SELF_TEXT = "MYCOSIS: move out of the group, then get dispelled!"
local HYJAL_SUMMIT_MAP = 2981
-- Cure Disease, Abolish Disease, Purify, Cleanse, the Shaman's Cure Disease and Disease Cleansing Totem.
local DISEASE_CURES = { PRIEST = { 528, 552 }, PALADIN = { 1152, 4987 }, SHAMAN = { 2870, 8170 } }

local mycosisOnMe = false
local mycosisOnOthers = {} -- unit name -> true, for those already shouted about
local mycosisLines = {}
local mycosisHiddenSaid = false

local function inHyjalSummit()
  if not GetInstanceInfo then return false end
  return select(8, GetInstanceInfo()) == HYJAL_SUMMIT_MAP
end

-- true or false, or nil when the client hides what's needed to tell. A hidden debuff doesn't stop
-- the search: Mycosis itself may still be readable.
local function hasMycosis(unit)
  if not C_UnitAuras then return false end
  if unit == "player" and C_UnitAuras.GetPlayerAuraBySpellID and open(C_UnitAuras.GetPlayerAuraBySpellID, MYCOSIS_SPELL) then
    return true
  end
  local unreadable = false
  for i = 1, 40 do
    local ok, aura = pcall(C_UnitAuras.GetAuraDataByIndex, unit, i, "HARMFUL")
    if not ok then return nil end
    if not aura then break end
    local idHidden, nameHidden = isSecret(aura.spellId), isSecret(aura.name)
    if not idHidden and aura.spellId == MYCOSIS_SPELL then return true end
    if not nameHidden and aura.name == MYCOSIS_NAME then return true end
    -- With the name hidden, a disease in Hyjal Summit is taken to be Mycosis.
    if nameHidden and not isSecret(aura.dispelName) and aura.dispelName == "Disease" and inHyjalSummit() then return true end
    unreadable = unreadable or idHidden or nameHidden
  end
  if unreadable then return nil end
  return false
end

local function shoutMycosis()
  shout(MYCOSIS_SELF_TEXT, true)
end

local function mycosisTick()
  mycosisLines = {}
  if not settings().mycosis or UnitIsDeadOrGhost("player") then
    mycosisOnMe, mycosisOnOthers = false, {}
    return
  end
  local mine = hasMycosis("player")
  if mine == nil then
    if not mycosisHiddenSaid and inHyjalSummit() then
      mycosisHiddenSaid = true
      say("the game is hiding debuffs, so the Mycosis alert can't see it. Watch your debuffs.")
    end
  else
    if mine and not mycosisOnMe then shoutMycosis() end
    mycosisOnMe = mine
    if mine then table.insert(mycosisLines, { text = MYCOSIS_SELF_TEXT, color = URGENT }) end
  end

  local cures = DISEASE_CURES[classOf("player")]
  if not cures or not knowsAny(cures) then return end
  local sick, names, someoneNew = {}, {}, false
  for _, unit in ipairs(groupUnits()) do
    if not UnitIsUnit(unit, "player") and present(unit) then
      local name = nameOf(unit)
      local has = hasMycosis(unit)
      if has then
        table.insert(names, name)
        sick[name] = true
        someoneNew = someoneNew or not mycosisOnOthers[name]
      elseif has == nil then
        sick[name] = mycosisOnOthers[name]
      end
    end
  end
  mycosisOnOthers = sick
  if #names == 0 then return end
  local text = "Mycosis on " .. nameList(names) .. ": cure once they're clear of the group"
  if someoneNew then shout(text, true) end
  table.insert(mycosisLines, { text = text, color = WARN })
end

local alertFrame = CreateFrame("Frame", "MGABuffsAlertFrame", UIParent)
alertFrame:SetSize(ALERT_WIDTH, ALERT_LINE_HEIGHT * ALERT_LINES)
alertFrame:SetClampedToScreen(true)
alertFrame:SetMovable(true)
alertFrame:RegisterForDrag("LeftButton")
alertFrame:SetScript("OnDragStart", function(self) self:StartMoving() end)
alertFrame:SetScript("OnDragStop", function(self)
  self:StopMovingOrSizing()
  local point, _, relativePoint, x, y = self:GetPoint()
  settings().alertPoint = { point, relativePoint, x, y }
end)
alertFrame:Hide()

local alertLines = {}
for i = 1, ALERT_LINES do
  local text = alertFrame:CreateFontString("MGABuffsAlert" .. i, "OVERLAY", "GameFontNormalHuge")
  text:SetFont(STANDARD_TEXT_FONT or "Fonts\\FRIZQT__.TTF", ALERT_FONT_SIZE, "OUTLINE")
  text:SetPoint("TOP", alertFrame, "TOP", 0, -(i - 1) * ALERT_LINE_HEIGHT)
  alertLines[i] = text
end

local function placeAlert()
  local p = settings().alertPoint or DEFAULT_ALERT_POINT
  alertFrame:ClearAllPoints()
  alertFrame:SetPoint(p[1], UIParent, p[2], p[3], p[4])
end

local function renderAlerts(now)
  local lines = {}
  for _, line in ipairs(mycosisLines) do table.insert(lines, line) end
  local lead = settings().demonlead
  if demonEnded then
    table.insert(lines, { text = demonEnded.text, color = URGENT })
  elseif demon and demon.expires - now <= lead and demon.expires - now > 0 then
    local remaining = demon.expires - now
    table.insert(lines, { text = "Subjugated demon: " .. clock(remaining), color = remaining <= lead / 2 and URGENT or WARN })
  end
  if stoneBanner then table.insert(lines, stoneBanner) end
  local unlocked = not settings().locked
  if unlocked and #lines == 0 then
    lines[1] = { text = "MGA Buffs combat alerts: drag me, then lock", color = WARN }
  end
  for i, row in ipairs(alertLines) do
    local line = lines[i]
    row:SetText(line and line.text or "")
    if line then row:SetTextColor(line.color[1], line.color[2], line.color[3]) end
  end
  alertFrame:EnableMouse(unlocked)
  if #lines > 0 then alertFrame:Show() else alertFrame:Hide() end
end

local function alertsUpdate()
  local now = GetTime()
  demonTick(now)
  stoneTick(now)
  mycosisTick()
  renderAlerts(now)
end

local function update()
  local warnings = currentWarnings()
  -- In combat or dead: hide, but remember what was already flashed so it doesn't flash again after.
  if not warnings then render({}) return end
  render(warnings)
  alert(warnings)
end

local failing = false
local wasHidden = false
local alertsFailing = false
local lastCheck = 0
local function checkAlerts()
  local alertsOk, alertsProblem = pcall(alertsUpdate)
  if not alertsOk and not alertsFailing then say("stopped checking combat alerts: " .. tostring(alertsProblem) .. ". Tell MyGamingAssistant.") end
  alertsFailing = not alertsOk
end

local function check()
  lastCheck = GetTime()
  -- Apart from the list: a failure in one doesn't stop the other, and each says so once.
  checkAlerts()
  local ok, problem = pcall(update)
  -- Said once each time the game starts hiding buffs, not every second.
  if hidden and not wasHidden then say("the game is hiding buffs here, so buff reminders pause until it shows them again.") end
  wasHidden = hidden
  if ok then failing = false return end
  -- A client API that behaves differently from what this addon expects: say so once, not every second.
  if not failing then say("stopped checking: " .. tostring(problem) .. ". Tell MyGamingAssistant.") end
  failing = true
  pcall(render, {})
end

-- Settings ------------------------------------------------------------------
-- The options panel and the slash command both change settings through these, so they agree.

local optionsSection = nil

local function applied()
  shownSignature = nil
  check()
  if optionsSection then optionsSection.refresh() end
end

local function setCheck(key, on)
  settings()[key] = on
  applied()
end

local function setMinutes(n)
  settings().minutes = math.max(1, math.min(30, math.floor(n)))
  applied()
end

local function setSound(on)
  settings().sound = on
  applied()
end

local function setLead(key, range, n)
  settings()[key] = math.max(range[1], math.min(range[2], math.floor(n)))
  applied()
end

local function setDemonLead(n) setLead("demonlead", DEMON_LEAD_RANGE, n) end
local function setStoneLead(n) setLead("stonelead", STONE_LEAD_RANGE, n) end

local function testMycosis()
  shoutMycosis()
  say(settings().sound and "that was the Mycosis alert." or "sound is off, so the Mycosis alert only shows its banner.")
end

local function setLocked(on)
  settings().locked = on
  applied()
end

local function resetPosition()
  settings().point = nil
  settings().alertPoint = nil
  place()
  placeAlert()
  applied()
end

local function onOff(value)
  return value and "on" or "off"
end

-- "on" and "off" say which; anything else flips the current setting.
local function wanted(arg, current)
  if arg == "on" then return true end
  if arg == "off" then return false end
  return not current
end

local function status()
  local s = settings()
  local parts = {}
  for _, key in ipairs(CHECKS) do table.insert(parts, key .. " " .. onOff(s[key])) end
  say(table.concat(parts, ", ") .. "; warns " .. s.minutes .. " min before a buff runs out; sound " .. onOff(s.sound) .. ".")
  local ok, warnings = pcall(currentWarnings)
  if not ok then
    say("couldn't check: " .. tostring(warnings) .. ". Tell MyGamingAssistant.")
  elseif not warnings then
    say("buffs are checked once you're out of combat and alive.")
  elseif #warnings == 0 then
    say("nothing missing right now.")
  else
    for _, w in ipairs(warnings) do say(w.text) end
  end
  say("in combat: Subjugate Demon countdown " .. onOff(s.demonalert) .. " (from " .. s.demonlead .. " s), Soulstone alerts "
    .. onOff(s.stonecombat) .. " (expiring from " .. s.stonelead .. " s), Mycosis alert " .. onOff(s.mycosis) .. ".")
end

-- Settings section (in the MGA settings window, built by MGAHub) ---------------------------

local OPTION_CHECKS = {
  { key = "durability", label = "Broken gear", hint = "Something you're wearing is at 0 durability" },
  { key = "pet", label = "Your pet", hint = "Warlocks and Hunters: no pet out, or a dead one" },
  { key = "armor", label = "Your armor", hint = "Demon Skin or Demon Armor, Frost, Ice or Mage Armor, Inner Fire" },
  { key = "soulstone", label = "Soulstone", hint = "Warlocks from level 18" },
  { key = "healthstone", label = "Healthstone", hint = "None in your bags: make one, or ask the Warlock in your group" },
  { key = "stone", label = "Weapon stone", hint = "Warlocks: no Firestone or Spellstone enchant on your weapon, or it is running out" },
  { key = "food", label = "Well Fed", hint = "Quiet while you eat" },
  { key = "group", label = "Group buffs on you", hint = "Fortitude, Arcane Intellect, Mark of the Wild, a Blessing, when that class is in your group" },
  { key = "party", label = "Buff your party", hint = "Who in your group is missing a buff you can cast" },
}

local OPTION_COMBAT = {
  { key = "mycosis", label = "Mycosis (Hyjal Summit)", hint = "Move out, then get dispelled. Priests, Paladins and Shamans also see who else has it" },
  { key = "demonalert", label = "Subjugate Demon countdown", hint = "Warlocks: a loud countdown while a demon you subjugated is about to break free, in combat too" },
  { key = "stonecombat", label = "Soulstone in combat", hint = "Warlocks: told the moment a ready stone could go on someone, and when yours is running out" },
}

local label, checkbox, button = MGAHub.UI.Label, MGAHub.UI.Check, MGAHub.UI.Button

-- A "-" and "+" around a value. Returns the "-" button and the value's text.
local function stepper(section, names, anchor, y, onMinus, onPlus)
  local minus = button(section, names.minus, "-", 28, onMinus)
  minus:SetPoint("TOPLEFT", anchor, "BOTTOMLEFT", 0, y)
  local text = section:CreateFontString(names.text, "ARTWORK", "GameFontHighlight")
  text:SetPoint("LEFT", minus, "RIGHT", 10, 0)
  local plus = button(section, names.plus, "+", 28, onPlus)
  plus:SetPoint("LEFT", text, "RIGHT", 10, 0)
  return minus, text
end

local function buildOptions(section, top)
  local intro = label(section, "Reminds you, out of combat, when a buff is missing or about to run out, or gear breaks.", "GameFontHighlightSmall", top, -6)
  local heading = label(section, "Remind me about", "GameFontNormal", intro, -16)

  local boxes = {}
  local anchor = heading
  for _, c in ipairs(OPTION_CHECKS) do
    local key = c.key
    boxes[key] = checkbox(section, "MGABuffsOptions_" .. key, c.label, c.hint, anchor, -6, function(on) setCheck(key, on) end)
    anchor = boxes[key]
  end

  local warnHeading = label(section, "Warn before a buff runs out", "GameFontNormal", anchor, -18)
  local minus, minutesText = stepper(section,
    { minus = "MGABuffsOptions_minus", text = "MGABuffsOptions_minutesText", plus = "MGABuffsOptions_plus" }, warnHeading, -8,
    function() setMinutes(settings().minutes - 1) end, function() setMinutes(settings().minutes + 1) end)

  local sound = checkbox(section, "MGABuffsOptions_sound", "Flash and sound for a new reminder and every combat alert", nil, minus, -14, setSound)
  local unlock = checkbox(section, "MGABuffsOptions_unlock", "Move the list and the combat banner (drag them, then untick to lock)", nil, sound, -6, function(on) setLocked(not on) end)

  local combatHeading = label(section, "In combat", "GameFontNormal", unlock, -18)
  local combatAnchor = combatHeading
  for _, c in ipairs(OPTION_COMBAT) do
    local key = c.key
    boxes[key] = checkbox(section, "MGABuffsOptions_" .. key, c.label, c.hint, combatAnchor, -6, function(on) setCheck(key, on) end)
    combatAnchor = boxes[key]
  end
  local demonHeading = label(section, "Subjugate Demon: warn this many seconds before it breaks free", "GameFontNormal", combatAnchor, -18)
  local demonMinus, demonText = stepper(section,
    { minus = "MGABuffsOptions_demonMinus", text = "MGABuffsOptions_demonLeadText", plus = "MGABuffsOptions_demonPlus" }, demonHeading, -8,
    function() setDemonLead(settings().demonlead - LEAD_STEP) end, function() setDemonLead(settings().demonlead + LEAD_STEP) end)
  local stoneHeading = label(section, "Soulstone: warn this many seconds before it runs out", "GameFontNormal", demonMinus, -18)
  local stoneMinus, stoneText = stepper(section,
    { minus = "MGABuffsOptions_stoneMinus", text = "MGABuffsOptions_stoneLeadText", plus = "MGABuffsOptions_stonePlus" }, stoneHeading, -8,
    function() setStoneLead(settings().stonelead - LEAD_STEP) end, function() setStoneLead(settings().stonelead + LEAD_STEP) end)

  local reset = button(section, "MGABuffsOptions_reset", "Reset list position", 160, resetPosition)
  reset:SetPoint("TOPLEFT", stoneMinus, "BOTTOMLEFT", 0, -14)
  local show = button(section, "MGABuffsOptions_status", "Show what's missing", 160, status)
  show:SetPoint("LEFT", reset, "RIGHT", 10, 0)

  function section.refresh()
    local s = settings()
    for key, box in pairs(boxes) do box:SetChecked(s[key]) end
    minutesText:SetText(s.minutes .. (s.minutes == 1 and " minute" or " minutes"))
    demonText:SetText(s.demonlead .. " seconds")
    stoneText:SetText(s.stonelead .. " seconds")
    sound:SetChecked(s.sound)
    unlock:SetChecked(not s.locked)
  end
  optionsSection = section
  section.refresh()
  return 890
end

-- The MGA button's menu: the actions, not the settings.
local function toggleLocked()
  if settings().locked then
    setLocked(false)
    say("drag the list where you want it, then pick Lock the buff list in the MGA menu.")
  else
    setLocked(true)
    say("list locked.")
  end
end

local function resetListPosition()
  resetPosition()
  say("list back in its starting place.")
end

MGAHub.Register({
  name = "Buffs",
  order = 30,
  menu = {
    { text = "What's missing now", func = status },
    { text = function() return settings().locked and "Move the buff list" or "Lock the buff list" end, func = toggleLocked },
    { text = "Reset the buff list position", func = resetListPosition },
  },
  settings = buildOptions,
})

-- Slash command: shortcuts for the settings ---------------------------------------

SLASH_MGABUFFS1 = "/mgabuffs"
SlashCmdList.MGABUFFS = function(message)
  local s = settings()
  local command, arg = (message or ""):lower():match("^%s*(%S*)%s*(.-)%s*$")
  if command == "" then
    MGAHub.OpenSettings()
  elseif command == "status" then
    status()
  elseif command == "mycosis" and arg == "test" then
    testMycosis()
  elseif TOGGLE_SET[command] then
    setCheck(command, wanted(arg, s[command]))
    say(command .. " reminders " .. onOff(s[command]) .. ".")
  elseif command == "demonlead" or command == "stonelead" then
    local range = command == "demonlead" and DEMON_LEAD_RANGE or STONE_LEAD_RANGE
    local n = tonumber(arg)
    if not n or n < range[1] or n > range[2] then
      say("give a number of seconds from " .. range[1] .. " to " .. range[2] .. ", like /mgabuffs " .. command .. " " .. range[1] .. ".")
    elseif command == "demonlead" then
      setDemonLead(n)
      say("warning " .. s.demonlead .. " s before a subjugated demon breaks free.")
    else
      setStoneLead(n)
      say("warning " .. s.stonelead .. " s before your Soulstone runs out.")
    end
  elseif command == "minutes" then
    local n = tonumber(arg)
    if not n or n < 1 or n > 30 then
      say("give a number of minutes from 1 to 30, like /mgabuffs minutes 5.")
    else
      setMinutes(n)
      say("warning " .. s.minutes .. " min before a buff runs out.")
    end
  elseif command == "sound" then
    setSound(wanted(arg, s.sound))
    say("sound and mid-screen flash " .. onOff(s.sound) .. ".")
  elseif command == "unlock" then
    setLocked(false)
    say("drag the list where you want it, then lock it from the MGA menu (or /mgabuffs lock).")
  elseif command == "lock" then
    setLocked(true)
    say("list locked.")
  elseif command == "reset" then
    resetPosition()
    say("list back in its starting place.")
  else
    say("/mgabuffs opens the options. Shortcuts: status | durability | pet | armor | soulstone | healthstone | stone | food | group | party | demonalert on|off | stonecombat on|off | demonlead S | stonelead S | mycosis on|off|test | minutes N | sound on|off | unlock | lock | reset")
  end
end

-- Events ----------------------------------------------------------------------

-- Its own frame: the list hides, and a hidden frame gets no OnUpdate.
local events = CreateFrame("Frame")
events:RegisterEvent("PLAYER_LOGIN")
events:RegisterEvent("PLAYER_REGEN_DISABLED")
events:RegisterEvent("UNIT_SPELLCAST_SUCCEEDED")
events:RegisterEvent("UNIT_INVENTORY_CHANGED")
events:RegisterEvent("BAG_UPDATE")
events:RegisterEvent("UNIT_PET")
events:RegisterEvent("UPDATE_INVENTORY_DURABILITY")
events:RegisterEvent("PLAYER_REGEN_ENABLED")
events:RegisterEvent("PLAYER_ENTERING_WORLD")
events:RegisterEvent("BAG_UPDATE_COOLDOWN")
events:RegisterEvent("UNIT_AURA")
local loggedIn = false
events:SetScript("OnEvent", function(_, event, unit, _, spellId)
  if event == "PLAYER_LOGIN" then
    loggedIn = true
    place()
    placeAlert()
    check()
    if C_Timer and C_Timer.NewTicker then
      C_Timer.NewTicker(TICK_SECONDS, check)
    else
      local waited = 0
      events:SetScript("OnUpdate", function(_, elapsed)
        waited = waited + elapsed
        if waited >= TICK_SECONDS then waited = 0; check() end
      end)
    end
  elseif (event == "BAG_UPDATE" or event == "UPDATE_INVENTORY_DURABILITY" or ((event == "UNIT_INVENTORY_CHANGED" or event == "UNIT_PET") and unit == "player")) and loggedIn then
    check()
  elseif event == "PLAYER_REGEN_DISABLED" then
    render({})
    if loggedIn then check() end
  elseif event == "PLAYER_REGEN_ENABLED" then
    if loggedIn then check() end
  elseif event == "PLAYER_ENTERING_WORLD" then
    -- A loading screen takes the pet for a moment; it isn't the demon breaking free.
    if demon then demon.loadingUntil = GetTime() + DEMON_LOADING_SECONDS end
  elseif event == "UNIT_AURA" then
    -- Your own debuffs at once; groupmates' wait for the ticker (a raid fires this constantly).
    if loggedIn and unit == "player" then checkAlerts() end
  elseif event == "BAG_UPDATE_COOLDOWN" then
    if loggedIn and GetTime() - lastCheck >= COOLDOWN_EVENT_THROTTLE then check() end
  elseif event == "UNIT_SPELLCAST_SUCCEEDED" and unit == "player" and not isSecret(spellId) then
    if SOULSTONE_BUFFS[spellId] then
      settings().lastSoulstoneCast = GetTime()
    elseif SUBJUGATE_SET[spellId] and demonApplies() then
      startDemon(GetTime())
      if loggedIn then check() end
    elseif SUMMON_SET[spellId] then
      demon = nil
      if loggedIn then check() end
    end
  end
end)
