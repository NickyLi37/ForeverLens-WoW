-- One click, one line into the chat of the player's own group. The report and the guides send
-- through this file, so the channel, the pause and the checks are the same everywhere.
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
-- Whether a click would send now. Every sending button waits three seconds after a line, and the
-- client takes no line of more than 255 bytes.
function S.ready(text)
    return text and #text <= 255 and S.channel() and type(sender()) == "function" and not S.resting and not F.locked() or false
end
-- Direct hardware click only. The caller passes the channel its button named. Never retry,
-- queue a line or fall back to local chat: false leaves the text to be copied by hand.
function S.send(text, channel, rested)
    local target = S.channel()
    if not S.ready(text) or not target or target ~= channel then return false end
    local ok, result = pcall(sender(), text, target)
    if not ok or F.plain(result) == false then return false end
    S.resting = true
    C_Timer.After(3, function()
        S.resting = nil
        if rested then rested() end
    end)
    return true
end
