-- Tier 0 (Dungeon Set 1) in the journal: which drops are set pieces, which of your class's you still need,
-- and where each drops. The sets are MGADungeonQuestsTierZeroData (Data.lua). Where a piece drops comes
-- from the journal's own boss loot, so a piece no boss lists is said to be one. A piece counts as yours
-- when it, or the Tier 0.5 piece for its slot, is on you, in your bags or in your bank.

local M = MGADungeonQuests

-- On the dark loot rows and boss buttons.
local LIGHT_NEED, LIGHT_HAVE = "|cff40ff40", "|cffa0a0a0"
-- On the parchment page.
local GOLD, SOFT, GREEN, GREY = "|cff7a4300", "|cff46331f", "|cff1d6b1d", "|cff5f4b36"
local FIRST_BAG_SLOT, LAST_WORN_SLOT = 1, 19
local WHERE = { equipped = "equipped", bags = "bags", bank = "bank" }

local function playerClass()
  local _, class = UnitClass("player")
  return class and class:lower() or nil
end

-- Your class's set, or nil when the data has none for it.
function M.TierZeroSet()
  return MGADungeonQuestsTierZeroData and MGADungeonQuestsTierZeroData[playerClass() or ""] or nil
end

local byId -- item id -> { class, piece }
local function pieceOf(id)
  if not byId then
    byId = {}
    for class, set in pairs(MGADungeonQuestsTierZeroData or {}) do
      for _, piece in ipairs(set.pieces) do byId[piece.id] = { class = class, piece = piece } end
    end
  end
  return byId[id]
end

local function saved()
  MGADungeonQuestsCharacter = MGADungeonQuestsCharacter or {}
  MGADungeonQuestsCharacter.tierZeroBank = MGADungeonQuestsCharacter.tierZeroBank or {}
  return MGADungeonQuestsCharacter
end

local function itemCount(id, withBank)
  local count = (C_Item and C_Item.GetItemCount) or GetItemCount
  return count and count(id, withBank) or 0
end

local function worn(id)
  if not GetInventoryItemID then return false end
  for slot = FIRST_BAG_SLOT, LAST_WORN_SLOT do
    if GetInventoryItemID("player", slot) == id then return true end
  end
  return false
end

local function whereIs(id)
  if worn(id) then return WHERE.equipped end
  local carried = itemCount(id)
  if carried > 0 then return WHERE.bags end
  -- Away from the bank the game may not count it, so what was there last time is remembered.
  if itemCount(id, true) > carried or (MGADungeonQuestsCharacter and MGADungeonQuestsCharacter.tierZeroBank or {})[id] then
    return WHERE.bank
  end
  return nil
end

-- Where you have this piece: its place, then whether it's the upgraded one; nil when you don't have it.
function M.TierZeroOwned(piece)
  local where = whereIs(piece.id)
  if where then return where, false end
  for _, id in ipairs(piece.upgrades or {}) do
    where = whereIs(id)
    if where then return where, true end
  end
  return nil
end

-- With the bank open: notes which set pieces and upgrades are in it.
function M.RememberTierZeroBank()
  local set = M.TierZeroSet()
  if not set then return end
  local character = saved()
  local function note(id)
    character.tierZeroBank[id] = itemCount(id, true) > itemCount(id) or nil
  end
  for _, piece in ipairs(set.pieces) do
    note(piece.id)
    for _, id in ipairs(piece.upgrades or {}) do note(id) end
  end
  character.tierZeroBankSeen = true
end

local function classText(class)
  local token = class:upper()
  local name = class:sub(1, 1):upper() .. class:sub(2)
  local colour = RAID_CLASS_COLORS and RAID_CLASS_COLORS[token]
  local text = "Tier 0 (" .. name .. ")"
  return colour and colour.colorStr and ("|c" .. colour.colorStr .. text .. "|r") or text
end

-- Whether this is a piece of your set that you've already upgraded, so there's no reason to show it.
function M.TierZeroReplaced(id)
  local found = pieceOf(id)
  if not found or found.class ~= playerClass() then return false end
  local _, upgraded = M.TierZeroOwned(found.piece)
  return upgraded == true
end

-- What a loot row says about a set piece, and whether it's one of yours; nil for any other item.
function M.TierZeroTag(id)
  local found = pieceOf(id)
  if not found then return nil end
  if found.class ~= playerClass() then return classText(found.class), false end
  local where, upgraded = M.TierZeroOwned(found.piece)
  if not where then return LIGHT_NEED .. "Your Tier 0: need|r", true end
  return LIGHT_HAVE .. "Your Tier 0: " .. (upgraded and "upgraded" or "have") .. "|r", true
end

