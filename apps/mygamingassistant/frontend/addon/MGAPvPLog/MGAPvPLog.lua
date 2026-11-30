-- MGA PvP Log: logs the enemy players who fight or kill you, and the ones you kill. Open the window from the
-- MGA menu ("PvP log") or with /mgapvp. When you die it prints one chat line, naming the enemy player or saying why not:
--   MGA PvP Log: Killed by <Name> (<Race> <Class> <level if known>) with <Spell> in <Zone>
-- The killer comes from the death recap; when the recap can't be read it says "Probably killed by" instead.
--
-- The log is Core.lua, the window is Window.lua; this file listens for the game's events.
--   /mgapvp          open or close the window
--   /mgapvp chat     turn the death chat line off or on
--   /mgapvp track <name>    add a player to the kill-on-sight list (untrack <name> removes them)
-- Track.lua warns when a tracked player turns up near you.

local M = MGAPvPLog
local PREFIX = "|cff33aaffMGA PvP Log:|r "
local SWEEP_SECONDS = 5
local TICK_SECONDS = 1

local function say(text)
  DEFAULT_CHAT_FRAME:AddMessage(PREFIX .. text)
end

local function setChat(on)
  M.DB().settings.chat = on and true or false
end

local optionsSection

local function setting(name)
  return function(on) M.DB().settings[name] = on and true or false end
end

local function buildOptions(section, top)
  local UI = MGAHub.UI
  local chat = UI.Check(section, "MGAPvPLogOptions_chat", "Say in chat who killed you, or why I can't tell", nil, top, -10, setChat)
  local auto = UI.Check(section, "MGAPvPLogOptions_autoTrack", "Track whoever kills you (kill-on-sight list)", nil, chat, -6, setting("autoTrack"))
  local fx = UI.Check(section, "MGAPvPLogOptions_alertFx", "Sound and banner when a tracked player is near", nil, auto, -6, setting("alertFx"))
  function section.refresh()
    local s = M.DB().settings
    chat:SetChecked(s.chat)
    auto:SetChecked(s.autoTrack ~= false)
    fx:SetChecked(s.alertFx ~= false)
  end
  optionsSection = section
  section.refresh()
  return 110
end

MGAHub.Register({
  name = "PvP Log",
  order = 35,
  menu = {
    { text = "PvP log", func = function() M.Toggle() end },
  },
  settings = buildOptions,
})

-- Forever hides the combat log from addons (COMBAT_LOG_EVENT_UNFILTERED is a restricted event and
-- CombatLogGetCurrentEventInfo is secure-only), and registering for it is blocked as taint, which breaks the
-- addon. So this file never touches the combat log: it listens for the events the client does allow (your death,
-- your kills, and the players you target, mouse over or see on a nameplate) and Core.lua reads the death recap.
local events = CreateFrame("Frame", "MGAPvPLogEvents")
events:RegisterEvent("PLAYER_DEAD")
events:RegisterEvent("PARTY_KILL")
events:RegisterEvent("PLAYER_LOGOUT")
events:RegisterEvent("PLAYER_TARGET_CHANGED")
events:RegisterEvent("UPDATE_MOUSEOVER_UNIT")
events:RegisterEvent("NAME_PLATE_UNIT_ADDED")

local function sight(unit)
  M.Sight(unit)
  M.TrackUnit(unit)
end

local sinceSweep, sinceTick = 0, 0
events:SetScript("OnUpdate", function(_, elapsed)
  sinceTick = sinceTick + elapsed
  if sinceTick >= TICK_SECONDS then
    sinceTick = 0
    M.WatchFights()
    M.ResolveDeath(time())
  end
  sinceSweep = sinceSweep + elapsed
  if sinceSweep >= SWEEP_SECONDS then
    sinceSweep = 0
    M.Flush(time())
    M.ScanGroup()
  end
end)

events:SetScript("OnEvent", function(_, event, first, second)
  if event == "PLAYER_DEAD" then
    M.Died(time())
  elseif event == "PARTY_KILL" then
    M.PartyKill(first, second)
  elseif event == "PLAYER_LOGOUT" then
    M.Flush(time(), true)
  elseif event == "PLAYER_TARGET_CHANGED" then
    sight("target")
  elseif event == "UPDATE_MOUSEOVER_UNIT" then
    sight("mouseover")
  elseif event == "NAME_PLATE_UNIT_ADDED" and first then
    sight(first)
  end
end)

SLASH_MGAPVPLOG1 = "/mgapvp"
SlashCmdList.MGAPVPLOG = function(message)
  local command, rest = (message or ""):match("^%s*(%S*)%s*(.-)%s*$")
  command = command:lower()
  if (command == "track" or command == "untrack") and rest ~= "" then
    M.SetTracked(rest, command == "track")
    say(rest .. (command == "track" and " is on the kill-on-sight list." or " is off the kill-on-sight list."))
  elseif command == "chat" then
    setChat(not M.DB().settings.chat)
    if optionsSection then optionsSection.refresh() end
    say("death chat line " .. (M.DB().settings.chat and "on" or "off") .. ".")
  else
    M.Toggle()
  end
end
