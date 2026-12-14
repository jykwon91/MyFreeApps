-- Tier 0 (Dungeon Set 1) in the journal: which drops are set pieces, which of your class's you still need,
-- and where each drops. The sets are MGADungeonQuestsTierZeroData (Data.lua). Where a piece drops comes
-- from the journal's own boss loot, so a piece no boss lists is said to be one. A piece counts as yours
-- when it, or the Tier 0.5 piece for its slot, is on you, in your bags or in your bank (Owned.lua).

local M = MGADungeonQuests

-- On the dark loot rows and boss buttons.
local LIGHT_NEED, LIGHT_HAVE = "|cff40ff40", "|cffa0a0a0"
-- On the parchment page.
local GOLD, SOFT, GREEN, GREY = "|cff7a4300", "|cff46331f", "|cff1d6b1d", "|cff5f4b36"

-- Your class's set, or nil when the data has none for it.
function M.TierZeroSet()
  return MGADungeonQuestsTierZeroData and MGADungeonQuestsTierZeroData[M.PlayerClass() or ""] or nil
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

-- Where you have this piece: its place, then whether it's the upgraded one; nil when you don't have it.
function M.TierZeroOwned(piece)
  local where = M.WhereIs(piece.id)
  if where then return where, false end
  for _, id in ipairs(piece.upgrades or {}) do
    where = M.WhereIs(id)
    if where then return where, true end
  end
  return nil
end

-- Your set's pieces and their upgrades, remembered from the bank.
M.WatchBank(function()
  local ids = {}
  for _, piece in ipairs((M.TierZeroSet() or {}).pieces or {}) do
    ids[#ids + 1] = piece.id
    for _, id in ipairs(piece.upgrades or {}) do ids[#ids + 1] = id end
  end
  return ids
end)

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
  if not found or found.class ~= M.PlayerClass() then return false end
  local _, upgraded = M.TierZeroOwned(found.piece)
  return upgraded == true
end

-- What a loot row says about a set piece, and whether it's one of yours; nil for any other item.
function M.TierZeroTag(id)
  local found = pieceOf(id)
  if not found then return nil end
  if found.class ~= M.PlayerClass() then return classText(found.class), false end
  local where, upgraded = M.TierZeroOwned(found.piece)
  if not where then return LIGHT_NEED .. "Your Tier 0: need|r", true end
  return LIGHT_HAVE .. "Your Tier 0: " .. (upgraded and "upgraded" or "have") .. "|r", true
end

-- The slots of your set this boss drops and you still need.
function M.TierZeroBossNeed(boss)
  local slots = {}
  for _, item in ipairs(boss.loot or {}) do
    local found = pieceOf(item.id)
    if found and found.class == M.PlayerClass() and not M.TierZeroOwned(found.piece) then
      slots[#slots + 1] = found.piece.slot
    end
  end
  return slots
end

local function sourceLine(piece, droppedBy)
  return piece.slot .. ": " .. piece.name .. " - " .. droppedBy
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

  local found, placed = M.DungeonSources(needed, sourceLine)
  local blocks, dungeons = M.DungeonBlocks(found)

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
  if not M.BankSeen() then
    footer = footer .. " Your bank hasn't been checked yet: open it once so pieces stored there count."
  end
  return {
    title = GOLD .. set.name .. " (Tier 0): you have " .. #have .. " of " .. #set.pieces .. "|r",
    blocks = blocks,
    footer = GREY .. footer .. "|r",
    dungeons = dungeons,
  }
end
