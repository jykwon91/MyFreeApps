-- MGA Herbalists: says when a player, Horde or Alliance, starts gathering an herb near you.
--
-- The game has no call that shows another player's professions, so this cannot tell in advance. The moment a
-- player you can see (target, mouseover, nameplate, groupmate) starts an herb-gathering cast it prints a chat line,
-- shows a banner and plays a sound, remembers them, and from then on their unit tooltip says "Herbalist".
--   /mgaherb              what it does and whether it is on
--   /mgaherb on | off     turn the alerts on or off (the tooltip line stays)
--   /mgaherb sound on|off the alert sound
--   /mgaherb plates on|off  player nameplates out in the world, so nearby gathering is heard
--   /mgaherb list         the herbalists remembered, newest first
--   /mgaherb clear        forget them all
-- It never reads the combat log (Forever hides it) and touches no protected frame: it only listens for spell casts
-- and adds a line to GameTooltip.

local M = MGAHerbalists
local PREFIX = "|cff33aaffMGA Herbalists:|r "
local BANNER_SECONDS = 4
local ALERT_SOUND = (SOUNDKIT and SOUNDKIT.RAID_WARNING) or 8959
local FACTION_COLOR = { Horde = "|cffff4040", Alliance = "|cff4080ff" }
local TOOLTIP_COLOR = { 0.4, 0.9, 0.4 }
local TOOLTIP_LINE = "Herbalist"
local HELP = "A player's professions can't be read, so this can only notice a herb being gathered: it never knows in advance. " ..
  "It sees players who are your target, mouseover, a nameplate or in your group, so it turns player nameplates on out in the world."
local PLATE_CVARS = { "nameplateShowFriendlyPlayers", "nameplateShowEnemies" }

local function say(text)
  DEFAULT_CHAT_FRAME:AddMessage(PREFIX .. text)
end

local function factionText(faction)
  if not faction then return "faction unknown" end
  return (FACTION_COLOR[faction] or "") .. faction .. "|r"
end

local function onOff(on)
  return on and "on" or "off"
end

-- The brief on-screen banner ---------------------------------------------------------------------------------

local banner, bannerLeft = nil, 0

local function showBanner(text)
  if not banner then
    banner = CreateFrame("Frame", "MGAHerbalistsBanner", UIParent)
    banner:SetSize(520, 40)
    banner:SetPoint("TOP", UIParent, "TOP", 0, -200)
    banner:SetFrameStrata("HIGH")
    banner.text = banner:CreateFontString("MGAHerbalistsBannerText", "OVERLAY", "GameFontNormalLarge")
    banner.text:SetPoint("CENTER", banner, "CENTER", 0, 0)
    banner:SetScript("OnUpdate", function(self, elapsed)
      bannerLeft = bannerLeft - elapsed
      if bannerLeft <= 0 then self:Hide() end
    end)
  end
  banner.text:SetText(text)
  bannerLeft = BANNER_SECONDS
  banner:Show()
end

local function announce(entry)
  if select(2, IsInInstance()) == "raid" then return end
  local line = entry.name .. " (" .. factionText(entry.faction) .. ") is gathering herbs: an herbalist"
  say(line)
  showBanner(line)
  if M.DB().settings.sound and PlaySound then PlaySound(ALERT_SOUND) end
end

-- Watching nearby players -----------------------------------------------------------------------------------

-- A cast is only heard from a unit on screen, so player nameplates are on out in the world. Instances and
-- switching this off put the settings back as they were. The game refuses the change in combat: it is retried
-- when combat ends.
local function watchPlates()
  if InCombatLockdown() then return end
  local d = M.DB()
  local want = d.settings.enabled and d.settings.watch and not IsInInstance()
  for _, name in ipairs(PLATE_CVARS) do
    local value = GetCVar(name)
    if value ~= nil then
      if want and value ~= "1" then
        d.restore[name] = value
        SetCVar(name, "1")
      elseif not want and d.restore[name] then
        SetCVar(name, d.restore[name])
        d.restore[name] = nil
      end
    end
  end
end

-- Seeing a cast ------------------------------------------------------------------------------------------

local function cast(unit, spellID)
  if not M.DB().settings.enabled then return end
  M.Hear(unit, spellID)
  local entry, shouldAnnounce = M.Note(unit, spellID, nil, time())
  if entry and shouldAnnounce then announce(entry) end
end

local function sight(unit)
  if not M.DB().settings.enabled then return end
  local entry, shouldAnnounce = M.SightCast(unit, time())
  if entry and shouldAnnounce then announce(entry) end
end

local events = CreateFrame("Frame", "MGAHerbalistsEvents")
events:RegisterEvent("PLAYER_LOGIN")
events:RegisterEvent("PLAYER_ENTERING_WORLD")
events:RegisterEvent("PLAYER_REGEN_ENABLED")
events:RegisterEvent("UNIT_SPELLCAST_START")
events:RegisterEvent("PLAYER_TARGET_CHANGED")
events:RegisterEvent("UPDATE_MOUSEOVER_UNIT")
events:RegisterEvent("NAME_PLATE_UNIT_ADDED")

