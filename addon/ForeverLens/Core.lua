-- WoW Forever (Camelot) only. Every other module checks this guard.
local addon, F = ...
if WOW_PROJECT_ID ~= (WOW_PROJECT_CAMELOT or 18) then return end
F.active = true
F.addon = addon
F.version = "1.0.0"
F.store = false
local T = F.T
F.title = T("无限战纪", "ForeverLens")
F.art = "Interface\\AddOns\\ForeverLens\\"
F.icon = F.art .. "Mark"
F.me = T("我", "Me")
F.metrics = {
    { key = "DamageDone", label = T("伤害", "Damage"), rate = T("秒伤", "DPS"), index = 0 },
    { key = "HealingDone", label = T("治疗", "Healing"), rate = T("秒疗", "HPS"), index = 2 },
    { key = "DamageTaken", label = T("承伤", "Taken"), index = 7 },
    { key = "Absorbs", label = T("吸收", "Absorbs"), index = 4 },
    { key = "Interrupts", label = T("打断", "Interrupts"), index = 5 },
    { key = "Dispels", label = T("驱散", "Dispels"), index = 6 },
    { key = "Deaths", label = T("阵亡", "Deaths"), index = 9 },
    { key = "AvoidableDamageTaken", label = T("可规避", "Avoidable"), index = 8 },
}
F.metric = {}
for _, item in ipairs(F.metrics) do F.metric[item.key] = item end
-- Report pages, in tab order. Absorbs sit with healing, avoidable damage with damage taken.
F.tabs = {"Overview", "DamageDone", "HealingDone", "DamageTaken", "Actions", "Deaths"}
F.glanceModes = {"boss", "wipe", "off"}

-- Never compare, format, cache or route a secret value. A restricted field
-- stays absent even if the API returned other, readable fields alongside it.
function F.plain(v)
    if issecretvalue and issecretvalue(v) then return nil end
    return v
end
local plain = F.plain
local function get(v, key) return v[key] end
function F.read(v, key)
    v = plain(v)
    if type(v) ~= "table" then return nil end
    local ok, field = pcall(get, v, key)
    if ok then return plain(field) end
end
function F.number(v)
    v = plain(v)
    if type(v) == "number" and v == v and v >= 0 and v < math.huge then return v end
    return nil
end
function F.text(v)
    v = plain(v)
    if type(v) ~= "string" or v == "" then return nil end
    -- No formatting escapes, hyperlinks or textures from log/unit names.
    return (v:gsub("|", ""):gsub("[%c]", " "))
end
function F.call(fn, ...)
    if type(fn) ~= "function" then return nil end
    local ok, value = pcall(fn, ...)
    if ok then return plain(value) end
    return nil
end
function F.say(text)
    print("|cfff4c47a" .. F.title .. "|r  " .. text)
end
function F.time(seconds)
    if not seconds then return "—" end
    return string.format("%02d:%02d", math.floor(seconds / 60), math.floor(seconds % 60))
end
function F.fmt(n)
    if not n then return "—" end
    if n >= 1000000 then return string.format("%.2fM", n / 1000000) end
    if n >= 10000 then return string.format("%.1fk", n / 1000) end
    if n > 0 and n < 10000 and n ~= math.floor(n) then return string.format("%.1f", n) end
    return tostring(math.floor(n + 0.5))
end
-- Casts and deaths are counted, never abbreviated and never fractional.
function F.whole(n)
    return tostring(math.floor(n + 0.5))
end
function F.spell(id, given, melee)
    if melee or id == 6603 then return T("近战攻击", "Melee"), 132223 end
    local name, icon = given, nil
    if id and id > 0 and C_Spell then
        name = name or F.text(F.call(C_Spell.GetSpellName, id))
        icon = F.number(F.call(C_Spell.GetSpellTexture, id))
    end
    return name or (id and ("#" .. id)) or T("未知技能", "Unknown ability"), icon or 134400
