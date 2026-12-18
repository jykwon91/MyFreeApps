import { WOW_HUB_FRAME_STUBS, WOW_HUB_HELPERS } from "@/test/addonLua/wowHubStubs.lua";

/**
 * Just enough of the WoW Forever client for MGA Herbalists under fengari, on the hub's frame engine. There is no
 * combat log here: CombatLogGetCurrentEventInfo throws, as the client's block does.
 *
 * `clock` is what `time()` says. `units[token]` = `{ guid, name, realm, faction, player = false for an NPC,
 * casting = { name, spellID } }` is a unit; `people[guid] = { raceFile }` is what GetPlayerInfoByGUID knows.
 * `startCast(token, spellID)` fires the UNIT_SPELLCAST_START the client sends; `sight(token, spec)` shows a unit
 * on a token the way the client does (target, mouseover or a nameplate); `hover(token)` builds its tooltip.
 * `secretValues[v] = true` makes `issecretvalue(v)` true. `chat()` is every chat line, colours removed.
 */
export const WOW_HERBALISTS_STUBS = `
out = {}
${WOW_HUB_FRAME_STUBS}
${WOW_HUB_HELPERS}
local function stripped(text) return (tostring(text):gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", "")) end
DEFAULT_CHAT_FRAME = { AddMessage = function(_, m) table.insert(out, "chat: " .. stripped(m)) end }
SlashCmdList = {}
clock = 1000
function time() return clock end
me = "Player-1-ME"
units = {}
people = {}
secretValues = {}
function issecretvalue(v) return v ~= nil and secretValues[v] == true end
zone, subzone = "Elwynn Forest", "Goldshire"
function GetRealZoneText() return zone end
function GetSubZoneText() return subzone end
function GetNormalizedRealmName() return "Faerlina" end
function UnitExists(unit) return units[unit] ~= nil end
function UnitIsPlayer(unit) return units[unit] ~= nil and units[unit].player ~= false end
function UnitIsUnit(a, b)
  if a == b then return true end
  local x, y = a == "player" and me or (units[a] and units[a].guid), b == "player" and me or (units[b] and units[b].guid)
  return x ~= nil and x == y
end
function UnitGUID(unit) return units[unit] and units[unit].guid end
function UnitName(unit) return units[unit] and units[unit].name, units[unit] and units[unit].realm end
function UnitFactionGroup(unit) return units[unit] and units[unit].faction end
function GetPlayerInfoByGUID(guid)
  local p = people[guid]
  if not p then return end
  return "Class", "CLASS", "Race", p.raceFile, 2, "Name", ""
end
function UnitCastingInfo(unit)
  local c = units[unit] and units[unit].casting
  if not c then return end
  return c.name, "", 0, 0, 0, false, "cast", false, c.spellID
end
spellNames = { [2366] = "Herb Gathering", [2368] = "Herb Gathering", [2369] = "Herb Gathering", [2371] = "Herb Gathering", [3570] = "Herb Gathering", [11993] = "Herb Gathering" }
function GetSpellInfo(id) return spellNames[id] end
sounds = 0
cvars = { nameplateShowFriendlyPlayers = "0", nameplateShowEnemies = "1" }
function GetCVar(name) return cvars[name] end
function SetCVar(name, value) cvars[name] = value end
inCombat, instanceType = false, "none"
function InCombatLockdown() return inCombat end
function IsInInstance() return instanceType ~= "none", instanceType end
function PlaySound() sounds = sounds + 1 end
function CombatLogGetCurrentEventInfo() error("blocked: CombatLogGetCurrentEventInfo is secure-only") end

GameTooltip = { scripts = {}, shownFlag = false }
function GameTooltip:AddLine(l) table.insert(out, "tip: " .. l) end
function GameTooltip:HookScript(event, fn)
  local before = self.scripts[event]
  self.scripts[event] = function(...) if before then before(...) end fn(...) end
end
function GameTooltip:HasScript(event) return event == "OnTooltipSetUnit" or event == "OnTooltipCleared" end
function GameTooltip:GetUnit() return "name", self.unit end
function GameTooltip:Show() self.shownFlag = true end

function startCast(token, spellID) fire("UNIT_SPELLCAST_START", token, "cast-guid", spellID) end
function sight(token, spec)
  units[token] = spec
  if token == "target" then fire("PLAYER_TARGET_CHANGED")
  elseif token == "mouseover" then fire("UPDATE_MOUSEOVER_UNIT")
  else fire("NAME_PLATE_UNIT_ADDED", token) end
end
function hover(token)
  GameTooltip.scripts.OnTooltipCleared(GameTooltip)
  GameTooltip.unit = token
  GameTooltip.scripts.OnTooltipSetUnit(GameTooltip)
end
function chat()
  local lines = {}
  for _, l in ipairs(out) do if l:sub(1, 6) == "chat: " then table.insert(lines, (l:sub(7):gsub("^MGA Herbalists: ", ""))) end end
  return lines
end
`;