events:SetScript("OnEvent", function(_, event, unit, _, spellID)
  if event == "PLAYER_LOGIN" then
    M.LearnNames()
  elseif event == "PLAYER_ENTERING_WORLD" or event == "PLAYER_REGEN_ENABLED" then
    watchPlates()
  elseif event == "UNIT_SPELLCAST_START" then
    cast(unit, spellID)
  elseif event == "PLAYER_TARGET_CHANGED" then
    sight("target")
  elseif event == "UPDATE_MOUSEOVER_UNIT" then
    sight("mouseover")
  elseif event == "NAME_PLATE_UNIT_ADDED" and unit then
    sight(unit)
  end
end)

-- The tooltip line ---------------------------------------------------------------------------------------

-- The client may build a unit tooltip through TooltipDataProcessor, OnTooltipSetUnit, or both; the flag adds the
-- line once.
local function markTooltip(tooltip)
  if tooltip.mgaHerbalist then return end
  local _, unit = tooltip:GetUnit()
  if type(unit) ~= "string" then return end
  local entry = M.Lookup(unit, time())
  if not entry then return end
  tooltip.mgaHerbalist = true
  tooltip:AddLine(TOOLTIP_LINE, TOOLTIP_COLOR[1], TOOLTIP_COLOR[2], TOOLTIP_COLOR[3])
  tooltip:Show()
end

if TooltipDataProcessor and Enum and Enum.TooltipDataType and Enum.TooltipDataType.Unit then
  TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Unit, markTooltip)
end
if not GameTooltip.HasScript or GameTooltip:HasScript("OnTooltipSetUnit") then
  GameTooltip:HookScript("OnTooltipSetUnit", markTooltip)
end
GameTooltip:HookScript("OnTooltipCleared", function(self) self.mgaHerbalist = nil end)

-- Settings and the hub ---------------------------------------------------------------------------------

local optionsSection

local function setting(name)
  return function(on)
    M.DB().settings[name] = on and true or false
    watchPlates()
  end
end

local function buildOptions(section, top)
  local UI = MGAHub.UI
  local enabled = UI.Check(section, "MGAHerbalistsOptions_enabled", "Tell me when a player starts gathering herbs", nil, top, -10, setting("enabled"))
  local sound = UI.Check(section, "MGAHerbalistsOptions_sound", "Play a sound with the alert", nil, enabled, -6, setting("sound"))
  local watch = UI.Check(section, "MGAHerbalistsOptions_watch", "Show player nameplates, to notice anyone gathering nearby", nil, sound, -6, setting("watch"))
  local note = UI.Label(section, HELP .. " /mgaherb list shows who it has seen.", "GameFontDisableSmall", watch, -18)
  note:SetWidth(520)
  function section.refresh()
    local s = M.DB().settings
    enabled:SetChecked(s.enabled)
    sound:SetChecked(s.sound)
    watch:SetChecked(s.watch)
  end
  optionsSection = section
  section.refresh()
  return 160
end

local function listHerbalists()
  local list = M.List(time())
  if #list == 0 then return say("nobody seen gathering herbs yet.") end
  say(#list .. " herbalist" .. (#list == 1 and "" or "s") .. " seen, newest first:")
  for _, entry in ipairs(list) do
    say(entry.name .. " (" .. factionText(entry.faction) .. ")" .. (entry.zone and (" in " .. entry.zone) or ""))
  end
end

MGAHub.Register({
  name = "Herbalists",
  order = 45,
  menu = {
    { text = "Herbalists seen", func = listHerbalists },
  },
  settings = buildOptions,
})

local function turn(name, on)
  setting(name)(on)
  if optionsSection then optionsSection.refresh() end
end

SLASH_MGAHERBALISTS1 = "/mgaherb"
SlashCmdList.MGAHERBALISTS = function(message)
  local command, rest = (message or ""):match("^%s*(%S*)%s*(.-)%s*$")
  command, rest = command:lower(), rest:lower()
  if command == "on" or command == "off" then
    turn("enabled", command == "on")
    say("alerts " .. command .. ".")
  elseif command == "sound" and (rest == "on" or rest == "off") then
    turn("sound", rest == "on")
    say("alert sound " .. rest .. ".")
  elseif command == "plates" and (rest == "on" or rest == "off") then
    turn("watch", rest == "on")
    say("player nameplates " .. rest .. ".")
  elseif command == "list" then
    listHerbalists()
  elseif command == "clear" then
    M.Clear()
    say("forgot every herbalist.")
  else
    local s = M.DB().settings
    say("alerts " .. onOff(s.enabled) .. ", sound " .. onOff(s.sound) .. ". " .. HELP)
    say("/mgaherb on|off, /mgaherb sound on|off, /mgaherb plates on|off, /mgaherb list, /mgaherb clear")
  end
end