end
function F.locked()
    if F.inCombat or F.encounter then return true end
    if F.call(InCombatLockdown) or F.call(UnitAffectingCombat, "player") or F.call(IsEncounterInProgress) then return true end
    local t = Enum and Enum.AddOnRestrictionType
    local fn = C_RestrictedActions and C_RestrictedActions.IsAddOnRestrictionActive
    if t and fn then
        if t.Combat and F.call(fn, t.Combat) then return true end
        if t.Encounter and F.call(fn, t.Encounter) then return true end
    end
    return false
end

function F.setup(db)
    local d = type(db) == "table" and db or {}
    for _, key in ipairs({"auto", "notify", "hideNames", "button", "light"}) do
        if type(d[key]) ~= "boolean" then d[key] = key == "auto" or key == "notify" end
    end
    -- 0.13 replaced "open the review after a wipe" with the glance card after every boss.
    d.popup = nil
    if d.glance ~= "wipe" and d.glance ~= "off" then d.glance = "boss" end
    for _,key in ipairs({"scale","x","y","glanceX","glanceY"}) do
        if type(d[key]) ~= "number" or d[key]~=d[key] or math.abs(d[key])>20000 then d[key]=nil end
    end
    d.scale = math.min(1.35, math.max(.7, d.scale or 1))
    F.db = d
    return d
end

-- The getter and setter share a quota with /combatlog and other addons.
-- UI redraws, tooltips and click handlers only read this cache.
local lastCheck, generation, waiting, tries = -100, 0, false, 0
local cached, pending, requested, location
function F.logging() return cached end
local function probe(...)
    -- A nil argument *disables* logging. Preserve zero arguments for a query.
    lastCheck = GetTime()
    local result = F.call(LoggingCombat,...)
    if type(result) == "boolean" then cached = result else cached = nil end
    return cached
end
local function retry()
    if waiting then return end
    if tries >= 3 or not LoggingCombat then
        if not F.warned then
            F.warned = true
            F.say(T("未能确认日志状态，请稍后输入 /fl status 检查。","Unable to confirm logging status. Try /fl status in a moment."))
        end
        return
    end
    waiting, tries = true, tries + 1
    local token = generation
    C_Timer.After(11,function()
        if generation ~= token then return end
        waiting, pending = false, true
        F.syncLog(false,true)
        if F.draw then F.draw() end
    end)
end
function F.advanced()
    local value = F.call(C_CVar and C_CVar.GetCVar or GetCVar, "advancedCombatLogging")
    return value == "1" or value == true or value == 1
end
function F.zone()
    local ok, _, kind, _, _, _, _, _, map = pcall(GetInstanceInfo)
    kind, map = ok and F.text(kind), ok and F.number(map)
    -- The two APIs can settle on different frames during login/portals.
    -- Never mistake missing info for an exit, or a PvP map for a dungeon.
    if IsInInstance then
        local read, inside, area = pcall(IsInInstance)
        if read then
            inside, area = F.plain(inside), F.text(area)
            if inside and (area=="party" or area=="raid") then
                return true, area, area==kind and map or nil
            end
            if inside and (area=="pvp" or area=="arena" or area=="scenario") then
                return false, area, area==kind and map or nil
            end
            if inside==false and not kind and area=="none" then return false, area end
            if inside==false and (kind=="raid" or kind=="party") then return end
        end
    end
    if not kind then return end
    return (kind == "raid" or kind == "party"), kind, map
