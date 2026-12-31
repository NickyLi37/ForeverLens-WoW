-- One line into the player's own group. Manual shares and the raid arrival notice
-- share the same channel checks, combat restrictions and cooldown.
local _, F = ...
if not F.active then return end
local T = F.T
local S = {}
F.share = S
local names = {
    RAID=T("发到团队","Send to raid"), PARTY=T("发到小队","Send to party"),
    INSTANCE_CHAT=T("发到副本","Instance chat"),
}
function S.channel()
    if LE_PARTY_CATEGORY_INSTANCE and F.call(IsInGroup, LE_PARTY_CATEGORY_INSTANCE) then return "INSTANCE_CHAT" end
    if F.call(IsInRaid) then return "RAID" end
    if F.call(IsInGroup) then return "PARTY" end
end
function S.label(channel) return names[channel] or names.RAID end
local function sender()
    return C_ChatInfo and C_ChatInfo.SendChatMessage or SendChatMessage
end
-- The client refuses lines of addons in a boss fight, and after some bosses until the player leaves
-- the instance. It says so before, and a refused line raises no error.
function S.locked()
    return F.call(C_ChatInfo and C_ChatInfo.InChatMessagingLockdown) == true or F.restricted("Chat")
end
-- Whether a button may be pressed. Every sending button waits three seconds after a line, and the
-- client takes no line of more than 255 bytes.
function S.able(text)
    return text and #text <= 255 and S.channel() and type(sender()) == "function" and not S.resting and not F.locked() or false
end
-- Whether the line would go out now. While chat is locked a click still helps: it opens the copy box.
function S.ready(text) return S.able(text) and not S.locked() end
-- Never change channels or retry. A failed manual share can be copied by hand: "refused" is called
-- when the client turns the line down only after this has returned true.
local trying, last
function S.send(text, channel, rested, refused)
    local target = S.channel()
    if not S.ready(text) or not target or target ~= channel then return false end
    trying = true
    local ok, result = pcall(sender(), text, target)
    local lost = trying ~= true
    trying = nil
    if not ok or lost or F.plain(result) == false then return false end
    local line = {at=GetTime(), refused=refused}
    last, S.resting = line, true
    C_Timer.After(3, function()
        if last ~= line then return end
        S.resting = nil
        if rested then rested() end
    end)
    return true
end
-- ADDON_ACTION_BLOCKED and ADDON_ACTION_FORBIDDEN. They come during the call or right after it.
function S.blocked(who)
    local line = last
    if trying then trying = "lost"
    elseif line and GetTime()-line.at <= 1 and F.plain(who) == F.addon then
        last, S.resting = nil, nil
        if line.refused then line.refused() end
    else return end
    S.refusals = (S.refusals or 0)+1
end

local L = F.lab.L
F.lab.add(100, L("聊天限制","Chat restriction"), function()
    local on = {}
    for _, kind in ipairs({{"Combat",L("战斗","combat")}, {"Encounter",L("首领战","encounter")}, {"ChallengeMode",L("挑战","challenge")},
        {"PvPMatch","PvP"}, {"Map",L("地图","map")}, {"Chat",L("聊天","chat")}}) do
        if F.restricted(kind[1]) then on[#on+1] = kind[2] end
    end
    local locked = S.locked()
    return (locked and L("现在发不了","locked now") or L("现在能发","open now")) .. " · " .. L("生效的限制：","in effect: ")
        .. (#on > 0 and table.concat(on, L("、",", ")) or L("无","none"))
        .. (S.refusals and " · " .. string.format(L("被拦下 %d 次","refused %d times"), S.refusals) or ""), locked and "gold" or "green"
end)
