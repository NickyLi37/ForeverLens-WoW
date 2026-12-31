-- The client's own damage meter is an option, off by default and kept for each character. Every
-- report is made of its numbers, so the addon turns it on by itself and says so once. Whoever turns
-- it off in the game's options has the last word: the addon's own switch goes off with it.
local _, F = ...
if not F.active then return end
local T = F.T
local option = "damageMeterEnabled"
-- What the option said when it was last looked at, whether the client has loaded the settings of
-- this character, and whether the change under way is ours.
local last, settled, ours

-- Returns nil on a client that has no such option.
function F.meterOn()
    local value = F.call(C_CVar and C_CVar.GetCVar or GetCVar, option)
    if value == nil then return nil end
    return value == "1" or value == 1 or value == true
end
-- The client tells everybody of a changed option before SetCVar returns. Its damage meter would
-- then set up its window on behalf of an addon, and from there on it may not compare the secret
-- numbers of a fight: an error in every pull. So its list of options does not hear of this one
-- change. The window follows with the next login, the option itself counts at once.
local function write()
    local list = CVarCallbackRegistry
    local hears = type(list) == "table" and F.call(list.IsEventRegistered, list, "CVAR_UPDATE")
    ours = true
    if hears then F.call(list.UnregisterEvent, list, "CVAR_UPDATE") end
    F.call(C_CVar and C_CVar.SetCVar or SetCVar, option, "1")
    if hears then F.call(list.RegisterEvent, list, "CVAR_UPDATE") end
    ours = nil
    last = F.meterOn()
    return last == true
end
-- The client's own words for a place in its menus, or nothing when it lacks one of them.
local function path(...)
    local words = {}
    for i, name in ipairs({...}) do
        words[i] = F.text(_G[name])
        if not words[i] then return end
    end
    return table.concat(words, " > ")
end
local function tell()
    if F.account.meter or not F.db.notify then return end
    F.account.meter = true
    local seen = Enum and Enum.DamageMeterVisibility
    local place = path("HUD_EDIT_MODE_MENU", "HUD_EDIT_MODE_DAMAGE_METER_LABEL", "HUD_EDIT_MODE_SETTING_DAMAGE_METER_VISIBILITY")
    local hidden = path("HUD_EDIT_MODE_SETTING_DAMAGE_METER_VISIBILITY_HIDDEN")
    if seen and seen.Hidden and place and hidden then
        F.say(string.format(T("已开启游戏自带的伤害统计，战报的数字来自它。它的窗口下次登录后出现，不想看就在「%s」里选「%s」。",
            "Turned on the built-in damage meter, the source of every report. Its window appears after the next login. To hide it, set %s to %s."), place, hidden))
    else F.say(T("已开启游戏自带的伤害统计，战报的数字来自它。","Turned on the built-in damage meter, the source of every report.")) end
end
-- Looks at the option when the client has loaded its settings, when one of them changed and after
-- a fight. "loaded" says that the settings are there. A change that was not ours is the player's.
function F.watchMeter(loaded)
    settled = settled or loaded
    if ours or not settled then return end
    local was, now = last, F.meterOn()
    last = now
    if was ~= nil and now ~= nil and was ~= now then
        F.db.gameMeter = now
        if F.draw then F.draw() end
    elseif now == false and F.db.gameMeter and not F.locked() and write() then
        tell()
        if F.draw then F.draw() end
    end
end
-- Why a fight has no numbers, when that is known. A reason that only repeats the title is none.
function F.unread(s, title)
    if F.hint then
        return F.meterOn() == false and T("游戏自带的伤害统计没有开启","The built-in damage meter is off") or F.hint ~= title and F.hint or nil
    end
    return s and s.dark and T("打这一场时伤害统计没有开启","The damage meter was off during this fight") or nil
end
-- What can be done about missing numbers, of the fight "s" if one is given: the name of the step and
-- the step itself. As long as the meter is off, another reading brings nothing.
function F.remedy(s)
    if F.meterOn() == false and (F.hint or s and s.dark) then
        -- The card of a fight does not say what is off.
        return s and T("开启伤害统计","Turn on the damage meter") or T("开启","Turn on"), function() F.setMeter(true) end
    end
    return T("刷新统计","Refresh"), F.head.reload
end
-- The switch on the settings page and the button on the start page. Switched off, the addon only
-- stops turning it on. In a fight it waits for the end.
function F.setMeter(on)
    F.db.gameMeter = on
    if on and F.meterOn() == false and not F.locked() then
        if write() then
            tell()
            F.refresh(true)
        else
            F.say(T("这项设置没能改动，请在「选项 > 高级选项 > 伤害统计」里勾选「启用伤害统计」。",
                "The setting did not change. Tick Enable Damage Meter in Options > Advanced Options > Damage Meter."))
        end
    end
    if F.draw then F.draw() end
