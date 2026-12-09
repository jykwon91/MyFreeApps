-- Your own BiS lists in the journal: the lists you made on MyGamingAssistant's Best gear page (My lists), packed
-- into BisLists.lua (MGADungeonQuestsBisData) by the download, nothing chosen here. Only your class's lists count.
-- An item on one is tagged on boss loot (need, have, or replaced) and listed first; a boss's button names the
-- slots you still need; "Your BiS" lists every item by dungeon, and the ones no boss in the journal drops with
-- how to get them (the item pages' text, written by the download for each faction).

local M = MGADungeonQuests

-- On the dark loot rows.
local LIGHT_NEED, LIGHT_HAVE = "|cff40ff40", "|cffa0a0a0"
-- On the parchment page.
local GOLD, SOFT, GREEN, GREY = "|cff7a4300", "|cff46331f", "|cff1d6b1d", "|cff5f4b36"
local STATUS = { need = "need", have = "have", replaced = "replaced" }
local MAKE_ONE = "Make one on the site (Best gear, My lists), then download the addon again from the Dungeons page."

local function allLists()
  return MGADungeonQuestsBisData and MGADungeonQuestsBisData.lists or {}
end

-- Whether the download packed any list, for any class.
function M.HasBisLists()
  return #allLists() > 0
end

-- The packed lists for your class.
function M.BisLists()
  local mine, class = {}, M.PlayerClass()
  for _, list in ipairs(allLists()) do
    if list.class == class then mine[#mine + 1] = list end
  end
  return mine
end

-- What to say when the download has lists, none of them for your class.
function M.NoBisListText()
  local names = {}
  for _, list in ipairs(allLists()) do names[#names + 1] = list.name .. " (" .. list.className .. ")" end
  local class = UnitClass and UnitClass("player") or "class"
  return "this download has no BiS list for your " .. class .. ", only " .. table.concat(names, ", ") .. ". " .. MAKE_ONE
end

-- Every item on your lists once: { id, name, top = the latest-phase list it's on, item = its row there,
-- rows = { {list, item} } }, in list order, and by id. Built once: the lists and your class don't change.
local index
local function entries()
  if index then return index end
  index = { order = {}, byId = {} }
  for _, list in ipairs(M.BisLists()) do
    for _, item in ipairs(list.items) do
      local entry = index.byId[item.id]
      if not entry then
        entry = { id = item.id, name = item.name, top = list, item = item, rows = {} }
        index.byId[item.id] = entry
        index.order[#index.order + 1] = entry
      elseif list.rank > entry.top.rank then
        entry.top, entry.item = list, item
      end
      entry.rows[#entry.rows + 1] = { list = list, item = item }
    end
  end
  return index
end

M.WatchBank(function()
  local ids = {}
  for _, entry in ipairs(entries().order) do ids[#ids + 1] = entry.id end
  return ids
end)

-- Where you have an item, counting a Tier 0 piece you've upgraded (its loot is left out); nil when you don't.
local function whereIs(id)
  return M.WhereIs(id) or (M.TierZeroReplaced(id) and "upgraded") or nil
end

-- The later-phase list of the same spec that replaces a row: it puts items in the row's slot group (rings,
-- trinkets, weapons, or the slot itself) and you have every one of them. nil when none does.
local function replacedBy(row)
  for _, later in ipairs(M.BisLists()) do
    if later.spec == row.list.spec and later.rank > row.list.rank then
      local any, all = false, true
      for _, other in ipairs(later.items) do
        if other.group == row.item.group then
          any = true
          all = all and whereIs(other.id) ~= nil
        end
      end
      if any and all then return later end
    end
  end
  return nil
end

-- need, have (and where), or replaced (and by which list): replaced only when every row it's on is.
local function statusOf(entry)
  local where = whereIs(entry.id)
  if where then return STATUS.have, where end
  local by
  for _, row in ipairs(entry.rows) do
    by = replacedBy(row)
    if not by then return STATUS.need end
  end
  return STATUS.replaced, by
end

-- What a loot row says about an item on your lists, and that it's yours; nil for any other item.
function M.BisTag(id)
  local entry = entries().byId[id]
  if not entry then return nil end
  local status = statusOf(entry)
  return (status == STATUS.need and LIGHT_NEED or LIGHT_HAVE) .. "Your " .. entry.top.tag .. ": " .. status .. "|r", true
end

-- The slots on your lists this boss drops an item for that you still need.
function M.BisBossNeed(boss)
  local slots = {}
  for _, loot in ipairs(boss.loot or {}) do
    local entry = entries().byId[loot.id]
    if entry and statusOf(entry) == STATUS.need then
      for _, row in ipairs(entry.rows) do
        if not replacedBy(row) then slots[#slots + 1] = row.item.slot end
      end
    end
  end
  return slots
end

local function nameLine(entry)
  return entry.item.slot .. ": " .. entry.name .. " (" .. entry.top.tag .. ")"
end

local function sourceLine(entry, droppedBy)
  return nameLine(entry) .. " - " .. droppedBy
end

local function howLine(entry)
  local how = entry.item[M.PlayerFaction() or ""] or entry.item.alliance
  return nameLine(entry) .. " - " .. how.place .. ": " .. how.detail
end

local function packedLine(lists)
  local names = {}
  for _, list in ipairs(lists) do names[#names + 1] = list.name end
  return GREY .. "From your lists on " .. MGADungeonQuestsBisData.packed .. ": " .. table.concat(names, ", ") ..
    ". Changed one? Download the addon again from the site's Dungeons page.|r"
end

-- The "Your BiS" page, shaped like a quest checklist (see TierZeroPage): what to get by dungeon, what no boss
-- drops and how to get it, what you have, and what a later list replaced. nil when the download has no lists.
function M.BisPage()
  if not M.HasBisLists() then return nil end
  local lists = M.BisLists()
  if #lists == 0 then
    return {
      title = GOLD .. "Your BiS lists|r\n" .. packedLine(allLists()),
      blocks = { { top = GOLD .. "No list for your class|r", body = SOFT .. M.NoBisListText():gsub("^%l", string.upper) .. "|r" } },
      footer = "",
      dungeons = {},
    }
  end

  local needed, have, replaced = {}, {}, {}
  for _, entry in ipairs(entries().order) do
    local status, detail = statusOf(entry)
    if status == STATUS.have then
      have[#have + 1] = nameLine(entry) .. " - " .. detail
    elseif status == STATUS.replaced then
      replaced[#replaced + 1] = nameLine(entry) .. " - you have your " .. detail.tag .. " pick there"
    else
      needed[#needed + 1] = entry
    end
  end

  local found, placed = M.DungeonSources(needed, sourceLine)
  local blocks, dungeons = M.DungeonBlocks(found)
  local elsewhere = {}
  for _, entry in ipairs(needed) do
    if not placed[entry.id] then elsewhere[#elsewhere + 1] = howLine(entry) end
  end
  if #elsewhere > 0 then
    blocks[#blocks + 1] = { top = GOLD .. "Not in any boss's loot|r", body = SOFT .. table.concat(elsewhere, "\n") .. "|r" }
  end
  if #have > 0 then
    blocks[#blocks + 1] = { top = GREEN .. "You have|r", body = SOFT .. table.concat(have, "\n") .. "|r" }
  end
  if #replaced > 0 then
    blocks[#blocks + 1] = { top = GREEN .. "Replaced by a later list|r", body = SOFT .. table.concat(replaced, "\n") .. "|r" }
  end

  local footer = "Sources and drop chances are Classic's; Forever may differ. Items in your mailbox count once you take them out."
  if not M.BankSeen() then
    footer = footer .. " Your bank hasn't been checked yet: open it once so items stored there count."
  end
  return {
    title = GOLD .. "Your BiS lists: you have " .. #have .. " of " .. (#have + #needed) .. "|r\n" .. packedLine(lists),
    blocks = blocks,
    footer = GREY .. footer .. "|r",
    dungeons = dungeons,
  }
end
