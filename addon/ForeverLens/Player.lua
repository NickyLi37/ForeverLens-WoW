-- Who plays: the class, the points in its three talent trees and the role. The guide, the loot page
-- and the gear page ask here, because each of their addons has to work without the other.
local _, F = ...
if not F.active then return end
local player = {}
F.player = player
local roles = {TANK=1, DAMAGER=2, HEALER=3}
local class, points

-- Nothing is asked in a fight. What was known before it stays.
function player.class()
    if not class and not F.locked() then
        local ok, _, token = pcall(UnitClass, "player")
        class = ok and F.text(token) or nil
    end
    return class
end
-- This client has one specialization per class. Its three trees are groups of one trait tree, listed
-- from left to right as the talent window shows them, and each group counts its own points.
local function groupPoints()
    local traits, talents = C_Traits, C_ClassTalents
    local config = talents and F.number(F.call(talents.GetActiveConfigID))
    local info = config and traits and F.call(traits.GetConfigInfo, config)
    local tree = F.number(F.read(F.read(info, "treeIDs"), 1))
    local shown = tree and F.call(traits.GetGroupDisplayInfoByTreeID, tree)
    if type(shown) ~= "table" or #shown ~= 3 then return end
    local ids, place, spent = {}, {}, {0, 0, 0}
    for i, group in ipairs(shown) do
        local id = F.number(F.read(group, "groupID"))
        if not id then return end
        ids[i], place[id] = id, i
    end
    local counted = F.call(traits.GetGroupCurrencyInfo, config, ids)
    if type(counted) ~= "table" then return end
    for _, group in ipairs(counted) do
        local i = place[F.number(F.read(group, "traitNodeGroupID")) or 0]
        local n = F.number(F.read(F.read(F.read(group, "currencyInfos"), 1), "spent"))
        if i and n then spent[i] = n end
    end
    return spent
end
-- A client that knows three specializations counts the points there.
local function specPoints()
    local api, spent = C_SpecializationInfo, {}
    for i = 1, 3 do
        local ok, id, _, _, _, _, _, n = pcall(api and api.GetSpecializationInfo, i)
        if not ok or (F.number(id) or 0) == 0 then return end
        spent[i] = F.number(n) or 0
    end
    return spent
end
function player.points()
    if not F.locked() then points = groupPoints() or specPoints() or points end
    return points
end
-- The tree with the most points, 1 to 3. Without a single point there is none.
function player.tree()
    local spent, most = player.points(), nil
    for i, n in ipairs(spent or {}) do
        if n > 0 and (not most or n > spent[most]) then most = i end
    end
    return most
end
-- 1 tank, 2 damage, 3 healer: what the group assigned, or else the one last chosen in the guide.
function player.assigned()
    return roles[F.text(F.call(UnitGroupRolesAssigned, "player")) or ""]
end
function player.role() return player.assigned() or F.db.role end
-- Which of these gear lists is the player's own. Cat and bear share a tree. Between them the role
-- decides, and without one the first counts.
function player.own(lists)
    local tree, role, found = player.tree(), player.role(), nil
    for i, list in ipairs(tree and lists or {}) do
        if list.tab == tree and (not list.class or list.class == player.class())
            and (not found or list.role == role and lists[found].role ~= role) then found = i end
    end
    return found
end
-- The gear page, the crowns and the role a guide opens with depend on these points.
local L = F.lab.L
F.lab.add(400, L("三系天赋点数", "Points in the three trees"), function()
    if F.locked() then return L("战斗中不读", "not read in a fight"), "muted" end
    local groups = groupPoints()
    local spent = groups or specPoints()
    if not spent then return L("读不到", "not readable"), "red" end
    return table.concat(spent, " / ") .. " · " .. string.format(L("第 %s 系", "tree %s"), tostring(player.tree() or "—"))
        .. " · " .. (groups and L("读自天赋树", "from the talent tree") or L("读自专精", "from the specializations")), groups and "green" or "gold"
end)