end
-- Only stop a recording we started. A player's manual stop is respected
-- until re-entry. Two consecutive zone notifications share a single probe.
function F.syncLog(force, background, statusOnly)
    if not F.db then return end
    local inside, kind, map = F.zone()
    if inside==nil then
        -- A transient loading screen is not a confirmed instance exit.
        pending=true
        if not F.locked() then retry() end
        return
    end
    local key = inside and (kind .. "/" .. (map or 0)) or "outside"
    if inside and location and location:match("^"..kind.."/") then
        if not map then key=location
        elseif location==kind.."/0" and not statusOnly then
            -- Resolving an initially unknown map is not a second entrance.
            location=key
        end
    end
    local moved = location ~= key
    -- A read-only /fl status can arrive before the zone event. Do not
    -- consume the pending start/stop, or cancel its rate-limit retry.
    if statusOnly then
        if F.locked() or waiting or GetTime()-lastCheck<1.5 then return end
        if moved or pending then probe(); return end
    end
    if moved or force then
        location, generation, waiting, tries = key, generation+1, false, 0
        F.suppressed, F.warned, requested = nil, nil, (moved and inside) or nil
        pending = true
    end
    if force then requested = true end
    if F.locked() then
        if not statusOnly then pending = true end
        return
    end
    if waiting and background then return end
    if background and not pending and (not inside or not F.db.auto or GetTime() - lastCheck < 20) then return end
    pending = nil
    local logging = probe()
    if logging == nil then retry(); return end
    if not logging then
        if not moved and (F.ownLog or F.wasLogging) and not requested and inside and F.db.auto then
            if not F.suppressed and F.db.notify then
                F.say(T("副本内的日志已停止。输入 /fl log on 可立即恢复，下次进本仍会自动开启。",
                    "Logging stopped in this instance. Use /fl log on to resume or re-enter to start automatically."))
            end
            F.suppressed = true
        end
        F.ownLog = nil
    end
    F.wasLogging = logging
    if logging and moved and inside and F.db.auto and F.db.notify then
        F.say(T("已确认战斗日志正在记录。","Combat logging confirmed.") .. "  " .. F.logLabel())
    end
    if not statusOnly then
        if not F.db.auto or not inside then
            if F.ownLog and logging then
                local stopped = probe(false)
                if stopped ~= false then retry(); return end
                if not stopped then
                    F.ownLog, F.wasLogging = nil, nil
                    if F.db.notify then F.say(T("已停止本插件开启的战斗日志记录。", "Stopped the combat log started by ForeverLens.")) end
                end
            end
        elseif not logging and (requested or not F.suppressed) then
            local started = probe(true)
            if not started then retry(); return end
            F.ownLog, F.wasLogging = true, true
            if F.db.notify then
                F.say(F.advanced() and T("已开启副本战斗日志（高级模式）", "Instance combat log started (Advanced)")
                    or T("战斗日志已开启。建议在系统设置中开启“高级战斗日志”，以记录站位与回放数据。", "Combat log started. Enable Advanced Combat Logging in System settings for position replays."))
            end
        end
    end
    if not statusOnly then generation, waiting, requested, tries = generation+1, false, nil, 0 end
end

-- Recheck the instance independently of meter events. Coalesce loading
-- notifications and keep one low-frequency check while in a PvE instance.
-- A deliberate /combatlog stop remains in effect until a real re-entry.
local checking, settling = false, false
local function verify()
    F.syncLog(false,true)
    if F.draw then F.draw() end
    if checking or not F.db or not F.db.auto or not F.zone() then return end
    checking = true
    C_Timer.After(45,function()
        checking = false
        verify()
    end)
end
function F.checkInstance()
    verify()
    if settling then return end
    settling = true
    C_Timer.After(2,function()
        settling = false
        verify()
    end)
end
function F.logLabel()
    local logging = F.logging()
    if logging == nil then return T("状态未知", "Status unknown") end
    if logging then
        if F.advanced() then return T("高级日志中", "Advanced log on") end
        return T("基础日志中", "Basic log on")
    end
    local inside = F.zone()
    if F.db.auto and F.suppressed and inside then return T("已暂停记录", "Log paused") end
    if F.db.auto and inside==false then return T("等待进本", "Waiting for instance") end
    return T("未开启日志", "Logging off")
end