-- The slots of your set this boss drops and you still need, as a line for its button; nil when none.
function M.TierZeroBossNeed(boss)
  local slots = {}
  for _, item in ipairs(boss.loot or {}) do
    local found = pieceOf(item.id)
    if found and found.class == playerClass() and not M.TierZeroOwned(found.piece) then
      slots[#slots + 1] = found.piece.slot
    end
  end
  if #slots == 0 then return nil end
  return LIGHT_NEED .. "Your Tier 0: " .. table.concat(slots, ", ") .. "|r"
end

local function chanceText(chance)
  return string.format(chance >= 10 and "%.0f%%" or "%.1f%%", chance)
end

-- Per dungeon in the journal's order: the lines for the needed pieces its bosses drop, and the ids placed.
local function sources(needed)
  local found, placed = {}, {}
  for _, dungeon in ipairs(MGADungeonQuestsData) do
    local lines, pieces = {}, {}
    for _, piece in ipairs(needed) do
      for _, boss in ipairs(dungeon.bosses or {}) do
        for _, item in ipairs(boss.loot or {}) do
          if item.id == piece.id then
            lines[#lines + 1] = piece.slot .. ": " .. piece.name .. " - " .. boss.name .. " " .. chanceText(item.chance)
            pieces[piece.id], placed[piece.id] = true, true
          end
        end
      end
    end
    local count = 0
    for _ in pairs(pieces) do count = count + 1 end
    if count > 0 then found[#found + 1] = { dungeon = dungeon, lines = lines, count = count, order = #found } end
  end
  -- The dungeon with the most pieces for you first.
  table.sort(found, function(a, b)
    if a.count ~= b.count then return a.count > b.count end
    return a.order < b.order
  end)
  return found, placed
end

-- The "Your Tier 0" page, shaped like a quest checklist: a title, blocks (top, body, pin) and a footer,
-- plus the dungeons that still hold a piece for you. nil when your class has no set.
function M.TierZeroPage()
  local set = M.TierZeroSet()
  if not set then return nil end
  local needed, have = {}, {}
  for _, piece in ipairs(set.pieces) do
    local where, upgraded = M.TierZeroOwned(piece)
    if where then
      local name = upgraded and (set.upgradeName .. " upgrade") or piece.name
      have[#have + 1] = piece.slot .. ": " .. name .. " (" .. where .. ")"
    else
      needed[#needed + 1] = piece
    end
  end

  local found, placed = sources(needed)
  local blocks, dungeons = {}, {}
  for _, here in ipairs(found) do
    local door = M.DoorTarget(here.dungeon)
    blocks[#blocks + 1] = {
      top = GOLD .. here.dungeon.name .. " - " .. here.count .. " to get|r",
      body = SOFT .. table.concat(here.lines, "\n") .. "|r",
      pin = door and M.CanPin(door) and door or nil,
    }
    dungeons[#dungeons + 1] = { dungeon = here.dungeon, count = here.count }
  end

  local loose, tradable = {}, true
  for _, piece in ipairs(needed) do
    if not placed[piece.id] then
      loose[#loose + 1] = piece.slot .. ": " .. piece.name .. (piece.bindOnEquip and " (Bind on Equip)" or "")
      tradable = tradable and piece.bindOnEquip
    end
  end
  if #loose > 0 then
    local advice = tradable and "In Classic these are random dungeon drops. They're Bind on Equip, so check the Auction House."
      or "No boss in this journal lists them."
    blocks[#blocks + 1] = {
      top = GOLD .. "Not in any boss's loot|r",
      body = SOFT .. table.concat(loose, "\n") .. "|r\n" .. GREY .. advice .. "|r",
    }
  end
  if #have > 0 then
    blocks[#blocks + 1] = { top = GREEN .. "You have|r", body = SOFT .. table.concat(have, "\n") .. "|r" }
  end

  local footer = "Sources and drop chances are Classic's; Forever may differ. A " .. set.upgradeName ..
    " piece counts for its slot."
  if not (MGADungeonQuestsCharacter and MGADungeonQuestsCharacter.tierZeroBankSeen) then
    footer = footer .. " Your bank hasn't been checked yet: open it once so pieces stored there count."
  end
  return {
    title = GOLD .. set.name .. " (Tier 0): you have " .. #have .. " of " .. #set.pieces .. "|r",
    blocks = blocks,
    footer = GREY .. footer .. "|r",
    dungeons = dungeons,
  }
end

local events = CreateFrame("Frame")
-- Registered one at a time: an event the client doesn't have is left out rather than erroring. Bank bags only
-- report through BAG_UPDATE_DELAYED, the bank's own slots through PLAYERBANKSLOTS_CHANGED.
for _, e in ipairs({ "BANKFRAME_OPENED", "BANKFRAME_CLOSED", "PLAYERBANKSLOTS_CHANGED", "BAG_UPDATE_DELAYED" }) do
  pcall(events.RegisterEvent, events, e)
end

-- Sorting the bank changes many slots at once: one redraw for the lot.
local redrawQueued = false
local function redraw()
  redrawQueued = false
  M.Redraw()
end

local function queueRedraw()
  if not (C_Timer and C_Timer.After) then return redraw() end
  if redrawQueued then return end
  redrawQueued = true
  C_Timer.After(0.2, redraw)
end

-- The bank is only counted for certain while it's open, so it's only read then.
local bankOpen = false
events:SetScript("OnEvent", function(_, event)
  if event == "BANKFRAME_OPENED" then bankOpen = true end
  if event == "BANKFRAME_CLOSED" then bankOpen = false end
  if not bankOpen then return end
  M.RememberTierZeroBank()
  queueRedraw()
end)