end
F.applied.gameMeter = F.setMeter

-- The number of the newest segment and how many there are.
local function newest()
    local list = F.call(C_DamageMeter and C_DamageMeter.GetAvailableCombatSessions)
    if type(list) ~= "table" then return end
    local last = 0
    for i = 1, #list do
        local id = F.number(F.read(list[i], "sessionID"))
        if not id then return nil, #list end
        last = math.max(last, id)
    end
    return last, #list
end
-- Nobody knows yet whether the client keeps numbers while its option is off. /fl lab tells what it
-- did: fights with the option off, and how many of them left a segment.
local dim = {fights=0, kept=0}
function F.meterFight(begins)
    if begins then dim.before = F.meterOn() == false and newest() or nil
    elseif dim.before then
        local last = newest()
        dim.fights, dim.kept = dim.fights+1, dim.kept+((last or 0) > dim.before and 1 or 0)
        dim.before = nil
    end
end
local L, lab = F.lab.L, F.lab.add
local function hidden(v) return issecretvalue and issecretvalue(v) or false end
-- In a fight the meter is not asked for anything.
local function rests(fn)
    return function()
        if F.locked() then return L("战斗中","In combat") end
        return fn()
    end
end
lab(200, L("伤害统计的选项","Damage meter option"), function()
    local value = F.call(C_CVar and C_CVar.GetCVar or GetCVar, option)
    if value == nil then return L("这个客户端没有 ","This client has no ") .. option, "red" end
    local first = F.call(C_CVar and C_CVar.GetCVarDefault or GetCVarDefault, option)
    return option .. " = " .. tostring(value) .. (first ~= nil and " · " .. L("默认 ","default ") .. tostring(first) or ""),
        F.meterOn() and "green" or "gold"
end)
lab(210, L("伤害统计可用","Damage meter available"), rests(function()
    local ask = C_DamageMeter and C_DamageMeter.IsDamageMeterAvailable
    if type(ask) ~= "function" then return L("没有这个接口","No such function"), "red" end
    local ok, can, why = pcall(ask)
    if not ok then return F.plain(can), "red" end
    return tostring(F.plain(can)) .. (F.text(why) and " · " .. F.text(why) or ""), F.plain(can) and "green" or "gold"
end))
lab(220, L("统计分段","Segments"), rests(function()
    local last, count = newest()
    if not count then return L("读不到","Not readable"), "red" end
    return count .. (last and last > 0 and " · " .. L("最新 #","newest #") .. last or count > 0 and " · " .. L("编号保密","secret IDs") or ""), count > 0 and "green" or nil
end))
lab(230, L("最新一段里自己的技能","Own abilities, newest segment"), rests(function()
    local last = newest()
    local kind = Enum and Enum.DamageMeterType and Enum.DamageMeterType.DamageDone
    if not last or last == 0 or not kind then return end
    local ok, source = pcall(C_DamageMeter.GetCombatSessionSourceFromID, last, kind, F.call(UnitGUID, "player"))
    if not ok then return F.plain(source), "red" end
    if hidden(source) then return L("保密","Secret"), "gold" end
    local spells = type(source) == "table" and source.combatSpells
    if hidden(spells) then return L("保密","Secret"), "gold" end
    local count = type(spells) == "table" and #spells or 0
    local one = count > 0 and spells[1]
    local secret = one and (hidden(one) or hidden(one.spellID) or hidden(one.totalAmount))
    return count .. (secret and " · " .. L("数值保密","values are secret") or ""), secret and "gold" or count > 0 and "green" or nil
end))
lab(240, L("选项关着时的战斗","Fights with the option off"), function()
    if dim.fights == 0 then return end
    return string.format(L("%d 场，其中 %d 场有统计","%d, %d of them with numbers"), dim.fights, dim.kept), dim.kept > 0 and "green" or "gold"
end)
lab(250, L("这一场读好的技能","Abilities read for this fight"), function()
    local s = F.current
    if not s or s.demo or not s.stats then return end
    local done, all = F.breakdown(s)
    return done .. " / " .. all, done == all and "green" or "gold"
end)
lab(260, L("游戏自带的统计窗口","The game's own window"), function()
    local w = DamageMeter
    if type(w) ~= "table" then return L("没有载入","Not loaded") end
    return F.call(w.IsShown, w) and L("显示中","Shown") or L("没有显示","Not shown")
end)
