-- Whether you have an item: on you, in your bags or in your bank. Away from the bank the game may not count
-- what's in it, so the bank is read while it's open and remembered per character, for the items TierZero.lua
-- and Bis.lua ask to have watched.

local M = MGADungeonQuests

local FIRST_WORN_SLOT, LAST_WORN_SLOT = 1, 19
M.WHERE = { equipped = "equipped", bags = "bags", bank = "bank" }

local watchers = {} -- functions that return the item ids to remember from the bank

local function saved()
  MGADungeonQuestsCharacter = MGADungeonQuestsCharacter or {}
  local character = MGADungeonQuestsCharacter
  -- Before 2.11.0 only Tier 0 pieces were remembered, under these names.
  if character.tierZeroBank then
    character.bank = character.bank or character.tierZeroBank
    character.bankSeen = character.bankSeen or character.tierZeroBankSeen
    character.tierZeroBank, character.tierZeroBankSeen = nil, nil
  end
  character.bank = character.bank or {}
  return character
end

local function itemCount(id, withBank)
  local count = (C_Item and C_Item.GetItemCount) or GetItemCount
  return count and count(id, withBank) or 0
end

local function worn(id)
  if not GetInventoryItemID then return false end
  for slot = FIRST_WORN_SLOT, LAST_WORN_SLOT do
    if GetInventoryItemID("player", slot) == id then return true end
  end
  return false
end

-- Where you have the item (a WHERE value), or nil when you don't.
function M.WhereIs(id)
  if worn(id) then return M.WHERE.equipped end
  local carried = itemCount(id)
  if carried > 0 then return M.WHERE.bags end
  if itemCount(id, true) > carried or saved().bank[id] then return M.WHERE.bank end
  return nil
end

-- Whether the bank has been read on this character.
function M.BankSeen()
  return saved().bankSeen == true
end

-- `ids` returns the item ids whose place in the bank is worth remembering.
function M.WatchBank(ids)
  watchers[#watchers + 1] = ids
end

local function rememberBank()
  local character = saved()
  for _, ids in ipairs(watchers) do
    for _, id in ipairs(ids()) do
      character.bank[id] = itemCount(id, true) > itemCount(id) or nil
    end
  end
  character.bankSeen = true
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
  rememberBank()
  queueRedraw()
end)
